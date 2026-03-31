#!/usr/bin/env bun
/**
 * WeChat Channel Setup — standalone QR login tool.
 *
 * Run this BEFORE starting the channel to authenticate with WeChat:
 *   bun setup.ts
 *
 * Credentials are saved to ~/.claude/channels/wechat/account.json.
 * The channel server reads them at startup.
 */

import fs from "node:fs";
import {
  CREDENTIALS_FILE,
  DEFAULT_BASE_URL,
  fetchQRCode,
  pollQRStatus,
  saveCredentials,
} from "./wechat-common.ts";

async function main() {
  // Check existing credentials
  if (fs.existsSync(CREDENTIALS_FILE)) {
    try {
      const existing = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, "utf-8"));
      console.log(`已有保存的账号: ${existing.accountId}`);
      console.log(`保存时间: ${existing.savedAt}`);
      console.log();
      const readline = await import("node:readline");
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      const answer = await new Promise<string>((resolve) => {
        rl.question("是否重新登录？(y/N) ", resolve);
      });
      rl.close();
      if (answer.toLowerCase() !== "y") {
        console.log("保持现有凭据，退出。");
        process.exit(0);
      }
    } catch {
      // ignore
    }
  }

  console.log("正在获取微信登录二维码...\n");
  const qrResp = await fetchQRCode(DEFAULT_BASE_URL);

  // Display QR code
  // Always print the raw URL first so it's accessible even if terminal rendering fails.
  // In some environments (e.g. Claude Code's built-in terminal, piped output, or
  // non-UTF-8 locales) qrcode-terminal's block characters render as garbled bytes.
  // The URL lets users scan via browser, WeChat's "Scan from album", or any QR tool.
  console.log(`扫码链接（可复制到浏览器或用"从相册选取"扫描）:\n${qrResp.qrcode_img_content}\n`);

  try {
    const qrterm = await import("qrcode-terminal");
    await new Promise<void>((resolve) => {
      qrterm.default.generate(
        qrResp.qrcode_img_content,
        { small: true },
        (qr: string) => {
          console.log(qr);
          resolve();
        },
      );
    });
  } catch {
    // qrcode-terminal unavailable — URL above is sufficient
  }

  console.log("请用微信扫描上方二维码（或复制链接到浏览器打开）...\n");

  const deadline = Date.now() + 480_000;
  let scannedPrinted = false;

  while (Date.now() < deadline) {
    const status = await pollQRStatus(DEFAULT_BASE_URL, qrResp.qrcode);

    switch (status.status) {
      case "wait":
        process.stdout.write(".");
        break;
      case "scaned":
        if (!scannedPrinted) {
          console.log("\n👀 已扫码，请在微信中确认...");
          scannedPrinted = true;
        }
        break;
      case "expired":
        console.log("\n二维码已过期，请重新运行 setup。");
        process.exit(1);
        break;
      case "confirmed": {
        if (!status.ilink_bot_id || !status.bot_token) {
          console.error("\n登录失败：服务器未返回完整信息。");
          process.exit(1);
        }

        const account = {
          token: status.bot_token,
          baseUrl: status.baseurl || DEFAULT_BASE_URL,
          accountId: status.ilink_bot_id,
          userId: status.ilink_user_id,
          savedAt: new Date().toISOString(),
        };

        saveCredentials(account);

        console.log(`\n✅ 微信连接成功！`);
        console.log(`   账号 ID: ${account.accountId}`);
        console.log(`   用户 ID: ${account.userId}`);
        console.log(`   凭据保存至: ${CREDENTIALS_FILE}`);
        console.log();
        console.log("现在可以启动 Claude Code 通道：");
        console.log(
          "  claude --dangerously-load-development-channels server:wechat",
        );
        process.exit(0);
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  console.log("\n登录超时，请重新运行。");
  process.exit(1);
}

main().catch((err) => {
  console.error(`错误: ${err}`);
  process.exit(1);
});
