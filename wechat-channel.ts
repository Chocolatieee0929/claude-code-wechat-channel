#!/usr/bin/env bun
/**
 * Claude Code WeChat Channel Plugin
 *
 * Bridges WeChat messages into a Claude Code session via the Channels MCP protocol.
 * Uses the official WeChat ClawBot ilink API (same as @tencent-weixin/openclaw-weixin).
 *
 * Flow:
 *   1. QR login via ilink/bot/get_bot_qrcode + get_qrcode_status
 *   2. Long-poll ilink/bot/getupdates for incoming WeChat messages
 *   3. On each inbound message: send typing indicator via getconfig + sendtyping
 *   4. Forward messages to Claude Code as <channel> events (text, voice, image, file, video, group)
 *   5. Expose tools so Claude can reply (text) or send images back
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  apiFetch,
  type AccountData,
  CHANNEL_VERSION,
  CREDENTIALS_DIR,
  CREDENTIALS_FILE,
  type ExtractedContent,
  extractContent,
  DEFAULT_BASE_URL,
  type FileItem,
  fetchQRCode,
  type GetUpdatesResp,
  type ImageItem,
  loadCredentials,
  LONG_POLL_TIMEOUT_MS,
  MSG_ITEM_FILE,
  MSG_ITEM_IMAGE,
  MSG_ITEM_TEXT,
  MSG_ITEM_VIDEO,
  MSG_ITEM_VOICE,
  MSG_STATE_FINISH,
  MSG_TYPE_BOT,
  MSG_TYPE_USER,
  normalizeWechatId,
  pollQRStatus,
  saveCredentials,
  type VideoItem,
  type WeixinMessage,
} from "./wechat-common.ts";
import { appendLogLine } from "./file-logger.ts";

// ── Config ────────────────────────────────────────────────────────────────────

const CHANNEL_NAME = "wechat";
const CDN_BASE_URL = "https://novac2c.cdn.weixin.qq.com/c2c";

const MAX_CONSECUTIVE_FAILURES = 3;
const BACKOFF_DELAY_MS = 30_000;
const RETRY_DELAY_MS = 2_000;

// ── Logging (stderr only — stdout is MCP stdio) ─────────────────────────────

function log(msg: string) {
  appendLogLine("wechat-channel", "info", msg);
  process.stderr.write(`[wechat-channel] ${msg}\n`);
}

function logError(msg: string) {
  appendLogLine("wechat-channel", "error", msg);
  process.stderr.write(`[wechat-channel] ERROR: ${msg}\n`);
}

// ── AES-128-ECB crypto (for CDN media) ───────────────────────────────────────

function decryptAesEcb(data: Buffer, keyBase64: string): Buffer {
  const key = Buffer.from(keyBase64, "base64");
  const decipher = crypto.createDecipheriv("aes-128-ecb", key, null);
  decipher.setAutoPadding(true);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function encryptAesEcb(data: Buffer, key: Buffer): Buffer {
  const cipher = crypto.createCipheriv("aes-128-ecb", key, null);
  cipher.setAutoPadding(true);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

// ── CDN media download + decrypt ─────────────────────────────────────────────

async function downloadAndDecryptMedia(
  cdnUrl: string,
  aesKeyBase64: string,
): Promise<Buffer> {
  const res = await fetch(cdnUrl, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`CDN download failed: ${res.status}`);
  const encrypted = Buffer.from(await res.arrayBuffer());
  return decryptAesEcb(encrypted, aesKeyBase64);
}

// ── CDN media upload (for sending images / files) ────────────────────────────

interface UploadUrlResp {
  upload_url?: string;
  media_id?: string;
  ret?: number;
}

async function getUploadUrl(
  baseUrl: string,
  token: string,
  toUserId: string,
  contextToken: string,
  mediaType: number,
  contentLength: number,
): Promise<UploadUrlResp> {
  const raw = await apiFetch({
    baseUrl,
    endpoint: "ilink/bot/getuploadurl",
    body: JSON.stringify({
      to_user_id: toUserId,
      context_token: contextToken,
      media_type: mediaType,
      content_length: contentLength,
      base_info: { channel_version: CHANNEL_VERSION },
    }),
    token,
    timeoutMs: 10_000,
  });
  return JSON.parse(raw) as UploadUrlResp;
}

async function uploadToCdn(
  uploadUrl: string,
  encryptedData: Buffer,
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    body: encryptedData,
    headers: { "Content-Length": String(encryptedData.length) },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`CDN upload failed: ${res.status}`);
}

// ── Typing indicator ──────────────────────────────────────────────────────────

interface GetConfigResp {
  typing_ticket?: string;
  ret?: number;
}

async function getTypingTicket(
  baseUrl: string,
  token: string,
  toUserId: string,
  contextToken: string,
): Promise<string | null> {
  try {
    const raw = await apiFetch({
      baseUrl,
      endpoint: "ilink/bot/getconfig",
      body: JSON.stringify({
        to_user_id: toUserId,
        context_token: contextToken,
        base_info: { channel_version: CHANNEL_VERSION },
      }),
      token,
      timeoutMs: 5_000,
    });
    const resp = JSON.parse(raw) as GetConfigResp;
    return resp.typing_ticket ?? null;
  } catch {
    return null;
  }
}

async function sendTyping(
  baseUrl: string,
  token: string,
  toUserId: string,
  contextToken: string,
  typingTicket: string,
): Promise<void> {
  await apiFetch({
    baseUrl,
    endpoint: "ilink/bot/sendtyping",
    body: JSON.stringify({
      to_user_id: toUserId,
      typing_ticket: typingTicket,
      context_token: contextToken,
      base_info: { channel_version: CHANNEL_VERSION },
    }),
    token,
    timeoutMs: 5_000,
  });
}

/** Fire-and-forget: fetch typing_ticket then send typing indicator. */
async function showTypingIndicator(
  baseUrl: string,
  token: string,
  toUserId: string,
  contextToken: string,
): Promise<void> {
  try {
    const ticket = await getTypingTicket(baseUrl, token, toUserId, contextToken);
    if (ticket) {
      await sendTyping(baseUrl, token, toUserId, contextToken, ticket);
    }
  } catch {
    // typing indicator is best-effort; never block message processing
  }
}

async function doQRLogin(baseUrl: string): Promise<AccountData | null> {
  log("正在获取微信登录二维码...");
  const qrResp = await fetchQRCode(baseUrl);

  // Always log the raw URL before attempting terminal rendering.
  // Block-drawing characters from qrcode-terminal can render as garbled bytes
  // in Claude Code's interface, piped output, or non-UTF-8 environments.
  log(`\n扫码链接（可复制到浏览器或用"从相册选取"扫描）:\n${qrResp.qrcode_img_content}\n`);
  log("请使用微信扫描以下二维码：\n");
  try {
    const qrterm = await import("qrcode-terminal");
    await new Promise<void>((resolve) => {
      qrterm.default.generate(
        qrResp.qrcode_img_content,
        { small: true },
        (qr: string) => {
          process.stderr.write(qr + "\n");
          resolve();
        },
      );
    });
  } catch {
    // qrcode-terminal unavailable — URL above is sufficient
  }

  log("等待扫码...");
  const deadline = Date.now() + 480_000;
  let scannedPrinted = false;

  while (Date.now() < deadline) {
    const status = await pollQRStatus(baseUrl, qrResp.qrcode);

    switch (status.status) {
      case "wait":
        break;
      case "scaned":
        if (!scannedPrinted) {
          log("👀 已扫码，请在微信中确认...");
          scannedPrinted = true;
        }
        break;
      case "expired":
        log("二维码已过期，请重新启动。");
        return null;
      case "confirmed": {
        if (!status.ilink_bot_id || !status.bot_token) {
          logError("登录确认但未返回 bot 信息");
          return null;
        }
        const account: AccountData = {
          token: status.bot_token,
          baseUrl: status.baseurl || baseUrl,
          accountId: status.ilink_bot_id,
          userId: status.ilink_user_id,
          savedAt: new Date().toISOString(),
        };
        saveCredentials(account);
        log("✅ 微信连接成功！");
        return account;
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  log("登录超时");
  return null;
}

// ── Context token cache (persisted to disk across session restarts) ───────────
// Key: senderId (DM) or groupId (group chat)

const CONTEXT_TOKEN_FILE = path.join(CREDENTIALS_DIR, "context_tokens.json");

const contextTokenCache = new Map<string, string>(
  (() => {
    try {
      const raw = fs.readFileSync(CONTEXT_TOKEN_FILE, "utf-8");
      return Object.entries(JSON.parse(raw)) as [string, string][];
    } catch {
      return [];
    }
  })(),
);

function cacheContextToken(key: string, token: string): void {
  contextTokenCache.set(key, token);
  // Persist to disk so the token survives Claude Code session restarts
  try {
    fs.mkdirSync(CREDENTIALS_DIR, { recursive: true });
    fs.writeFileSync(
      CONTEXT_TOKEN_FILE,
      JSON.stringify(Object.fromEntries(contextTokenCache), null, 2),
      "utf-8",
    );
  } catch { /* best-effort */ }
}

function getCachedContextToken(key: string): string | undefined {
  return contextTokenCache.get(key);
}

// ── getUpdates / sendMessage ──────────────────────────────────────────────────

async function getUpdates(
  baseUrl: string,
  token: string,
  getUpdatesBuf: string,
): Promise<GetUpdatesResp> {
  try {
    const raw = await apiFetch({
      baseUrl,
      endpoint: "ilink/bot/getupdates",
      body: JSON.stringify({
        get_updates_buf: getUpdatesBuf,
        base_info: { channel_version: CHANNEL_VERSION },
      }),
      token,
      timeoutMs: LONG_POLL_TIMEOUT_MS,
    });
    return JSON.parse(raw) as GetUpdatesResp;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ret: 0, msgs: [], get_updates_buf: getUpdatesBuf };
    }
    throw err;
  }
}

function generateClientId(): string {
  return `claude-code-wechat:${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

async function sendTextMessage(
  baseUrl: string,
  token: string,
  to: string,
  text: string,
  contextToken: string,
): Promise<void> {
  await apiFetch({
    baseUrl,
    endpoint: "ilink/bot/sendmessage",
    body: JSON.stringify({
      msg: {
        from_user_id: "",
        to_user_id: to,
        client_id: generateClientId(),
        message_type: MSG_TYPE_BOT,
        message_state: MSG_STATE_FINISH,
        item_list: [{ type: MSG_ITEM_TEXT, text_item: { text } }],
        context_token: contextToken,
      },
      base_info: { channel_version: CHANNEL_VERSION },
    }),
    token,
    timeoutMs: 15_000,
  });
}

async function sendImageMessage(
  baseUrl: string,
  token: string,
  to: string,
  imageBuffer: Buffer,
  contextToken: string,
): Promise<void> {
  // Generate a random AES-128 key (16 bytes)
  const aesKey = crypto.randomBytes(16);
  const encrypted = encryptAesEcb(imageBuffer, aesKey);

  // Get pre-signed CDN upload URL
  const uploadResp = await getUploadUrl(
    baseUrl, token, to, contextToken,
    MSG_ITEM_IMAGE, encrypted.length,
  );
  if (!uploadResp.upload_url || !uploadResp.media_id) {
    throw new Error(`getuploadurl failed: ${JSON.stringify(uploadResp)}`);
  }

  // Upload encrypted image to CDN
  await uploadToCdn(uploadResp.upload_url, encrypted);

  // Send message referencing the uploaded media
  await apiFetch({
    baseUrl,
    endpoint: "ilink/bot/sendmessage",
    body: JSON.stringify({
      msg: {
        from_user_id: "",
        to_user_id: to,
        client_id: generateClientId(),
        message_type: MSG_TYPE_BOT,
        message_state: MSG_STATE_FINISH,
        item_list: [{
          type: MSG_ITEM_IMAGE,
          image_item: {
            media_id: uploadResp.media_id,
            aes_key: aesKey.toString("base64"),
          },
        }],
        context_token: contextToken,
      },
      base_info: { channel_version: CHANNEL_VERSION },
    }),
    token,
    timeoutMs: 15_000,
  });
}

// ── MCP Channel Server ────────────────────────────────────────────────────────

const mcp = new Server(
  { name: CHANNEL_NAME, version: CHANNEL_VERSION },
  {
    capabilities: {
      experimental: { "claude/channel": {} },
      tools: {},
    },
    instructions: [
      "Messages from WeChat users arrive as <channel source=\"wechat\" ...> tags.",
      "",
      "Tag attributes:",
      "  sender       — display name (xxx part of xxx@im.wechat)",
      "  sender_id    — full user ID (xxx@im.wechat) — REQUIRED for all reply tools",
      "  msg_type     — text | voice | image | file | video | unknown",
      "  can_reply    — 'true': reply normally; 'false': no session token, tell the user to send another message",
      "  is_group     — 'true' if from a group chat",
      "  group_id     — group ID when is_group=true (use this as the reply target in groups)",
      "",
      "Tools available:",
      "  wechat_reply        — send a plain-text reply (always available)",
      "  wechat_send_image   — send an image file from local disk (provide absolute path)",
      "",
      "Rules:",
      "  - If can_reply=false, do NOT call wechat_reply. Instead output: 'NOTICE: cannot reply, session token missing. User must send one more message.'",
      "  - Otherwise always use wechat_reply or wechat_send_image — never leave a message unanswered.",
      "  - In group chats (is_group=true), pass the group_id as sender_id to reply to the group.",
      "  - Strip all markdown — WeChat renders plain text only.",
      "  - Keep replies concise. WeChat is a chat app.",
      "  - Default language is Chinese unless the user writes in another language.",
      "  - For voice messages the transcript is already in the content — treat it as text.",
      "  - For image/file/video messages, describe what you see / acknowledge receipt.",
    ].join("\n"),
  },
);

// ── Tool handlers ─────────────────────────────────────────────────────────────

mcp.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "wechat_reply",
      description: "Send a plain-text reply to the WeChat user (or group)",
      inputSchema: {
        type: "object" as const,
        properties: {
          sender_id: {
            type: "string",
            description:
              "sender_id from the inbound tag (xxx@im.wechat). " +
              "In group chats use group_id instead.",
          },
          text: {
            type: "string",
            description: "Plain-text message (no markdown, no emoji unless asked)",
          },
        },
        required: ["sender_id", "text"],
      },
    },
    {
      name: "wechat_send_image",
      description: "Send a local image file to the WeChat user",
      inputSchema: {
        type: "object" as const,
        properties: {
          sender_id: {
            type: "string",
            description: "Same as wechat_reply sender_id",
          },
          file_path: {
            type: "string",
            description: "Absolute path to the image file on disk (PNG, JPG, etc.)",
          },
        },
        required: ["sender_id", "file_path"],
      },
    },
  ],
}));

let activeAccount: AccountData | null = null;

mcp.setRequestHandler(CallToolRequestSchema, async (req) => {
  if (!activeAccount) {
    return { content: [{ type: "text" as const, text: "error: not logged in" }] };
  }

  if (req.params.name === "wechat_reply") {
    const { sender_id, text } = req.params.arguments as {
      sender_id: string;
      text: string;
    };
    const contextToken = getCachedContextToken(sender_id);
    if (!contextToken) {
      return {
        content: [{
          type: "text" as const,
          text: `error: no context_token for ${sender_id}. The user must send a message first.`,
        }],
      };
    }
    try {
      await sendTextMessage(activeAccount.baseUrl, activeAccount.token, sender_id, text, contextToken);
      appendLogLine("wechat-channel", "info", "outbound_reply", {
        sender_id,
        text,
      });
      return { content: [{ type: "text" as const, text: "sent" }] };
    } catch (err) {
      return { content: [{ type: "text" as const, text: `send failed: ${String(err)}` }] };
    }
  }

  if (req.params.name === "wechat_send_image") {
    const { sender_id, file_path } = req.params.arguments as {
      sender_id: string;
      file_path: string;
    };
    const contextToken = getCachedContextToken(sender_id);
    if (!contextToken) {
      return {
        content: [{
          type: "text" as const,
          text: `error: no context_token for ${sender_id}.`,
        }],
      };
    }
    try {
      const imageBuffer = fs.readFileSync(file_path);
      await sendImageMessage(
        activeAccount.baseUrl, activeAccount.token,
        sender_id, imageBuffer, contextToken,
      );
      appendLogLine("wechat-channel", "info", "outbound_image", {
        sender_id,
        file_path,
      });
      return { content: [{ type: "text" as const, text: "image sent" }] };
    } catch (err) {
      return { content: [{ type: "text" as const, text: `image send failed: ${String(err)}` }] };
    }
  }

  throw new Error(`unknown tool: ${req.params.name}`);
});

// ── Long-poll loop ────────────────────────────────────────────────────────────

async function startPolling(account: AccountData): Promise<never> {
  const { baseUrl, token } = account;
  let getUpdatesBuf = "";
  let consecutiveFailures = 0;

  const syncBufFile = path.join(CREDENTIALS_DIR, "sync_buf.txt");
  try {
    if (fs.existsSync(syncBufFile)) {
      getUpdatesBuf = fs.readFileSync(syncBufFile, "utf-8");
      log(`恢复上次同步状态 (${getUpdatesBuf.length} bytes)`);
    }
  } catch { /* ignore */ }

  log("开始监听微信消息...");

  while (true) {
    try {
      const resp = await getUpdates(baseUrl, token, getUpdatesBuf);

      const isError =
        (resp.ret !== undefined && resp.ret !== 0) ||
        (resp.errcode !== undefined && resp.errcode !== 0);
      if (isError) {
        consecutiveFailures++;
        logError(`getUpdates 失败: ret=${resp.ret} errcode=${resp.errcode} errmsg=${resp.errmsg ?? ""}`);
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          logError(`连续失败 ${MAX_CONSECUTIVE_FAILURES} 次，等待 ${BACKOFF_DELAY_MS / 1000}s`);
          consecutiveFailures = 0;
          await new Promise((r) => setTimeout(r, BACKOFF_DELAY_MS));
        } else {
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        }
        continue;
      }

      consecutiveFailures = 0;

      if (resp.get_updates_buf) {
        getUpdatesBuf = resp.get_updates_buf;
        try { fs.writeFileSync(syncBufFile, getUpdatesBuf, "utf-8"); } catch { /* ignore */ }
      }

      for (const msg of resp.msgs ?? []) {
        if (msg.message_type !== MSG_TYPE_USER) continue;

        const extracted = extractContent(msg);
        if (!extracted) continue;

        const senderId = normalizeWechatId(msg.from_user_id) || "unknown";
        const groupId = normalizeWechatId(msg.group_id);
        const isGroup = Boolean(groupId);

        // Cache context token: group messages key by group_id, DMs by sender_id
        const contextKey = isGroup ? (groupId as string) : senderId;
        if (msg.context_token) {
          cacheContextToken(contextKey, msg.context_token);
          // In group chats also cache by sender_id so Claude can refer back
          if (isGroup) cacheContextToken(senderId, msg.context_token);
        } else {
          logError(`消息缺少 context_token: from=${senderId} — 无法回复，等待下一条消息`);
        }

        // Determine whether we can reply (need a context_token, either fresh or cached)
        const canReply = Boolean(getCachedContextToken(contextKey));

        const senderShort = senderId.split("@")[0] || senderId;
        appendLogLine("wechat-channel", "info", "inbound_message", {
          sender_id: senderId,
          sender: senderShort,
          is_group: isGroup,
          group_id: groupId ?? null,
          msg_type: extracted.msgType,
          can_reply: canReply,
          text: extracted.text,
        });
        log(`收到${isGroup ? "群" : "私"}消息 [${extracted.msgType}]: from=${senderShort}${isGroup ? ` group=${groupId}` : ""} can_reply=${canReply}`);

        // Show typing indicator only when we can actually reply
        if (canReply && msg.context_token) {
          showTypingIndicator(baseUrl, token, senderId, msg.context_token).catch(() => {});
        }

        // Build meta for the <channel> tag
        const meta: Record<string, string> = {
          sender: senderShort,
          sender_id: isGroup ? (groupId as string) : senderId,
          msg_type: extracted.msgType,
          can_reply: String(canReply),
        };
        if (isGroup) {
          meta.is_group = "true";
          meta.group_id = groupId as string;
          meta.from_sender_id = senderId;
        }

        await mcp.notification({
          method: "notifications/claude/channel",
          params: { content: extracted.text, meta },
        });
      }
    } catch (err) {
      consecutiveFailures++;
      logError(`轮询异常: ${String(err)}`);
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        consecutiveFailures = 0;
        await new Promise((r) => setTimeout(r, BACKOFF_DELAY_MS));
      } else {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      }
    }
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  await mcp.connect(new StdioServerTransport());
  log("MCP 连接就绪");

  let account = loadCredentials();

  if (!account) {
    log("未找到已保存的凭据，启动微信扫码登录...");
    account = await doQRLogin(DEFAULT_BASE_URL);
    if (!account) {
      logError("登录失败，退出。");
      process.exit(1);
    }
  } else {
    log(`使用已保存账号: ${account.accountId}`);
  }

  activeAccount = account;
  await startPolling(account);
}

main().catch((err) => {
  logError(`Fatal: ${String(err)}`);
  process.exit(1);
});
