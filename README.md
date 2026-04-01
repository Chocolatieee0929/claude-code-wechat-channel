# Claude Code WeChat Channel

将微信消息桥接到 Claude Code 会话或本地 Codex CLI 的微信桥接工具。

基于微信官方 ClawBot ilink API（与 `@tencent-weixin/openclaw-weixin` 使用相同协议），让你在微信中直接与 Claude Code 或本地 Codex 对话。

## 工作原理

Claude 模式：

```
微信 (iOS) → WeChat ClawBot → ilink API → [本插件] → Claude Code Session
                                                  ↕
Claude Code ← MCP Channel Protocol ← wechat_reply tool
```

Codex 模式：

```
微信 (iOS) → WeChat ClawBot → ilink API → [本插件] → codex exec
                                                  ↕
                                           本地仓库 / Codex CLI
```

## 前置要求

- [Node.js](https://nodejs.org) >= 18（或 [Bun](https://bun.sh) >= 1.0）
- [Claude Code](https://claude.com/claude-code) >= 2.1.80
- claude.ai 账号登录或 API key（`ANTHROPIC_API_KEY`）
- 微信 iOS 最新版（需支持 ClawBot 插件）

## 快速开始

### 1. 微信扫码登录

```bash
npx claude-code-wechat-channel setup
```

终端会显示二维码，用微信扫描并确认。凭据保存到 `~/.claude/channels/wechat/account.json`。

### 2. 生成 MCP 配置

```bash
npx claude-code-wechat-channel install
```

这会在当前目录生成（或更新） `.mcp.json`，指向本插件。

### 3. 启动 Claude Code + WeChat 通道

```bash
claude --dangerously-load-development-channels server:wechat
```

### 3b. 启动 Codex 自动桥接

```bash
npx claude-code-wechat-channel start-codex
```

默认使用安全的 `read-only` sandbox。可通过环境变量调整：

```bash
CODEX_BRIDGE_CWD=/path/to/repo \
CODEX_BRIDGE_SANDBOX=workspace-write \
CODEX_BRIDGE_TIMEOUT_MS=300000 \
npx claude-code-wechat-channel start-codex
```

可选环境变量：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `CODEX_BRIDGE_CWD` | 当前目录 | `codex exec` 的工作目录 |
| `CODEX_BRIDGE_BIN` | `codex` | Codex CLI 可执行文件路径 |
| `CODEX_BRIDGE_SANDBOX` | `read-only` | 可选 `read-only` / `workspace-write` / `danger-full-access` |
| `CODEX_BRIDGE_TIMEOUT_MS` | `300000` | 单次 Codex 调用超时 |
| `CODEX_BRIDGE_MAX_HISTORY` | `12` | 每个微信会话保留的历史消息数 |
| `CODEX_BRIDGE_SYSTEM_PROMPT` | 内置提示词 | 覆盖默认微信回复提示词 |
| `CODEX_BRIDGE_DEBUG` | `0` | 设为 `1` 时会把错误细节回发给微信 |

Codex 会话命令：

```text
/help
/history
/reset
/model
/model 1
/model gpt-5.4
/model gpt-5.4-mini
/model default
```

这些命令只对当前微信会话生效：
- 私聊按用户生效
- 群聊按群生效

### 4. 在微信中发消息

打开微信，找到 ClawBot 对话，发送消息。消息会出现在 Claude Code 终端中，Claude 的回复会自动发回微信。

## 命令说明

| 命令 | 说明 |
|------|------|
| `npx claude-code-wechat-channel setup` | 微信扫码登录 |
| `npx claude-code-wechat-channel install` | 生成 `.mcp.json` 配置（Claude 模式） |
| `npx claude-code-wechat-channel start` | 启动 Claude MCP Channel 服务器 |
| `npx claude-code-wechat-channel start-codex` | 启动 WeChat -> Codex 自动桥接 |
| `npx claude-code-wechat-channel help` | 显示帮助 |

## 技术细节

- **消息接收**: 通过 `ilink/bot/getupdates` 长轮询获取微信消息
- **消息发送**: 通过 `ilink/bot/sendmessage` 发送回复
- **认证**: 使用 `ilink/bot/get_bot_qrcode` QR 码登录获取 Bearer Token
- **协议**: 基于 MCP (Model Context Protocol) 的 Channel 扩展
- **Codex 集成**: 通过本地 `codex exec` 非交互调用实现自动回复
- **日志**: 详细会话内容记录在 `~/.codex-wechat-bridge/logs/` 下的 JSONL 日志文件
- **附件处理**: Codex 模式会将可下载附件保存到 `~/.codex-wechat-bridge/attachments/`；其中 `.docx`、`.txt`、`.md`、`.csv`、`.json`、`.xml`、`.html`、`.yaml`、`.yml` 会自动提取正文供模型参考，其他格式至少会把本地文件路径交给 Codex
- **附件日志**: 日志只记录附件文件名与保存路径，不记录附件正文
- **文件协议调试**: 当前已兼容 `cdn_url` 和 `encrypt_query_param` 两种媒体引用字段，并会记录附件元信息键名用于排查微信文件协议差异

## 注意事项

- 当前为 research preview 阶段，需要使用 `--dangerously-load-development-channels` 标志
- Claude Code 会话关闭后通道也会断开
- Codex 模式依赖本机已安装并可用的 `codex` CLI
- 如需允许 Codex 修改仓库，请显式设置 `CODEX_BRIDGE_SANDBOX=workspace-write` 或更高权限
- 微信登录凭据仍保留在 `~/.claude/channels/wechat/`
- 终端默认只输出摘要；详细消息、回复和错误会写入 `~/.codex-wechat-bridge/logs/wechat-channel.log` 或 `~/.codex-wechat-bridge/logs/codex-bridge.log`
- 附件下载默认上限为 32 MB，正文自动提取默认上限为 8 MB
- 微信 ClawBot 目前仅支持 iOS 最新版
- 每个 ClawBot 只能连接一个 agent 实例

## License

MIT
