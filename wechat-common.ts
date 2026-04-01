import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CHANNEL_VERSION = "0.2.0";
export const DEFAULT_BASE_URL = "https://ilinkai.weixin.qq.com";
export const CDN_BASE_URL = "https://novac2c.cdn.weixin.qq.com/c2c";
export const BOT_TYPE = "3";
export const CREDENTIALS_DIR = path.join(
  process.env.HOME || "~",
  ".claude",
  "channels",
  "wechat",
);
export const CREDENTIALS_FILE = path.join(CREDENTIALS_DIR, "account.json");
export const CONTEXT_TOKEN_FILE = path.join(CREDENTIALS_DIR, "context_tokens.json");
export const BRIDGE_STATE_DIR = path.join(
  process.env.HOME || "~",
  ".codex-wechat-bridge",
);
export const LONG_POLL_TIMEOUT_MS = 35_000;

export const MSG_TYPE_USER = 1;
export const MSG_TYPE_BOT = 2;
export const MSG_STATE_FINISH = 2;

export const MSG_ITEM_TEXT = 1;
export const MSG_ITEM_IMAGE = 2;
export const MSG_ITEM_VOICE = 3;
export const MSG_ITEM_FILE = 4;
export const MSG_ITEM_VIDEO = 5;

export type AccountData = {
  token: string;
  baseUrl: string;
  accountId: string;
  userId?: string;
  savedAt: string;
};

export type ExtractedContent = {
  text: string;
  msgType: "text" | "voice" | "image" | "file" | "video" | "unknown";
};

export interface QRCodeResponse {
  qrcode: string;
  qrcode_img_content: string;
}

export interface QRStatusResponse {
  status: "wait" | "scaned" | "confirmed" | "expired";
  bot_token?: string;
  ilink_bot_id?: string;
  baseurl?: string;
  ilink_user_id?: string;
}

export interface TextItem {
  text?: string;
}

export interface ImageItem {
  aes_key?: string;
  cdn_url?: string;
  encrypt_query_param?: string;
  width?: number;
  height?: number;
  media_id?: string;
}

export interface VoiceItem {
  text?: string;
  aes_key?: string;
  cdn_url?: string;
  encrypt_query_param?: string;
  duration_ms?: number;
}

export interface MediaRef {
  aes_key?: string;
  cdn_url?: string;
  encrypt_query_param?: string;
  full_url?: string;
  media_id?: string;
}

export interface FileItem {
  file_name?: string;
  file_size?: number;
  aes_key?: string;
  cdn_url?: string;
  encrypt_query_param?: string;
  media_id?: string;
  media?: MediaRef;
}

export interface VideoItem {
  aes_key?: string;
  cdn_url?: string;
  encrypt_query_param?: string;
  duration_ms?: number;
  thumb_cdn_url?: string;
  media_id?: string;
}

export interface RefMessage {
  message_item?: MessageItem;
  title?: string;
}

export interface MessageItem {
  type?: number;
  text_item?: TextItem;
  image_item?: ImageItem;
  voice_item?: VoiceItem;
  file_item?: FileItem;
  video_item?: VideoItem;
  ref_msg?: RefMessage;
}

export interface WeixinMessage {
  from_user_id?: string;
  to_user_id?: string;
  client_id?: string;
  session_id?: string;
  group_id?: string;
  message_type?: number;
  message_state?: number;
  item_list?: MessageItem[];
  context_token?: string;
  create_time_ms?: number;
}

export interface GetUpdatesResp {
  ret?: number;
  errcode?: number;
  errmsg?: string;
  msgs?: WeixinMessage[];
  get_updates_buf?: string;
  longpolling_timeout_ms?: number;
}

export function normalizeWechatId(value?: string | null): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function decryptAesEcb(data: Buffer, keyBase64: string): Buffer {
  const base64Decoded = Buffer.from(keyBase64, "base64");
  const decodedText = base64Decoded.toString("utf-8").trim();
  const key = /^[0-9a-fA-F]{32}$/.test(decodedText)
    ? Buffer.from(decodedText, "hex")
    : base64Decoded;
  const decipher = crypto.createDecipheriv("aes-128-ecb", key, null);
  decipher.setAutoPadding(true);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

export function encryptAesEcb(data: Buffer, key: Buffer): Buffer {
  const cipher = crypto.createCipheriv("aes-128-ecb", key, null);
  cipher.setAutoPadding(true);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

export function resolveWechatCdnUrl(params: {
  cdnUrl?: string;
  encryptQueryParam?: string;
}): string {
  if (params.cdnUrl) {
    if (/^https?:\/\//.test(params.cdnUrl)) {
      return params.cdnUrl;
    }
    return new URL(params.cdnUrl.replace(/^\//, ""), `${CDN_BASE_URL}/`).toString();
  }
  if (params.encryptQueryParam) {
    return `${CDN_BASE_URL}?${params.encryptQueryParam.replace(/^\?/, "")}`;
  }
  throw new Error("missing CDN reference");
}

export async function downloadAndDecryptMedia(
  mediaRef: {
    cdnUrl?: string;
    encryptQueryParam?: string;
  },
  aesKeyBase64: string,
): Promise<Buffer> {
  const res = await fetch(resolveWechatCdnUrl(mediaRef), {
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`CDN download failed: ${res.status}`);
  const encrypted = Buffer.from(await res.arrayBuffer());
  return decryptAesEcb(encrypted, aesKeyBase64);
}

export function getFirstFileItem(msg: WeixinMessage): FileItem | undefined {
  for (const item of msg.item_list ?? []) {
    if (item.type === MSG_ITEM_FILE) {
      return item.file_item;
    }
  }
  return undefined;
}

export function loadJsonFile<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export function ensureCredentialsDir(): void {
  fs.mkdirSync(CREDENTIALS_DIR, { recursive: true });
}

export function ensureBridgeStateDir(): void {
  fs.mkdirSync(BRIDGE_STATE_DIR, { recursive: true });
}

export function loadCredentials(): AccountData | null {
  try {
    if (!fs.existsSync(CREDENTIALS_FILE)) return null;
    return JSON.parse(fs.readFileSync(CREDENTIALS_FILE, "utf-8"));
  } catch {
    return null;
  }
}

export function saveCredentials(data: AccountData): void {
  ensureCredentialsDir();
  fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(data, null, 2), "utf-8");
  try {
    fs.chmodSync(CREDENTIALS_FILE, 0o600);
  } catch {
    // best-effort
  }
}

function randomWechatUin(): string {
  const uint32 = crypto.randomBytes(4).readUInt32BE(0);
  return Buffer.from(String(uint32), "utf-8").toString("base64");
}

function buildHeaders(token?: string, body?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    AuthorizationType: "ilink_bot_token",
    "X-WECHAT-UIN": randomWechatUin(),
  };
  if (body) {
    headers["Content-Length"] = String(Buffer.byteLength(body, "utf-8"));
  }
  if (token?.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

export async function apiFetch(params: {
  baseUrl: string;
  endpoint: string;
  body: string;
  token?: string;
  timeoutMs: number;
}): Promise<string> {
  const base = params.baseUrl.endsWith("/")
    ? params.baseUrl
    : `${params.baseUrl}/`;
  const url = new URL(params.endpoint, base).toString();
  const headers = buildHeaders(params.token, params.body);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: params.body,
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text}`);
    return text;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

export async function fetchQRCode(baseUrl: string): Promise<QRCodeResponse> {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = new URL(
    `ilink/bot/get_bot_qrcode?bot_type=${encodeURIComponent(BOT_TYPE)}`,
    base,
  );
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`QR fetch failed: ${res.status}`);
  return (await res.json()) as QRCodeResponse;
}

export async function pollQRStatus(
  baseUrl: string,
  qrcode: string,
): Promise<QRStatusResponse> {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = new URL(
    `ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`,
    base,
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35_000);
  try {
    const res = await fetch(url.toString(), {
      headers: { "iLink-App-ClientVersion": "1" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`QR status failed: ${res.status}`);
    return (await res.json()) as QRStatusResponse;
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === "AbortError") {
      return { status: "wait" };
    }
    throw err;
  }
}

export function extractContent(msg: WeixinMessage): ExtractedContent | null {
  if (!msg.item_list?.length) return null;

  for (const item of msg.item_list) {
    switch (item.type) {
      case MSG_ITEM_TEXT: {
        if (!item.text_item?.text) continue;
        let text = item.text_item.text;
        if (item.ref_msg?.title) {
          text = `[引用: ${item.ref_msg.title}]\n${text}`;
        }
        return { text, msgType: "text" };
      }
      case MSG_ITEM_VOICE: {
        const transcript = item.voice_item?.text;
        return {
          text: transcript ? `[语音转文字] ${transcript}` : "[语音消息（无文字转录）]",
          msgType: "voice",
        };
      }
      case MSG_ITEM_IMAGE: {
        const img = item.image_item;
        const dims = img?.width && img?.height ? ` (${img.width}×${img.height})` : "";
        return {
          text: `[图片${dims}]`,
          msgType: "image",
        };
      }
      case MSG_ITEM_FILE: {
        const file = item.file_item;
        const name = file?.file_name ? ` "${file.file_name}"` : "";
        const size = file?.file_size ? ` (${(file.file_size / 1024).toFixed(1)} KB)` : "";
        return {
          text: `[文件${name}${size}]`,
          msgType: "file",
        };
      }
      case MSG_ITEM_VIDEO: {
        const video = item.video_item;
        const duration = video?.duration_ms ? ` (${(video.duration_ms / 1000).toFixed(1)}s)` : "";
        return {
          text: `[视频${duration}]`,
          msgType: "video",
        };
      }
      default:
        return { text: `[未知消息类型 ${item.type}]`, msgType: "unknown" };
    }
  }

  return null;
}
