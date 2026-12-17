# paseo-im WebUI 自测验收清单

前置：daemon 已重启并启用 WebUI（`features.webUi.enabled=true` 已写入 `~/.paseo/config.json`）。
浏览器打开 `http://127.0.0.1:6767/`。

## A. 插件加载与入口
1. 侧栏出现 **IM** 条目（icon: MessagesSquare）。
2. Settings → Plugins → paseo-im 状态 enabled、无 incompatible 提示（client bundle 编译成功才会如此）。
3. ⌘K/Ctrl+K Command Center 搜 "IM 机器人" 可见并跳转。

## B. IM 屏渲染
4. 打开 IM 屏：渠道列表 12 行（飞书/微信/钉钉/企微/企微应用/QQ/Slack/Telegram/Discord/WhatsApp/iMessage/Matrix），各显示 "未接入" 或 "n/m 在线"。
5. 底部 "通用设置" 分区渲染数字字段与忙时行为下拉（读宿主 defineSettings）。
6. 切换深色主题：文字仍用 foreground/foregroundMuted（无黑字黑底）。
7. 窄窗口（compact）：布局回退单列，无横向溢出。

## C. 连接流程（用 Telegram 做冒烟，凭据无效也能走通错误路径）
8. 点开 Telegram → 填连接名称 + 任意非法 token → "连接" → 出现中文可执行错误（如 getMe 校验失败提示），不白屏。
9. 连接卡片状态点为 "需要关注"（红），lastError 文案可见。
10. iMessage：点开渠道 → 尝试连接 → Linux 上报 "仅 macOS 支持" 类错误（平台门禁生效）。
11. WhatsApp/微信/企微机器人：详情页出现 "扫码配对" 分区（按钮可点，无凭据渠道字段为空）。

## D. 持久化与往返
12. 用 `paseo plugin logs paseo-im` 确认无未捕获异常；RPC 错误只出现在业务错误行。
13. `curl`/CLI 环回：`im.list` 返回 12 渠道（见下命令）。

```sh run
# 重启 daemon 以启用 WebUI（会终止当前 agent 会话）
paseo daemon restart --home "$PASEO_HOME"
```

## E. RPC 环回（不依赖浏览器）
```sh run
# 环回验证 im.list / im.choices（插件运行即通）
cd "$(git rev-parse --show-toplevel)" && timeout 60 node --input-type=module -e "
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import os from 'node:os';
const bin = execSync('command -v paseo').toString().trim();
const require_ = createRequire(bin);
const { DaemonClient } = await import(pathToFileURL(require_.resolve('@getpaseo/client/internal/daemon-client')).href);
const { createPaseoApi } = await import(pathToFileURL(require_.resolve('@getpaseo/client')).href);
const home = process.env.PASEO_HOME ?? (os.homedir() + '/.paseo');
const lock = JSON.parse(readFileSync(home + '/paseo.pid', 'utf8'));
const url = 'ws://127.0.0.1:' + lock.listen.split(':').pop() + '/ws';
const appVersion = execSync('paseo --version').toString().trim();
const client = new DaemonClient({ url, clientId: 'paseo-im-verify', clientType: 'cli', appVersion, connectTimeoutMs: 8000,
  localCredential: () => readFileSync(home + '/local-credential', 'utf8').trim(),
  logger: { debug(){}, info(){}, warn(){}, error(){} } });
await client.connect();
const api = createPaseoApi(client);
const list = await client.invokePluginRpc('paseo-im', 'im.list', {});
console.log('im.list channels:', list.channels.length);
const choices = await client.invokePluginRpc('paseo-im', 'im.choices', {});
console.log('im.choices agents:', choices.agents.length, 'providers:', choices.providers.length);
await api.dispose(); await client.close();
"
```

说明：`appVersion` 取 `paseo --version` 的真实值，client 也从 `paseo` 安装解析——不要用仓库里 devDependency 的固定副本，否则又会回到「宿主升级即握手不匹配」。插件自身的 `server/daemon.ts` 用的是同一套解析方式。

---

## 验收执行记录（2026-11-07，Playwright headless + Chromium 158，第二 daemon 实例 :6768）

驱动：`docs/webui-acceptance/accept.mjs`（复跑方式：`cd /tmp/webui-accept && node accept.mjs`，playwright 1.65）。

| # | 检查项 | 结果 |
| --- | --- | --- |
| 1 | WebUI 首屏加载（daemon 托管 Expo 应用） | PASS |
| 2 | 侧栏 IM 入口（client 侧栏贡献渲染） | PASS |
| 3 | 渠道列表 12 渠道全部渲染（未接入 状态） | PASS |
| 4 | 通用设置分区 + 忙时行为（defineSettings 读宿主） | PASS |
| 5 | Telegram 非法凭据 → schema 拒绝文案「Bot Token 格式不正确…请从 @BotFather 重新复制完整 Token」 | PASS |
| 6 | 逐级返回渠道列表 | PASS |
| 7 | iMessage 渠道入口 + macOS 平台提示 | PASS |
| 8 | compact 视口（420px）渲染 | PASS |
| 9 | 无未捕获控制台错误 | PASS |

截图：`docs/webui-acceptance/shots/`（boot / im-screen / telegram-error / compact）。

### 验收期真实修复
1. **telegram 网络层错误文案中文化**（`server/channels/telegram/index.ts`）：`fetch failed` 等 DNS/网络错误现为「无法连接 Telegram API（网络错误）。请检查本机网络对 api.telegram.org 的可达性，连接将自动重试。」
2. **lark/baileys 运行时装载**（`server/channels/runtime-loader.ts`）：daemon 以裸函数作用域执行 CJS 包，`__dirname`/`import.meta` 皆不可用——两个 SDK 改为 `import(pathToFileURL(require.resolve(...)))` 运行时装载（锚定 `process.argv[1]` 所在插件目录）。

### 环境说明
- 第二 daemon：`PASEO_HOME=~/.paseo-webui`，端口 **http://127.0.0.1:6768**（WebUI 已开、插件已装、可直接浏览器打开复核）；停止：`PASEO_HOME="$HOME/.paseo-webui" paseo daemon stop`。
- 生产 daemon（:6767）未重启；其 WebUI 需 `paseo daemon restart --home "$PASEO_HOME"` 后在同地址生效。
- app.paseo.sh 托管路径：daemon relay 已启用（`relay.paseo.sh:443`），登录托管应用并配对目标 daemon 实例（serverId/主机名见 `paseo daemon status`）后验收面相同。

---

## QQ 实机验收记录（2026-11-07，生产 daemon :6767，真实凭据）

| 项 | 结果 |
| --- | --- |
| 网关连接（WS 会话恢复） | ✅ 日志「QQ 网关连接就绪」「会话已恢复」 |
| `im.test` / running / ready | ✅ RPC 实测 `{ok:true}` |
| 实机入站：规范化 + msgId 去重 + 落盘 | ✅ state.json job「hi」 |
| 准入（dm=everyone） | ✅ |
| 未绑定去向 → 中文提示回发 QQ | ✅ 用户端可见 |
| 绑定 workspace → 自动建 agent → 回复发回 QQ | ✅ **用户确认对话正常** |

### 实机调试修复（验收期）
1. 归档绑定轮换幂等键：死 agent 复用导致派发必败
2. 入站不预填 agentId：预填会绕过 prepare 轮换
3. `updateJob` 异步落盘：dispatch/failure 标记此前不写盘
4. 会话错误回复带真实 detail + 失败日志打原始堆栈
5. 幂等返回归档实例时随机键重建一次 + Router 全程日志
6. 多段模型 ID 按首斜杠切分：选完模型显示"未选择"

WebUI 侧两处界面级修复见上节（OptionPicker 滚动、choices 过滤）。可复用经验已整理至 `docs/gotchas.md`（daemon 打包约束 / 斜杠约定与选择器 / agent 绑定生命周期 / 调试工作法）。

---

## Telegram 实机验收记录（2026-11-07，生产 daemon :6767，真实凭据）

| 项 | 结果 |
| --- | --- |
| long-poll 连接建立 | ✅ 插件进程与 `149.154.166.110:443`（api.telegram.org IPv4）ESTABLISHED，getUpdates 轮询静默（无错误即健康） |
| 实机入站：bot 私信 | ✅ 用户 DM「hi」→ normalize → 桥接至绑定 agent 会话（sharedHistory）|
| 双通道汇合同一会话 | ✅ QQ 与 Telegram 消息进同一 agent，各自原生回复 |

### 实机调试修复：出站网络 IPv6 黑洞（核心价值记录）

**症状**：连接创建成功但持续「无法连接 Telegram API（网络错误）」自动重试；同机 `curl https://api.telegram.org` 正常——极易误判为凭据或代码问题。

**根因**（完整证据链）：
1. `api.telegram.org` 双栈（A + AAAA）；WSL2 宿主 **IPv6 路由黑洞**：`curl -6` 超时、`curl -4` 0.9s 通。
2. node v24 域名拨号命中 AAAA 后，happy-eyeballs 竞速 ~400ms 即以 ETIMEDOUT **整体失败、不回退 v4**——`fetch(域名)` 必挂。
3. 鉴别实验序列：`curl -4`/`curl -6` 分家族 → `node net.connect(裸 IP)` 通 → `fetch(IP)` TLS 走完（证书名不符为预期）→ 定位「域名→选址」层，非网络非凭据。

**修复**（`index.server.ts` 引导期两行，进程级覆盖全部渠道）：

```ts
dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamily(false);
```

仅有 AAAA 的域名仍走 IPv6，无副作用；slack/matrix 等双栈渠道同机部署一并免疫。完整排查顺序沉淀于 `docs/gotchas.md` §5.5。

### 配对渠道自动进入修复（同日）

微信/WhatsApp/企微创建连接后自动拉起扫码配对（二维码直出）；接入表单「扫码配对」行提示改为准确描述。微信 iLink 配对会话已实测：`start()`→`poll()` 返回 `pending` + 二维码 dataURL（30s 长轮询为协议设计）。

## F. 全新安装（issue #1 回归项 + 版本兼容）

前置：干净副本（无 `node_modules`），Paseo **0.16.0 或更新**（manifest `requirements.paseo: ">=0.16.0"`）。

14. 干净副本执行 `npm ci --omit=dev --ignore-scripts` 后，生产树**不含** `@getpaseo/client`：
    `node -e "try{require.resolve('@getpaseo/client/package.json');process.exit(1)}catch{console.log('ok: no client')}"`。
15. 目录源安装前，先在副本内执行 `npm ci --omit=dev --ignore-scripts`（目录源原地构建，不会自动跑 manifest 的 `build`；Git/registry 安装会自动执行）。
16. `paseo plugin add <干净副本路径>`（或 registry `clarephang/im`）构建通过，日志无 `Could not resolve type dependency`。
17. `paseo plugin ls` 为 `running / enabled`，`plugin logs` 见 `[paseo] Plugin ready`；`im.list` 返回 12 渠道，`im.choices` 正常返回（该调用会走插件自建的宿主 client 连接）。
18. `paseo-plugin.json` 的 `icon` 指向 512×512 PNG；`npm run check:package` 通过（含 icon 尺寸守卫）。

本机记录（2026-11-21，Paseo 0.16.2）——**依赖形状部分已被 2026-12-05 方案取代**：

- 构建级（隔离副本，无 daemon）：修复前 `npm ci --omit=dev` 后 `node_modules/@getpaseo` 不存在，构建器逐字报 `Could not resolve type dependency "@getpaseo/client" imported by .../server/manager.ts`；当时的修复把 client 移入生产依赖，构建通过。
- 实机安装（独立 `PASEO_HOME` + 独立端口 + `pluginsEnabled=true`）：`paseo plugin add <repo>` 成功，`running / enabled`，`[paseo] Plugin ready`；`im.list` 12 渠道、`im.choices` 正常。
- 未覆盖：真实 IM 渠道收发（无渠道凭据）。

本机记录（2026-12-05，Paseo 0.19.1）——当前方案：

- 版本兼容：`server/daemon.ts` 运行时解析宿主 `@getpaseo/client`，`appVersion` 取真实版本；`requirements.paseo` 放宽为 `>=0.16.0`；`@getpaseo/client` 回到 `devDependencies`。
- 隔离 daemon：干净副本 `npm ci --omit=dev`（无 `@getpaseo/*`）→ `paseo plugin add <dir>` → `running / Plugin ready` → `im.list` 12 渠道 → `im.choices` 返回 agents/workspaces/providers（证明宿主 client 握手成功）。
- 主 daemon：同一目录源 `remove + add` 后 `running / enabled`，`plugin ls` 输出 `icon: assets/icon.png`，RPC 同上。
- 未覆盖：真实 IM 渠道收发（无渠道凭据）；registry 源待重审后复验。

本机记录（2026-12-16，Paseo 0.21.3）——飞书进度卡片修复：

- 现象：飞书回复日志报 `230001 invalid msg_type: card`，卡片实体创建成功后发送失败，最终回复降级为纯文本。
- 根因：`streamStart()` 发送 cardkit 卡片实体时 `msg_type` 误用 `"card"`，飞书要求为 `"interactive"`。
- 修复后实机验证（飞书私聊）：进度卡片创建并显示 `⏳ 正在处理…`；长任务运行中每 8 秒原地刷新计时（观察到 `⏳ 24s`）；完成后同一张卡片原地更新为最终回复并按 Markdown 渲染。
- 未覆盖：群聊、媒体收发、超长回复分条与卡片权限缺失降级（均走单测覆盖）。

本机记录（2026-12-16，Paseo 0.21.3）——关联 closed 聊天恢复修复：

- 现象：绑定已有 Paseo 聊天后，IM 投递报 `所选的 Paseo 聊天当前不可用（可能已归档）。`；该 agent `archivedAt` 为空，仅处于 `closed`（空闲超过 1 小时被 idle runtime cleanup 回收）。
- 根因：`refreshLinkedAgent()` 用 `timeline.refetch()` 恢复 closed 会话；Paseo 0.19+ 读历史不再加载 runtime，改为调用 `agent.reload()`。
- 验证：直连 daemon API 对 closed agent 调用 `reload()` 后状态变为 `idle`；插件重载后日志出现 `event-dispatch is ready`。回归测试覆盖 closed→reload、idle/archived 不 reload、失败带原因。
- 未覆盖：真实 IM 渠道再次投递验收。

本机记录（2026-12-07，Paseo 0.19.3）——运行时依赖装载修复：

- 现象：飞书连接启动报 `Cannot find module '@larksuiteoapi/node-sdk'`，Require stack 指向 `app.asar/.../plugins/package.json`；依赖实际已装在插件 checkout 的 `node_modules`。
- 根因：0.19 用共享 `plugin-process.js` 加载插件，`process.argv[1]` 不再位于插件目录。
- 修复后：`paseo plugin reload paseo-im` → 日志出现 SDK `event-dispatch is ready`；`im.list` 返回 `running: true / ready: true / lastError: null`；`im.test` 返回 `{ok:true}`（凭据有效）。
- 未覆盖：真实消息收发（本次只验证连接与凭据）。

## G. Discord 线程收信修复（2026-12-16，实机对照实验）

现象：生产 daemon 上 Discord bot 对频道首条 mention 有响应，线程内消息（mention 与否）一律无响应；DM 正常。

实机取证（<daemon-host> 生产 daemon，逐层排除）：

- Discord API 直查：用户消息是正规 user mention（排除 role mention / 消息形状问题）；bot 的 guild/thread member 与权限正常。
- adapter 的 gateway 帧日志：READY/GUILD_CREATE/CHANNEL_CREATE/heartbeat 全部到达，**MESSAGE_CREATE 一帧未到**——事件在到达插件前就已缺失（非内部处理丢失）。
- 对照实验：同 token 同 intents 的裸 websocket，连接 URL 带 `?v=10&encoding=json` 时同一线程的 MESSAGE_CREATE **正常到达**；插件的裸连（无版本参数）收不到。由此定位 `/gateway/bot` 返回的无版本 URL 被 Discord 按旧版（线程概念之前）对待。
- 修复后验证：插件 reload 后于 09:49:58 在线程内首次收到 MESSAGE_CREATE（bot 自发 probe，正常通过 bot 过滤链路）；随后真实用户线程消息恢复收发。

回归：`tests/channels/discord.test.ts` 44/44，含三变体（无版本/尾斜杠/既有 query）归一化用例。细节 `docs/gotchas.md` §10。

