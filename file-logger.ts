import fs from "node:fs";
import path from "node:path";

import { BRIDGE_STATE_DIR, ensureBridgeStateDir } from "./wechat-common.ts";

const LOGS_DIR = path.join(BRIDGE_STATE_DIR, "logs");

export function appendLogLine(
  logName: string,
  level: "info" | "error",
  message: string,
  details?: Record<string, unknown>,
): void {
  try {
    ensureBridgeStateDir();
    fs.mkdirSync(LOGS_DIR, { recursive: true });
    const logFile = path.join(LOGS_DIR, `${logName}.log`);
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      message,
      ...(details ? { details } : {}),
    });
    fs.appendFileSync(logFile, line + "\n", "utf-8");
  } catch {
    // best-effort
  }
}
