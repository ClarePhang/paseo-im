# paseo-im

<img src="assets/icon.png" width="96" height="96" alt="paseo-im logo">

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![CI](https://github.com/ClarePhang/paseo-im/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ClarePhang/paseo-im/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ClarePhang/paseo-im)](https://github.com/ClarePhang/paseo-im/releases)
[![Paseo compatibility](https://github.com/ClarePhang/paseo-im/actions/workflows/paseo-compat.yml/badge.svg)](https://github.com/ClarePhang/paseo-im/actions/workflows/paseo-compat.yml)
![Channels](https://img.shields.io/badge/IM%20channels-12-blue)
![Paseo](https://img.shields.io/badge/Paseo-%3E%3D0.16.0-green)

**把 12 个 IM 渠道接入 Paseo agent。** 从飞书、微信、钉钉、企业微信智能机器人、企业微信自建应用、QQ、Slack、Telegram、Discord、WhatsApp、iMessage 或 Matrix 发消息，绑定的 Paseo agent 会以渠道原生形态回复：编辑原消息、流式卡片、typing 指示或分段文本。

[English](./README.md)

- **一个插件接入 12 渠道** — 每个渠道提供凭据字段或扫码配对，并带品牌渠道图标。
- **渠道原生进度回复** — 按平台展示流式卡片/消息、编辑消息或 typing 指示。
- **路由与安全** — 已有聊天或按会话独立工作区 agent、访问名单、群准入、乐观 revision 锁、防重放和超时补发。
- **双语设置页** — 独立的 **机器人设置** 与 **语言** tab；语言偏好（自动 / English / 简体中文）按设备保存。

![Telegram 接入演示：IM 侧栏 → Telegram → 连接表单](./docs/assets/quickstart-telegram-zh.gif)

*在空的隔离 Paseo home 中用插件真实设置界面录制。*

## Telegram 5 分钟快速上手

需要 Paseo **0.16.0 或更新**（清单 `requirements.paseo: ">=0.16.0"`；运行时加载宿主自带的 `@getpaseo/client`，不打包固定副本，宿主升级不会被窄版本范围拒装）。

1. **安装** — 发布为 TS 源码，安装时自动执行 `npm ci --omit=dev --ignore-scripts` 并构建：

   ```sh
   paseo plugin add clarephang/im
   ```

2. **创建机器人** — 在 Telegram 打开 [@BotFather](https://t.me/BotFather)，发送 `/newbot`，复制返回的 token。
3. **接入** — Paseo 侧栏 **IM** → **Telegram** → 把 token 粘贴到 **Bot Token** → **连接**。
4. **选择去向** — 在连接详情页打开 **消息去向**，**去向类型** 选 **工作区（每会话新建聊天）** 并选好工作区、提供方、模型（或选 **已有 Paseo 聊天**），点击 **保存设置**。
5. **发消息** — 在 Telegram 里给机器人发任意消息；私聊直接回复，群聊被 @ 或回复时回复。

完整步骤、字段说明与排障：[Telegram 快速上手](./docs/quickstart.md) · [English](./docs/en/quickstart.md)。从本地目录安装：先在该目录执行 `npm ci --omit=dev --ignore-scripts`（目录源原地构建，不会自动执行清单里的 build），再 `paseo plugin add /absolute/path/to/paseo-im`。

安装后侧栏出现 **IM** 入口（侧栏行与 Command Center 使用同款内联 SVG logo），插件列表/设置页显示 `assets/icon.png`。完整图文流程（本地安装、app.paseo.sh 授权、设置页与 registry 发布检查）见 [Paseo 插件发布与安装（图文）](./docs/publisher-guide.md) · [English](./docs/en/publisher-guide.md)。插件市场展示页见 [OVERVIEW.zh-CN.md](./OVERVIEW.zh-CN.md) · [OVERVIEW.md](./OVERVIEW.md)。

## 界面预览

![IM 主屏：12 渠道与插件设置入口](./assets/screenshots/im-screen-zh.png)

| 机器人设置 | 语言偏好 |
| --- | --- |
| ![机器人设置](./assets/screenshots/settings-zh.png) | ![语言偏好](./assets/screenshots/language-zh.png) |

## 工作原理

```mermaid
flowchart LR
  IM[IM 渠道] --> Adapter[渠道适配器]
  Adapter --> Bridge[桥接层：准入、路由、队列]
  Bridge --> Agent[Paseo agent]
  Agent --> Progress[原生进度回复]
  Progress --> IM
```

每个连接在插件的 daemon 进程中运行一个渠道适配器：维护传输（长轮询、WebSocket、Socket Mode、HTTP 回调或本机 Messages 数据库），把入站消息标准化，并通过平台 API 发送回复。与渠道无关的桥接层负责访问策略、路由、按会话串行、进度展示、澄清提问和超时恢复。

## 适用场景

- **个人多 IM 助手** — 在任意一个聊天软件里和同一个 Paseo agent 对话。
- **按会话独立工作区** — 每个 IM 会话创建独立 agent，可配置提供方、模型、模式、思考等级和系统提示词。
- **群访问控制** — 在设置页审批待加入群，并选择群消息需要 @/回复触发或接受全部消息。

## 接入渠道

| 渠道 | 凭据 | 进度展示 | 实机验证 | 备注 |
| --- | --- | --- | --- | --- |
| Telegram | @BotFather Bot Token | 编辑同一条消息 + typing | ✅ 本机 | 私聊直答、群聊 @/回复触发；topic 支持原生线程 |
| Slack | Bot Token (xoxb) + App Token (xapp)，需 Socket Mode | 原生流式消息 | 🧪 单测 | 需 `connections:write` 等 scope |
| Discord | Developer Portal Bot Token | 编辑消息 + typing | ✅ 社区 | 需开启 Message Content Intent；群首条 @ 自动建线程 |
| 飞书 | App ID + App Secret（feishu/lark 域） | cardkit 流式卡（无权限时降级直发） | ✅ 社区 | 需 `im:message` 读取与 `im:resource` 上传权限 |
| 钉钉 | Client ID + Client Secret | AI Card 流式 | 🧪 单测 | 需开通机器人能力；sessionWebhook 过期自动回退机器人接口 |
| QQ | AppID + AppSecret | typing | ✅ 本机 | markdown 被拒自动回退纯文本；受被动回复窗口限制 |
| 企业微信（智能机器人） | Bot ID + Secret 或扫码配对 | 官方流式回复 replyStream | 🧪 单测 | — |
| 企业微信自建应用 | corpId / agentId / secret / token / AESKey | 加密应答 + 主动发送 | 🧪 单测 | **需要公网可达的回调基址** |
| WhatsApp | 扫码配对（Baileys 多设备协议） | 编辑消息 + composing + 已读 | 🧪 单测 | 非官方协议，存在封号风险；默认自聊模式可在策略中放宽 |
| 微信 | 扫码登录 + 配对码（iLink 机器人 API） | typing（sendtyping） | ✅ 本机 | 仅私聊；未公开接口，稳定性风险 |
| iMessage | 无凭据（macOS 权限） | 直接最终回复 | 🧪 单测 | 仅 macOS daemon：完全磁盘访问 + Messages 自动化；Linux 显示不支持 |
| Matrix | homeserver + accessToken 或密码 | m.replace 编辑 + typing | 🧪 单测 | E2EE 暂不支持 |

**实机验证** 图例：✅ 本机 = 本机实机验收通过；✅ 社区 = 社区贡献者实机验证；🧪 单测 = 适配器与无凭证测试齐备，实机联调待凭据。单一事实源：[docs/status.md](./docs/status.md) §1；验收流水：[docs/acceptance-log.md](./docs/acceptance-log.md)。

## Paseo 兼容性

插件运行时加载宿主自带的 `@getpaseo/client`（不打包固定副本），daemon 握手随宿主升级而匹配，不锁死单一版本。每周 CI（[paseo-compat.yml](./.github/workflows/paseo-compat.yml)）在隔离的 Paseo home 里对最新版本与清单下界做真实安装，并检查 `im.list`（12 渠道）、`im.choices`（宿主 client 握手）、reload、disable、enable。

| Paseo | 插件 | 验证方式 |
| --- | --- | --- |
| 0.23.x（latest） | 当前 `main` | 每周 CI 冒烟：仓库源码安装 + registry pin（`clarephang/im`） |
| 0.16.0（清单下界） | 当前 `main` | 每周 CI 冒烟：仓库源码安装 |
| 0.22.x | v0.1.8+ | owner socket 连接 daemon（[gotchas §10](./docs/gotchas.md)） |
| 0.19.x–0.21.x | v0.1.6+ | Paseo 0.19 插件加载与 closed 聊天恢复（[gotchas §1](./docs/gotchas.md)、§5.10） |
| 0.16.x–0.18.x | v0.1.5+ | 运行时加载宿主 client；`requirements.paseo: ">=0.16.0"`（0.16.2 全新安装已验证，issue #1） |

下界与最新版之间的中间版本未逐一在 CI 覆盖；若某个 Paseo 版本导致插件异常，请附 Paseo 版本与 `paseo plugin logs paseo-im` 提 issue。

## 消息去向

每个连接选择默认去向，并可按会话覆盖：

- **已有 Paseo 聊天**：消息进同一 agent 与历史（可显式开启多会话共享）。
- **工作区**：每个 IM 会话在工作区新建独立 agent（提供方/模型/模式/思考等级/系统提示词可定制）。

保存新去向时会自动迁移跟随旧 agent 的会话绑定，详见 gotchas §5.8。

## 访问与安全

- 私聊：所有人 或 名单用户（用户 ID 名单，按渠道 sender id 形态）。
- 群聊触发：@/回复 或 全部消息；请求权限：名单 / 群管理员 / 全员。
- 群接入：自动接入 或 审批后生效（设置页审批、可移出）。
- 机密（token/secret）存 `$PASEO_HOME/plugin-data/paseo-im/secrets/<id>.json`（0600）；连接配置不含机密，写入带乐观锁。
- 派发防重放：每条消息生成确定性 id，恢复后在 agent 时间线回查，绝不重复发送。
- 超时补发：等待超时后任务继续，完成结果补发回原会话（明确失败最多三次，结果不明确不重试）。
- agent 提问（clarification）转发到 IM，回复选项序号即可代答。

## 机器人设置

图片输入限制（原图上限/模型单张/总量/张数）、附件保留（预留设置，自动清理尚未实现）、忙时行为（排队/插话）、延迟结果补发等待窗口。

在 **Paseo 设置 → 插件 → IM** 的「机器人设置 / 语言」tab 中编辑，或在 IM 侧栏主屏点击 **插件设置** 进入。IM 侧栏主屏专注渠道与连接管理；语言是设备级偏好（自动跟随 / English / 简体中文），对插件渲染内容立即生效；宿主渲染的标题仍跟随 Paseo 应用语言。

## 已知限制

- **渠道实机验证不均衡** — 仅 QQ、Telegram、微信在维护者本机实机验证；飞书、Discord 为社区实机验证；其余 7 个渠道适配器与无凭证测试齐备，实机联调待凭据。见 [接入渠道](#接入渠道) 与 [docs/status.md](./docs/status.md) §1。
- **非官方协议** — 微信使用未公开的 iLink 机器人 API（仅私聊），WhatsApp 使用非官方 Baileys 多设备协议；两者都可能随时失效并存在账号风险，使用即代表知晓并自行承担。
- **平台限制** — iMessage 仅支持 macOS daemon 宿主（完全磁盘访问 + Messages 自动化）；企业微信自建应用需要公网可达的回调基址；Matrix 暂不支持 E2EE；语音消息保存为文件，不做转写。
- **附件保留是预留设置** — 自动清理尚未实现。
- **必须配置消息去向** — 去向类型为 **未设置（不响应）** 时消息会被忽略。群聊默认策略较保守：仅 @/回复触发、仅名单用户、接入需审批。QQ / 钉钉 / 企业微信自建应用 / iMessage 不支持群管理员查询（按名单用户处理）。
- **宿主前置条件** — 桥接层解析运行中 Paseo 安装自带的 `@getpaseo/client`（来自 daemon 入口或 PATH 上的 `paseo`）。不暴露 client 包的 Paseo 宿主无法桥接。需要 Paseo 0.16.0+。
- **无云端中转** — 插件运行在你自己的 Paseo daemon 内，只与你配置的渠道平台 API 通信；凭据保存在 `$PASEO_HOME/plugin-data/paseo-im/secrets/`（0600）。

按错误文案查排障：[docs/troubleshooting.md](./docs/troubleshooting.md) · [English](./docs/en/troubleshooting.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [OVERVIEW.zh-CN.md](./OVERVIEW.zh-CN.md) / [OVERVIEW.md](./OVERVIEW.md) | 插件市场展示页（中文 / English） |
| [CHANGELOG.md](./CHANGELOG.md) | 版本历史：每个 tag 的重点、修复与验证记录 |
| [docs/README.md](./docs/README.md) | 文档导航：受众、活文档/历史、单一事实源约定 |
| [docs/en/README.md](./docs/en/README.md) | 英文文档地图与语言分工（深度文档中文母版） |
| [docs/quickstart.md](./docs/quickstart.md) | 中文 Telegram 5 分钟快速上手：建机器人、接入、去向、排障 |
| [docs/en/quickstart.md](./docs/en/quickstart.md) | English Telegram quickstart |
| [docs/troubleshooting.md](./docs/troubleshooting.md) | 通用排障：安装、凭据、路由、群聊、错误文案、提 issue 证据 |
| [docs/en/troubleshooting.md](./docs/en/troubleshooting.md) | English troubleshooting guide |
| [docs/publisher-guide.md](./docs/publisher-guide.md) | 插件发布与安装图文指南（中文） |
| [docs/en/publisher-guide.md](./docs/en/publisher-guide.md) | 插件发布与安装图文指南（English） |
| [docs/status.md](./docs/status.md) | 当前状态手册：通道状态、缺陷修复索引（commit 对照）、无人工验收命令集、待办 |
| [docs/gotchas.md](./docs/gotchas.md) | 踩坑/经验/调试知识库（运行时约束、协议坑、渠道专项、取证法、版本/安装验收） |
| [docs/acceptance-log.md](./docs/acceptance-log.md) | 实机验收与修复流水记录（按时间追加） |
| [docs/channel-test-matrix.md](./docs/channel-test-matrix.md) | 12 渠道 × 11 类无凭证可测项穷举矩阵 |
| [docs/design.md](./docs/design.md) | 架构设计 |
| [docs/webui-acceptance.md](./docs/webui-acceptance.md) | WebUI / 安装 / 版本兼容自测验收清单 |
| [docs/archive/plan.md](./docs/archive/plan.md) | 历史实施规划（已归档） |

## 参与共建

人类与 agent 贡献者同样欢迎：

- [CONTRIBUTING.md](./CONTRIBUTING.md)：环境搭建、门禁、commit 规范、PR 检查清单、维护约定
- [AGENTS.md](./AGENTS.md)：agent 协作者操作约定（门禁铁律 / 边界 / 知识回路 / 协作边界 / 披露）
- [SECURITY.md](./SECURITY.md)：漏洞私下报告渠道
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)：行为准则
- [good first issue](https://github.com/ClarePhang/paseo-im/labels/good%20first%20issue)：小而上手快的任务（补测试缺口、写渠道 setup 页、报实机验收记录）
- [Discussions](https://github.com/ClarePhang/paseo-im/discussions)：Show your setup、渠道请求、排障问答
- agent 参与的 PR 需按模板披露参与程度与模型（Harness Model 格式）

## 开发

```sh
npm install
npm run typecheck   # server + client 两套 tsconfig
npm test            # node --test（Node 22.18+ 原生跑 TS）+ 脱敏/文档链接守卫
npm run check:package
npm run check:runtime
npm run check:release # package.json / shrinkwrap / CHANGELOG 版本对齐（支持 --tag）
npm run check:docs  # 文档一致性守卫（版本/引用/导航）
npm run check:all   # 以上门禁一次跑完（提交/PR 必跑）
node scripts/smoke-paseo-compat.mjs   # 隔离 Paseo home：安装 + im.list/im.choices + reload/disable/enable
paseo plugin install /absolute/path/to/paseo-im   # 或本地开发 reload
```

目录结构：`server/channels/<channel>/` 每渠道适配器（transport + normalize + send + 配对）；`server/` 桥接引擎（policy/routing/queue/progress/questions/deferred/bridge/manager）；`shared/` 契约（模型/配置/RPC，client+server 共用）；`client/` 设置界面（RN 原语）；`tests/` node:test 单测（全部注入假传输，无真实网络）。

## 许可

MIT，详见 [LICENSE](./LICENSE)。第三方项目归属与依赖协议核对见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。渠道协议事实移植自 xmanrui/dsh-im（MIT），文件头已注明出处。微信/iMessage 通道使用未公开或非官方协议，存在稳定性与账号风险，使用即代表知晓并自行承担。

参考实现：[dsh-im](https://github.com/xmanrui/dsh-im)（渠道协议事实来源，MIT）与 [paseo-telegram](https://github.com/Daaaaave/paseo-telegram)（插件组织形式模板，MIT）。
