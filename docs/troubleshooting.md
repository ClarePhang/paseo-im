# 排障指南（Troubleshooting）

从「插件没出现」到「群里不回复」，先看这里。错误文案与界面标签一一对应，可直接搜索。

## 先做三件事

```sh
paseo --version                    # 需要 0.16.0 或更新
paseo plugin ls --json             # 找 paseo-im：enabled / status / error
paseo plugin logs paseo-im         # 最近日志（含 [paseo] Plugin ready 与渠道错误）
```

- `status: "running"` 且 `enabled: true` 才算加载成功；否则先看 `error` 字段与日志。
- 维护者/贡献者可在仓库内跑隔离冒烟（不碰当前 daemon）：`node scripts/smoke-paseo-compat.mjs`。
- 版本兼容范围见 [README 的 Paseo compatibility 表](../README.zh-CN.md)。

## 安装与加载

| 现象 | 处理 |
| --- | --- |
| 安装后侧栏没有 **IM** 入口 | 确认 Paseo ≥ 0.16.0；`paseo plugin ls --json` 中 `paseo-im` 应为 `running`/`enabled`；`paseo plugin reload paseo-im` 后重试；仍失败看 `paseo plugin logs paseo-im`。 |
| 目录安装报 `Could not resolve type dependency` / `Could not resolve "@getpaseo/client"` | 目录源是原地构建、不执行清单 `build`：先在插件目录执行 `npm ci --omit=dev --ignore-scripts` 再 `paseo plugin add <目录>`；或直接用 `paseo plugin add clarephang/im`。 |
| 升级 Paseo 后插件被拒装 / 不兼容 | 清单要求只有 `>=0.16.0`，插件运行时加载宿主自带的 `@getpaseo/client`；先升级插件到最新 release，再看 [兼容矩阵](../README.zh-CN.md)。仍失败请附 Paseo 版本提 issue。 |
| Paseo 0.19+ 报 `Cannot find module '@larksuiteoapi/node-sdk'` | v0.1.6 之前的加载锚点问题；升级插件到 v0.1.6+。 |
| Paseo 0.22+ 日志循环 `code:4401` / `Password required`，设置页去向加载不出 | v0.1.8 之前的 daemon 端点问题；升级插件到 v0.1.8+（owner socket 连接）。 |
| 报 `无法连接本地 Paseo daemon：…` / `插件正在停止，无法连接本地 Paseo daemon。` | 插件连不上宿主：确认 daemon 在运行、版本 ≥ 0.16.0、宿主安装暴露 `@getpaseo/client`（daemon 入口或 PATH 上的 `paseo`）；重启 daemon 或 `paseo plugin reload paseo-im`。 |

## 连接与凭据

连接行显示 **需要关注 / Needs attention** 时，展开该连接看 `lastError`；也可用 **测试连接** 复验。

| 现象 | 处理 |
| --- | --- |
| `缺少必填字段：…` | 补齐表单必填项（带 `*` 的字段）。 |
| 已存在同渠道同名的启用连接 `…` | 给当前连接改名，或停用另一条同渠道连接。 |
| `最多支持 N 个连接。` | 删除不再使用的连接。 |
| `设置已在其他客户端修改，请刷新后重试。` | 刷新/重载最新设置后再保存，避免覆盖另一客户端的修改。 |
| `该渠道暂无已启用的连接，请先填写凭据连接。` | 扫码配对前先填写凭据并连接；或先启用连接。 |
| `该渠道有多个连接，请指定 connectionId 后再配对。` | 同一渠道有多条连接时，在对应连接详情页发起配对。 |
| `连接未在运行，无法审批。` / `连接未在运行，请先启用连接再配对。` | 先启用该连接（**接收消息** 开关打开且凭据有效）。 |

各渠道凭据要点：

- **Telegram**：token 形如「数字:字母数字」，从 @BotFather 获取；被 `/revoke` 或 `/token` 重置后旧 token 立即失效（401），重新复制完整 token。偶发 `fetch failed` 为瞬时抖动，插件自动重试。
- **Slack**：需要 Bot Token（`xoxb-`）与 App Token（`xapp-`），应用开启 **Socket Mode** 并带 `connections:write` scope。
- **Discord**：Developer Portal 的 Bot Token，并开启 **Message Content Intent**。
- **飞书**：App ID + App Secret；应用需 `im:message` 读取与 `im:resource` 上传权限；域选 `feishu` 或 `lark`；卡片权限不足时自动降级纯文本。
- **钉钉**：Client ID + Client Secret；应用需开通机器人能力；sessionWebhook 过期自动回退机器人接口。
- **QQ**：AppID + AppSecret；受平台被动回复窗口限制。
- **企业微信（智能机器人）**：Bot ID + Secret，或扫码配对；官方流式回复 `replyStream`。
- **企业微信自建应用**：corpId / agentId / secret / token / AESKey，且必须提供**公网可达的回调基址**（企业微信服务器能访问到你的 daemon）。
- **WhatsApp**：扫码配对（Baileys 多设备）；非官方协议，存在封号风险。
- **微信**：扫码登录 + 配对码（iLink 机器人 API）；仅私聊；未公开接口，存在稳定性与账号风险。
- **iMessage**：仅 macOS daemon，需完全磁盘访问 + Messages 自动化；Linux 会提示不支持。
- **Matrix**：homeserver + accessToken 或密码；暂不支持 E2EE。

## 消息收发

| 现象 / 错误文案 | 处理 |
| --- | --- |
| `尚未配置消息去向：请在 Paseo → IM 中为该会话选择聊天或工作区。` | 连接详情页 → **消息去向** → 选 **工作区（每会话新建聊天）** 或 **已有 Paseo 聊天** → **保存设置**。去向类型为 **未设置（不响应）** 时消息会被忽略。 |
| `所选的 Paseo 聊天当前不可用（可能已归档）。` | 换一个聊天，或改用工作区去向。 |
| `关联的 Paseo 聊天无法恢复，请先在 Paseo 中检查其提供方与工作区：…` | 在 Paseo 中确认该聊天的提供方/工作区可用；或改选其他聊天/工作区。 |
| `该 Paseo 聊天已绑定其他 IM 会话。…` | 在路由设置中开启 **多会话共享此聊天历史**，或另选一个聊天。 |
| `所选工作区不可用（可能已归档）。` / `无法在该工作区创建新的 IM 会话聊天…` | 工作区已归档或不可用；换一个工作区。 |
| `当前账号未被授权使用此机器人（directMessages=…, groupUsers=…）…` | 在连接详情页 **访问策略 → 用户名单** 加入发送者 ID（按渠道 sender id 形态），或把私聊/群聊权限放宽为所有人。 |
| 群里发消息没有回复 | 默认 **群聊触发** 是「被 @ 或回复时」；默认 **群聊请求权限** 是「仅名单用户」且 **群接入方式** 是「接入需审批」：先 @/回复机器人、把发送者 ID 加入 **用户名单**，再到连接详情页 **待审批群组** 批准该群。QQ / 钉钉 / 企业微信自建应用 / iMessage 不支持群管理员查询，按名单用户处理。 |
| `任务执行失败：…` / `任务执行失败，请在 Paseo 中查看详情。` | 到 Paseo 对应聊天看错误详情（提供方、模型、权限等）。 |
| `任务未能完成，请在 Paseo 中查看详情。` | 任务被中断或未产生结果；在 Paseo 中查看该聊天。 |
| `任务已完成，但没有产生文本回复。` | agent 只执行了工具/操作没有输出文本；属正常结果。 |
| `任务正在等待权限确认，请在 Paseo 中处理。` | agent 请求了权限；在 Paseo 中批准/拒绝后继续。 |
| `回答未能确认送达，请在 Paseo 中检查该聊天。` | 结果已生成但投递未确认；到 Paseo 查看聊天内容。 |
| 超时后任务仍在跑，之后又收到回复 | 预期行为：等待超时后任务继续，完成后结果补发回原会话（明确失败最多重试三次，结果不明确不重试）。 |

## 已知限制

完整列表见 [README 的已知限制一节](../README.zh-CN.md)；要点：

- 仅 QQ / Telegram / 微信在本机实机验证，飞书 / Discord 为社区实机验证，其余 7 个渠道单测齐备、实机联调待凭据（[docs/status.md](./status.md) §1）。
- 微信 / WhatsApp 为非官方协议，可能随时失效并存在账号风险；Matrix 不支持 E2EE；iMessage 仅 macOS；企业微信自建应用需要公网回调基址。
- 附件保留是预留设置，自动清理尚未实现；语音消息保存为文件，不做转写。

## 提 issue 前准备

到 [GitHub Issues](https://github.com/ClarePhang/paseo-im/issues/new/choose) 按模板提交，并附：

1. `paseo --version`、插件版本/tag/commit（`paseo plugin ls --json` 中的 `paseo-im` 条目）。
2. 渠道、发生阶段（接入/入站/回复/进度/媒体/稳定性）、复现步骤。
3. `paseo plugin logs paseo-im` 对应时段的日志尾部（保留原始堆栈行）。
4. **脱敏**：不要粘贴真实 token / AppSecret / 完整用户 ID / 聊天隐私内容；示例用占位符（`token-abc`、`user-1@im.wechat`、`<msg-id>`）。

更多根因与取证方法见 [docs/gotchas.md](./gotchas.md) §6。
