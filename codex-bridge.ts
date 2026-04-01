#!/usr/bin/env bun
/**
 * WeChat -> Codex bridge.
 *
 * Reuses the official WeChat ilink API transport, but replaces the Claude
 * channel adapter with a local Codex CLI invocation on each inbound message.
 *
 * Default execution is deliberately conservative:
 *   - Codex runs in read-only sandbox unless CODEX_BRIDGE_SANDBOX overrides it
 *   - Replies are plain text and short, suitable for WeChat
 */

import crypto from "node:crypto";
import fs from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  apiFetch,
  type AccountData,
  BRIDGE_STATE_DIR,
  CHANNEL_VERSION,
  CONTEXT_TOKEN_FILE,
  CREDENTIALS_DIR,
  DEFAULT_BASE_URL,
  downloadAndDecryptMedia,
  type ExtractedContent,
  extractContent,
  fetchQRCode,
  type FileItem,
  getFirstFileItem,
  type GetUpdatesResp,
  loadCredentials,
  loadJsonFile,
  LONG_POLL_TIMEOUT_MS,
  MSG_ITEM_TEXT,
  MSG_STATE_FINISH,
  MSG_TYPE_BOT,
  MSG_TYPE_USER,
  normalizeWechatId,
  pollQRStatus,
  saveCredentials,
  ensureBridgeStateDir,
  ensureCredentialsDir,
  type WeixinMessage,
} from "./wechat-common.ts";
import { appendLogLine } from "./file-logger.ts";

const SYNC_BUF_FILE = path.join(CREDENTIALS_DIR, "sync_buf.txt");
const HISTORY_FILE = path.join(BRIDGE_STATE_DIR, "codex_history.json");
const SESSION_PREFS_FILE = path.join(BRIDGE_STATE_DIR, "codex_session_prefs.json");
const CODEX_CONFIG_FILE = path.join(process.env.HOME || "~", ".codex", "config.toml");
const CODEX_MODELS_CACHE_FILE = path.join(process.env.HOME || "~", ".codex", "models_cache.json");

const MAX_CONSECUTIVE_FAILURES = 3;
const BACKOFF_DELAY_MS = 30_000;
const RETRY_DELAY_MS = 2_000;

type HistoryMessage = {
  role: "user" | "assistant";
  text: string;
  at: string;
};

type ChatHistory = {
  messages: HistoryMessage[];
};

type ChatSessionPrefs = {
  model?: string;
};

type AvailableModel = {
  slug: string;
  displayName: string;
  description?: string;
  priority?: number;
};

type AttachmentContext = {
  summary: string;
  extractedText?: string;
  savedFilePath?: string;
  extractedTextPath?: string;
};

const MAX_ATTACHMENT_DOWNLOAD_BYTES = 32 * 1024 * 1024;
const MAX_ATTACHMENT_EXTRACT_BYTES = 8 * 1024 * 1024;
const MAX_ATTACHMENT_PROMPT_CHARS = 20_000;
const TEXT_ATTACHMENT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".xml",
  ".html",
  ".htm",
  ".yaml",
  ".yml",
]);

function previewSensitiveValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (value.length <= 16) return value;
  return `${value.slice(0, 8)}...${value.slice(-8)} (len=${value.length})`;
}

function sanitizeFileItemForLog(fileItem?: FileItem): Record<string, unknown> | null {
  if (!fileItem) return null;
  const raw = fileItem as Record<string, unknown>;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === "media" && value && typeof value === "object") {
      sanitized[key] = sanitizeFileItemForLog(value as FileItem);
    } else if (key === "aes_key" || key === "encrypt_query_param" || key === "full_url") {
      sanitized[key] = previewSensitiveValue(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

function getFileMediaDownloadInfo(fileItem: FileItem): {
  aesKey?: string;
  cdnUrl?: string;
  encryptQueryParam?: string;
  fullUrl?: string;
  mediaId?: string;
} {
  return {
    aesKey: fileItem.aes_key || fileItem.media?.aes_key,
    cdnUrl: fileItem.cdn_url || fileItem.media?.cdn_url,
    encryptQueryParam: fileItem.encrypt_query_param || fileItem.media?.encrypt_query_param,
    fullUrl: fileItem.media?.full_url,
    mediaId: fileItem.media_id || fileItem.media?.media_id,
  };
}


function log(msg: string) {
  appendLogLine("codex-bridge", "info", msg);
  process.stderr.write(`[codex-bridge] ${msg}\n`);
}

function logError(msg: string) {
  appendLogLine("codex-bridge", "error", msg);
  process.stderr.write(`[codex-bridge] ERROR: ${msg}\n`);
}

async function doQRLogin(baseUrl: string): Promise<AccountData | null> {
  log("未找到微信凭据，开始二维码登录...");
  const qrResp = await fetchQRCode(baseUrl);
  log(`\n扫码链接（可复制到浏览器或用"从相册选取"扫描）:\n${qrResp.qrcode_img_content}\n`);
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
    // URL above is enough
  }

  log("等待微信扫码确认...");
  const deadline = Date.now() + 480_000;
  let scannedPrinted = false;

  while (Date.now() < deadline) {
    const status = await pollQRStatus(baseUrl, qrResp.qrcode);
    switch (status.status) {
      case "wait":
        break;
      case "scaned":
        if (!scannedPrinted) {
          log("已扫码，请在微信内确认。");
          scannedPrinted = true;
        }
        break;
      case "expired":
        logError("二维码已过期，请重新启动。");
        return null;
      case "confirmed": {
        if (!status.ilink_bot_id || !status.bot_token) {
          logError("登录确认后缺少 bot 信息。");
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
        log(`微信登录成功，账号: ${account.accountId}`);
        return account;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  logError("二维码登录超时。");
  return null;
}
const contextTokenCache = new Map<string, string>(
  Object.entries(loadJsonFile<Record<string, string>>(CONTEXT_TOKEN_FILE, {}))
    .filter(([key]) => Boolean(normalizeWechatId(key))),
);

function cacheContextToken(key: string, token: string): void {
  const normalizedKey = normalizeWechatId(key);
  if (!normalizedKey) return;
  contextTokenCache.set(normalizedKey, token);
  ensureCredentialsDir();
  fs.writeFileSync(
    CONTEXT_TOKEN_FILE,
    JSON.stringify(Object.fromEntries(contextTokenCache), null, 2),
    "utf-8",
  );
}

function getCachedContextToken(key: string): string | undefined {
  const normalizedKey = normalizeWechatId(key);
  return normalizedKey ? contextTokenCache.get(normalizedKey) : undefined;
}

const historyStore = loadJsonFile<Record<string, ChatHistory>>(HISTORY_FILE, {});
const sessionPrefsStore = loadJsonFile<Record<string, ChatSessionPrefs>>(
  SESSION_PREFS_FILE,
  {},
);

function persistHistory(): void {
  ensureBridgeStateDir();
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(historyStore, null, 2), "utf-8");
}

function persistSessionPrefs(): void {
  ensureBridgeStateDir();
  fs.writeFileSync(
    SESSION_PREFS_FILE,
    JSON.stringify(sessionPrefsStore, null, 2),
    "utf-8",
  );
}

function getMaxHistoryMessages(): number {
  const raw = Number(process.env.CODEX_BRIDGE_MAX_HISTORY || "12");
  if (!Number.isFinite(raw) || raw < 2) return 12;
  return Math.min(Math.floor(raw), 40);
}

function getChatHistory(chatKey: string): ChatHistory {
  historyStore[chatKey] = historyStore[chatKey] || { messages: [] };
  return historyStore[chatKey];
}

function appendHistory(
  chatKey: string,
  role: "user" | "assistant",
  text: string,
): void {
  const history = getChatHistory(chatKey);
  history.messages.push({
    role,
    text,
    at: new Date().toISOString(),
  });
  history.messages = history.messages.slice(-getMaxHistoryMessages());
  persistHistory();
}

function formatHistory(chatKey: string): string {
  const history = getChatHistory(chatKey).messages;
  if (!history.length) return "(empty)";
  return history
    .map((entry) => `${entry.role === "user" ? "用户" : "助手"}: ${entry.text}`)
    .join("\n\n");
}

function getChatSessionPrefs(chatKey: string): ChatSessionPrefs {
  sessionPrefsStore[chatKey] = sessionPrefsStore[chatKey] || {};
  return sessionPrefsStore[chatKey];
}

function getChatModel(chatKey: string): string | undefined {
  return getChatSessionPrefs(chatKey).model;
}

function setChatModel(chatKey: string, model?: string): void {
  const prefs = getChatSessionPrefs(chatKey);
  if (model) {
    prefs.model = model;
  } else {
    delete prefs.model;
  }
  persistSessionPrefs();
}

function parseSessionCommand(text: string): {
  kind: "help" | "history" | "reset-chat" | "show-model" | "set-model" | "reset-model";
  model?: string;
} | null {
  const trimmed = text.trim();
  if (trimmed === "/help") {
    return { kind: "help" };
  }
  if (trimmed === "/history") {
    return { kind: "history" };
  }
  if (trimmed === "/reset") {
    return { kind: "reset-chat" };
  }
  if (!trimmed.startsWith("/model")) return null;

  const rest = trimmed.slice("/model".length).trim();
  if (!rest) {
    return { kind: "show-model" };
  }
  if (["default", "reset", "clear"].includes(rest.toLowerCase())) {
    return { kind: "reset-model" };
  }
  return { kind: "set-model", model: rest };
}

function getDefaultCodexModel(): string | undefined {
  try {
    const raw = fs.readFileSync(CODEX_CONFIG_FILE, "utf-8");
    const match = raw.match(/^\s*model\s*=\s*"([^"]+)"/m);
    return match?.[1]?.trim();
  } catch {
    return undefined;
  }
}

function getAvailableModels(): AvailableModel[] {
  try {
    const raw = JSON.parse(fs.readFileSync(CODEX_MODELS_CACHE_FILE, "utf-8")) as {
      models?: Array<{
        slug?: string;
        display_name?: string;
        description?: string;
        visibility?: string;
        priority?: number;
      }>;
    };
    return (raw.models || [])
      .filter((model) => model.slug && model.visibility !== "hidden")
      .map((model) => ({
        slug: model.slug as string,
        displayName: model.display_name || (model.slug as string),
        description: model.description,
        priority: model.priority,
      }))
      .sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || a.slug.localeCompare(b.slug));
  } catch {
    return [];
  }
}

function resolveModelSelection(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;

  const availableModels = getAvailableModels();
  if (/^\d+$/.test(trimmed)) {
    const index = Number(trimmed) - 1;
    return availableModels[index]?.slug;
  }

  const exact = availableModels.find((model) => model.slug === trimmed || model.displayName === trimmed);
  return exact?.slug || trimmed;
}

function clearChatHistory(chatKey: string): void {
  historyStore[chatKey] = { messages: [] };
  persistHistory();
}

function renderRecentHistory(chatKey: string): string {
  const history = getChatHistory(chatKey).messages;
  if (!history.length) {
    return "当前会话还没有历史记录。";
  }

  const lines = history.slice(-8).map((entry, index) => {
    const role = entry.role === "user" ? "用户" : "助手";
    return `${index + 1}. ${role}: ${entry.text}`;
  });

  return ["最近会话记录：", ...lines].join("\n");
}

function renderHelpText(): string {
  return [
    "可用命令：",
    "/help 查看帮助",
    "/model 查看当前会话模型和可选模型列表",
    "/model <编号或模型名> 切换当前会话模型",
    "/model default 恢复默认模型",
    "/history 查看最近会话记录",
    "/reset 清空当前会话记录",
  ].join("\n");
}

function renderModelMenu(chatKey: string): string {
  const currentModel = getChatModel(chatKey);
  const defaultModel = getDefaultCodexModel() || "未配置";
  const availableModels = getAvailableModels();

  const header = [
    `当前会话模型：${currentModel || `default (${defaultModel})`}`,
    `默认模型：${defaultModel}`,
  ];

  if (!availableModels.length) {
    return [
      ...header,
      "未找到本机模型缓存，可直接发送 /model <模型名> 手动切换。",
    ].join("\n");
  }

  const lines = availableModels.slice(0, 12).map((model, index) => {
    const mark = model.slug === currentModel ? " [当前]" : model.slug === defaultModel && !currentModel ? " [默认]" : "";
    return `${index + 1}. ${model.slug}${mark}`;
  });

  return [
    ...header,
    "可选模型：",
    ...lines,
    "发送 /model <编号> 或 /model <模型名> 切换。",
  ].join("\n");
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function xmlToPlainText(xml: string): string {
  return decodeXmlEntities(
    xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\n{3,}/g, "\n\n"),
  ).trim();
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "attachment";
}

function getAttachmentExtension(fileName: string): string {
  return path.extname(fileName).toLowerCase();
}

function getAttachmentsDir(chatKey: string): string {
  const dir = path.join(
    BRIDGE_STATE_DIR,
    "attachments",
    sanitizeFilename(chatKey),
  );
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function saveAttachmentFiles(params: {
  chatKey: string;
  fileName: string;
  buffer: Buffer;
  extractedText?: string;
}): {
  savedFilePath: string;
  extractedTextPath?: string;
} {
  ensureBridgeStateDir();
  const dir = getAttachmentsDir(params.chatKey);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `${stamp}-${sanitizeFilename(path.basename(params.fileName))}`;
  const savedFilePath = path.join(dir, baseName);
  fs.writeFileSync(savedFilePath, params.buffer);

  let extractedTextPath: string | undefined;
  if (params.extractedText) {
    extractedTextPath = path.join(dir, `${baseName}.txt`);
    fs.writeFileSync(extractedTextPath, params.extractedText, "utf-8");
  }

  return { savedFilePath, extractedTextPath };
}

function extractZipEntry(zipFile: string, entry: string): string {
  const result = spawnSync("unzip", ["-p", zipFile, entry], {
    encoding: "utf-8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error("系统缺少 unzip 命令，无法提取 docx 内容");
  }
  if (result.status !== 0 || !result.stdout) {
    return "";
  }
  return result.stdout;
}

function extractDocxTextFromBuffer(buffer: Buffer, fileName: string): string {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "wechat-docx-"));
  const tempFile = path.join(tempDir, fileName || "upload.docx");
  try {
    writeFileSync(tempFile, buffer);
    const entries = [
      "word/document.xml",
      "word/header1.xml",
      "word/header2.xml",
      "word/footer1.xml",
      "word/footer2.xml",
      "word/footnotes.xml",
      "word/endnotes.xml",
    ];
    const combined = entries
      .map((entry) => extractZipEntry(tempFile, entry))
      .filter(Boolean)
      .map(xmlToPlainText)
      .filter(Boolean)
      .join("\n\n");
    return combined.trim();
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function extractPlainTextFromBuffer(buffer: Buffer): string {
  return buffer.toString("utf-8").replace(/^\uFEFF/, "").trim();
}

function extractAttachmentText(buffer: Buffer, fileName: string): string | null {
  const ext = getAttachmentExtension(fileName);
  if (ext === ".docx") {
    return extractDocxTextFromBuffer(buffer, path.basename(fileName));
  }
  if (TEXT_ATTACHMENT_EXTENSIONS.has(ext)) {
    return extractPlainTextFromBuffer(buffer);
  }
  return null;
}

function describeAttachmentCapability(fileName: string): string {
  const ext = getAttachmentExtension(fileName);
  if (ext === ".docx") {
    return "支持自动提取 docx 正文。";
  }
  if (TEXT_ATTACHMENT_EXTENSIONS.has(ext)) {
    return `支持自动读取 ${ext || "文本"} 文件内容。`;
  }
  return "当前不会自动解析该格式正文，但已将原始文件路径提供给 Codex。";
}

async function buildAttachmentContext(
  chatKey: string,
  extracted: ExtractedContent,
  fileItem?: FileItem,
): Promise<AttachmentContext | null> {
  if (extracted.msgType !== "file" || !fileItem?.file_name) {
    return null;
  }

  const fileName = fileItem.file_name;
  const mediaInfo = getFileMediaDownloadInfo(fileItem);
  if ((!mediaInfo.cdnUrl && !mediaInfo.encryptQueryParam && !mediaInfo.fullUrl) || !mediaInfo.aesKey) {
    appendLogLine("codex-bridge", "error", "attachment_missing_fields", {
      file_name: fileName,
      has_cdn_url: Boolean(mediaInfo.cdnUrl),
      has_encrypt_query_param: Boolean(mediaInfo.encryptQueryParam),
      has_full_url: Boolean(mediaInfo.fullUrl),
      has_aes_key: Boolean(mediaInfo.aesKey),
      has_media_id: Boolean(mediaInfo.mediaId),
      file_size: fileItem.file_size ?? null,
      item_keys: Object.keys(fileItem),
    });
    return {
      summary: `用户发送了文件 ${fileName}，但微信未提供完整下载信息。${describeAttachmentCapability(fileName)}`,
    };
  }

  if ((fileItem.file_size || 0) > MAX_ATTACHMENT_DOWNLOAD_BYTES) {
    appendLogLine("codex-bridge", "info", "attachment_skipped", {
      file_name: fileName,
      reason: "file_too_large",
      file_size: fileItem.file_size ?? null,
    });
    return {
      summary: `用户发送了文件 ${fileName}，但文件超过 ${Math.floor(MAX_ATTACHMENT_DOWNLOAD_BYTES / (1024 * 1024))} MB，当前不会自动下载。`,
    };
  }

  try {
    const buffer = await downloadAndDecryptMedia({
      cdnUrl: mediaInfo.fullUrl || mediaInfo.cdnUrl,
      encryptQueryParam: mediaInfo.encryptQueryParam,
    }, mediaInfo.aesKey as string);
    const shouldExtractText = buffer.length <= MAX_ATTACHMENT_EXTRACT_BYTES;
    const extractedText = shouldExtractText
      ? extractAttachmentText(buffer, fileName)
      : null;
    const saved = saveAttachmentFiles({
      chatKey,
      fileName,
      buffer,
      extractedText: extractedText || undefined,
    });
    appendLogLine("codex-bridge", "info", "attachment_processed", {
      file_name: fileName,
      file_size: fileItem.file_size ?? buffer.length,
      saved_file_path: saved.savedFilePath,
      extracted_text_path: saved.extractedTextPath ?? null,
      extracted: Boolean(extractedText),
      extraction_skipped_for_size: !shouldExtractText,
      extension: getAttachmentExtension(fileName) || null,
    });

    if (!shouldExtractText) {
      return {
        summary: `用户发送了文件 ${fileName}，已保存到本地 ${saved.savedFilePath}，但文件超过 ${Math.floor(MAX_ATTACHMENT_EXTRACT_BYTES / (1024 * 1024))} MB，当前不会自动提取正文。`,
        savedFilePath: saved.savedFilePath,
      };
    }
    if (!extractedText) {
      return {
        summary: `用户发送了文件 ${fileName}，已保存到本地 ${saved.savedFilePath}。${describeAttachmentCapability(fileName)}`,
        savedFilePath: saved.savedFilePath,
      };
    }
    return {
      summary: `用户发送了文件 ${fileName}，已保存到本地 ${saved.savedFilePath} 并自动提取可读正文。`,
      extractedText: extractedText.slice(0, MAX_ATTACHMENT_PROMPT_CHARS),
      savedFilePath: saved.savedFilePath,
      extractedTextPath: saved.extractedTextPath,
    };
  } catch (err) {
    appendLogLine("codex-bridge", "error", "attachment_extract_failed", {
      file_name: fileName,
      has_cdn_url: Boolean(mediaInfo.cdnUrl),
      has_encrypt_query_param: Boolean(mediaInfo.encryptQueryParam),
      has_full_url: Boolean(mediaInfo.fullUrl),
      has_aes_key: Boolean(mediaInfo.aesKey),
      has_media_id: Boolean(mediaInfo.mediaId),
      file_size: fileItem.file_size ?? null,
      item_keys: Object.keys(fileItem),
      error: String(err),
    });
    return {
      summary: `用户发送了文件 ${fileName}，但处理失败：${String(err)}`.slice(0, 300),
    };
  }
}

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
  return `codex-bridge:${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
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

interface GetConfigResp {
  typing_ticket?: string;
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
    // best-effort
  }
}

function tailText(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return trimmed.slice(trimmed.length - maxChars);
}

function getCodexSandbox(): "read-only" | "workspace-write" | "danger-full-access" {
  const value = process.env.CODEX_BRIDGE_SANDBOX;
  if (
    value === "read-only" ||
    value === "workspace-write" ||
    value === "danger-full-access"
  ) {
    return value;
  }
  return "read-only";
}

function getCodexTimeoutMs(): number {
  const raw = Number(process.env.CODEX_BRIDGE_TIMEOUT_MS || "300000");
  if (!Number.isFinite(raw) || raw < 10_000) return 300_000;
  return raw;
}

function getCodexBin(): string {
  const bin = process.env.CODEX_BRIDGE_BIN?.trim();
  return bin || "codex";
}

function getCodexWorkingDir(): string {
  const cwd = process.env.CODEX_BRIDGE_CWD?.trim();
  return cwd || process.cwd();
}

function verifyCodexCli(): void {
  const codexBin = getCodexBin();
  const result = spawnSync(codexBin, ["--version"], {
    env: {
      ...process.env,
      OTEL_SDK_DISABLED: process.env.OTEL_SDK_DISABLED || "true",
    },
    encoding: "utf-8",
  });

  if (result.error) {
    throw new Error(`找不到 Codex CLI: ${codexBin}`);
  }
  if (result.status !== 0) {
    const detail = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    throw new Error(
      `Codex CLI 自检失败: ${codexBin}${detail ? `\n${tailText(detail, 500)}` : ""}`,
    );
  }
}

function splitForWechat(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return ["我这边没有拿到可发送的回复。"];

  const maxChars = 900;
  const chunks: string[] = [];
  let rest = normalized;

  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf("\n", maxChars);
    if (cut < 200) cut = maxChars;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }

  if (rest) {
    chunks.push(rest);
  }

  return chunks.filter(Boolean);
}

function buildPrompt(params: {
  chatKey: string;
  senderId: string;
  senderShort: string;
  isGroup: boolean;
  msgType: ExtractedContent["msgType"];
  incomingText: string;
  attachmentContext?: AttachmentContext | null;
}): string {
  const languageHint = "默认使用简体中文回复，除非用户明确使用其他语言。";
  const systemPrompt = process.env.CODEX_BRIDGE_SYSTEM_PROMPT?.trim() || [
    "你现在通过微信与用户对话。",
    "回复必须是纯文本，不要使用 Markdown、代码块、表格或项目符号层级。",
    "回复保持简洁，适合聊天应用；除非用户要求详细展开，否则控制在 8 句以内。",
    "如果用户发送的是图片、文件、视频等占位内容，而你无法直接看到内容，就明确说明你已收到并说明你当前能做什么。",
    "如果用户要求执行仓库相关分析，你可以结合当前工作目录内容作答。",
    languageHint,
  ].join("\n");

  const chatKind = params.isGroup ? "群聊" : "私聊";
  const history = formatHistory(params.chatKey);

  return [
    systemPrompt,
    "",
    `当前会话类型: ${chatKind}`,
    `发信人: ${params.senderShort} (${params.senderId})`,
    `消息类型: ${params.msgType}`,
    "",
    "最近对话历史：",
    history,
    "",
    "最新收到的微信消息：",
    params.incomingText,
    params.attachmentContext
      ? `\n附件说明：\n${params.attachmentContext.summary}`
      : "",
    params.attachmentContext?.savedFilePath
      ? `\n原始附件路径：\n${params.attachmentContext.savedFilePath}`
      : "",
    params.attachmentContext?.extractedTextPath
      ? `\n提取文本文件路径：\n${params.attachmentContext.extractedTextPath}`
      : "",
    params.attachmentContext?.extractedText
      ? `\n提取到的附件正文（可能截断）：\n${params.attachmentContext.extractedText}`
      : "",
    "",
    "请直接输出你要发回微信的最终文本，不要加解释。",
  ].filter(Boolean).join("\n");
}

async function runCodexReply(prompt: string, model?: string): Promise<string> {
  const outputFile = path.join(
    os.tmpdir(),
    `codex-bridge-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.txt`,
  );
  const sandbox = getCodexSandbox();
  const workingDir = getCodexWorkingDir();
  const timeoutMs = getCodexTimeoutMs();
  const codexBin = getCodexBin();

  const args = [
    "exec",
    "--skip-git-repo-check",
    "-s",
    sandbox,
    "-C",
    workingDir,
    "-o",
    outputFile,
    prompt,
  ];

  if (model) {
    args.splice(2, 0, "-m", model);
  }

  return await new Promise<string>((resolve, reject) => {
    const child = spawn(codexBin, args, {
      env: {
        ...process.env,
        OTEL_SDK_DISABLED: process.env.OTEL_SDK_DISABLED || "true",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Codex timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const output = fs.existsSync(outputFile)
          ? fs.readFileSync(outputFile, "utf-8").trim()
          : "";
        try {
          fs.unlinkSync(outputFile);
        } catch {
          // best-effort
        }

        if (code === 0 && output) {
          resolve(output);
          return;
        }

        const details = tailText(
          [stderr, stdout].filter(Boolean).join("\n"),
          1500,
        );
        reject(
          new Error(
            `Codex exited with code ${code ?? -1}${details ? `\n${details}` : ""}`,
          ),
        );
      } catch (err) {
        reject(err);
      }
    });
  });
}

const chatChains = new Map<string, Promise<void>>();

function enqueueChat(chatKey: string, job: () => Promise<void>): void {
  const previous = chatChains.get(chatKey) || Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(job)
    .finally(() => {
      if (chatChains.get(chatKey) === next) {
        chatChains.delete(chatKey);
      }
    });
  chatChains.set(chatKey, next);
  next.catch((err) => {
    logError(`会话 ${chatKey} 处理失败: ${String(err)}`);
  });
}

async function sendBridgeReply(
  account: AccountData,
  replyTarget: string,
  contextToken: string,
  text: string,
): Promise<void> {
  for (const chunk of splitForWechat(text)) {
    await sendTextMessage(account.baseUrl, account.token, replyTarget, chunk, contextToken);
  }
}

async function processInboundMessage(params: {
  account: AccountData;
  chatKey: string;
  replyTarget: string;
  typingTarget: string;
  senderId: string;
  senderShort: string;
  isGroup: boolean;
  extracted: ExtractedContent;
  fileItem?: FileItem;
  freshContextToken?: string;
}): Promise<void> {
  const contextToken = params.freshContextToken || getCachedContextToken(params.replyTarget);
  if (!contextToken) {
    logError(`缺少 context_token，无法回复 ${params.replyTarget}`);
    return;
  }

  if (params.freshContextToken) {
    showTypingIndicator(
      params.account.baseUrl,
      params.account.token,
      params.typingTarget,
      params.freshContextToken,
    ).catch(() => {});
  }

  const sessionCommand = parseSessionCommand(params.extracted.text);
  if (sessionCommand) {
    let replyText = "";
    if (sessionCommand.kind === "help") {
      replyText = renderHelpText();
    } else if (sessionCommand.kind === "history") {
      replyText = renderRecentHistory(params.chatKey);
    } else if (sessionCommand.kind === "reset-chat") {
      clearChatHistory(params.chatKey);
      replyText = "当前会话记录已清空。";
    } else if (sessionCommand.kind === "show-model") {
      replyText = renderModelMenu(params.chatKey);
    } else if (sessionCommand.kind === "reset-model") {
      setChatModel(params.chatKey, undefined);
      replyText = `当前会话已恢复为 Codex 默认模型：${getDefaultCodexModel() || "未配置"}`;
    } else {
      const resolvedModel = resolveModelSelection(sessionCommand.model || "");
      if (!resolvedModel) {
        replyText = renderModelMenu(params.chatKey);
      } else {
        setChatModel(params.chatKey, resolvedModel);
        replyText = `当前会话模型已切换为：${resolvedModel}`;
      }
    }
    appendLogLine("codex-bridge", "info", "session_command", {
      chat_key: params.chatKey,
      sender_id: params.senderId,
      reply_target: params.replyTarget,
      command: params.extracted.text,
      result: replyText,
    });
    await sendBridgeReply(params.account, params.replyTarget, contextToken, replyText);
    log(`会话 ${params.chatKey} 更新模型设置: ${replyText}`);
    return;
  }

  appendHistory(params.chatKey, "user", params.extracted.text);

  try {
    const currentModel = getChatModel(params.chatKey);
    const attachmentContext = await buildAttachmentContext(
      params.chatKey,
      params.extracted,
      params.fileItem,
    );
    appendLogLine("codex-bridge", "info", "inbound_message", {
      chat_key: params.chatKey,
      sender_id: params.senderId,
      sender: params.senderShort,
      reply_target: params.replyTarget,
      is_group: params.isGroup,
      msg_type: params.extracted.msgType,
      file_name: params.fileItem?.file_name ?? null,
      saved_file_path: attachmentContext?.savedFilePath ?? null,
      extracted_text_path: attachmentContext?.extractedTextPath ?? null,
      model: currentModel || null,
      ...(params.extracted.msgType === "file"
        ? {}
        : { text: params.extracted.text }),
    });
    const prompt = buildPrompt({
      chatKey: params.chatKey,
      senderId: params.senderId,
      senderShort: params.senderShort,
      isGroup: params.isGroup,
      msgType: params.extracted.msgType,
      incomingText: params.extracted.text,
      attachmentContext,
    });
    const reply = await runCodexReply(prompt, currentModel);
    appendHistory(params.chatKey, "assistant", reply);
    appendLogLine("codex-bridge", "info", "outbound_reply", {
      chat_key: params.chatKey,
      reply_target: params.replyTarget,
      model: currentModel || null,
      text: reply,
    });
    await sendBridgeReply(params.account, params.replyTarget, contextToken, reply);
    log(`已回复 ${params.replyTarget}${currentModel ? ` model=${currentModel}` : ""}`);
  } catch (err) {
    logError(`Codex 调用失败: ${String(err)}`);
    const userFacing = process.env.CODEX_BRIDGE_DEBUG === "1"
      ? `调用 Codex 失败：${String(err).replace(/\s+/g, " ").slice(0, 500)}`
      : "我这边调用 Codex 失败了，请稍后再试。";
    appendLogLine("codex-bridge", "error", "codex_failure", {
      chat_key: params.chatKey,
      reply_target: params.replyTarget,
      model: getChatModel(params.chatKey) || null,
      error: String(err),
      user_facing: userFacing,
    });
    await sendBridgeReply(params.account, params.replyTarget, contextToken, userFacing);
  }
}

async function startPolling(account: AccountData): Promise<never> {
  const { baseUrl, token } = account;
  let getUpdatesBuf = "";
  let consecutiveFailures = 0;

  try {
    if (fs.existsSync(SYNC_BUF_FILE)) {
      getUpdatesBuf = fs.readFileSync(SYNC_BUF_FILE, "utf-8");
      log(`恢复上次同步状态 (${getUpdatesBuf.length} bytes)`);
    }
  } catch {
    // ignore
  }

  log(`开始监听微信消息并转发给 Codex，bin=${getCodexBin()} sandbox=${getCodexSandbox()} cwd=${getCodexWorkingDir()}`);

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
          consecutiveFailures = 0;
          await new Promise((resolve) => setTimeout(resolve, BACKOFF_DELAY_MS));
        } else {
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
        continue;
      }

      consecutiveFailures = 0;

      if (resp.get_updates_buf) {
        getUpdatesBuf = resp.get_updates_buf;
        try {
          ensureCredentialsDir();
          fs.writeFileSync(SYNC_BUF_FILE, getUpdatesBuf, "utf-8");
        } catch {
          // ignore
        }
      }

      for (const msg of resp.msgs ?? []) {
        if (msg.message_type !== MSG_TYPE_USER) continue;

        const extracted = extractContent(msg);
        if (!extracted) continue;
        const fileItem = getFirstFileItem(msg);
        if (extracted.msgType === "file") {
          appendLogLine("codex-bridge", "info", "wechat_file_item_raw", {
            from_user_id: msg.from_user_id ?? null,
            group_id: msg.group_id ?? null,
            context_token_present: Boolean(msg.context_token),
            item_list_length: msg.item_list?.length ?? 0,
            file_item: sanitizeFileItemForLog(fileItem),
          });
        }

        const senderId = normalizeWechatId(msg.from_user_id) || "unknown";
        const groupId = normalizeWechatId(msg.group_id);
        const isGroup = Boolean(groupId);
        const replyTarget = isGroup ? (groupId as string) : senderId;
        const chatKey = replyTarget;
        const senderShort = senderId.split("@")[0] || senderId;

        if (msg.context_token) {
          cacheContextToken(replyTarget, msg.context_token);
          if (isGroup) {
            cacheContextToken(senderId, msg.context_token);
          }
        }

        const canReply = Boolean(getCachedContextToken(replyTarget));
        log(`收到${isGroup ? "群" : "私"}消息 [${extracted.msgType}]: from=${senderShort}${isGroup ? ` group=${groupId}` : ""} can_reply=${canReply}`);
        if (!canReply) {
          logError(`消息缺少 context_token: from=${senderId}`);
          continue;
        }

        enqueueChat(chatKey, async () => {
          await processInboundMessage({
            account,
            chatKey,
            replyTarget,
            typingTarget: senderId,
            senderId,
            senderShort,
            isGroup,
            extracted,
            fileItem,
            freshContextToken: msg.context_token,
          });
        });
      }
    } catch (err) {
      consecutiveFailures++;
      logError(`轮询异常: ${String(err)}`);
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        consecutiveFailures = 0;
        await new Promise((resolve) => setTimeout(resolve, BACKOFF_DELAY_MS));
      } else {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }
}

async function main() {
  const workingDir = getCodexWorkingDir();
  if (!fs.existsSync(workingDir)) {
    throw new Error(`CODEX_BRIDGE_CWD 不存在: ${workingDir}`);
  }
  verifyCodexCli();

  let account = loadCredentials();
  if (!account) {
    account = await doQRLogin(DEFAULT_BASE_URL);
    if (!account) {
      process.exit(1);
    }
  } else {
    log(`使用已保存账号: ${account.accountId}`);
  }

  await startPolling(account);
}

main().catch((err) => {
  logError(`Fatal: ${String(err)}`);
  process.exit(1);
});
