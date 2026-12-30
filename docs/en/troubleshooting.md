# Troubleshooting

Start here when the plugin does not appear, a connection stays unhealthy, or messages get no reply. Error strings match the UI labels and can be searched directly.

## First three checks

```sh
paseo --version                    # requires 0.16.0 or newer
paseo plugin ls --json             # find paseo-im: enabled / status / error
paseo plugin logs paseo-im         # recent logs ([paseo] Plugin ready, channel errors)
```

- The plugin is loaded only when `status` is `"running"` and `enabled` is `true`; otherwise read the `error` field and the logs.
- Maintainers/contributors can run the isolated smoke test (never touches your daemon): `node scripts/smoke-paseo-compat.mjs`.
- Supported Paseo versions: see the compatibility table in the [README](../../README.md).

## Install and loading

| Symptom | Fix |
| --- | --- |
| No **IM** entry in the sidebar after install | Confirm Paseo ≥ 0.16.0; `paseo plugin ls --json` should list `paseo-im` as `running`/`enabled`; run `paseo plugin reload paseo-im`; if it still fails, check `paseo plugin logs paseo-im`. |
| Directory install fails with `Could not resolve type dependency` / `Could not resolve "@getpaseo/client"` | A directory source is built in place and does not run the manifest `build`: run `npm ci --omit=dev --ignore-scripts` inside the checkout first, then `paseo plugin add <directory>`; or install from the registry with `paseo plugin add clarephang/im`. |
| Paseo upgrade rejects the plugin as incompatible | The manifest only requires `>=0.16.0`; the plugin loads the host's own `@getpaseo/client` at runtime. Update the plugin to the latest release and check the [compatibility table](../../README.md). If it still fails, open an issue with your Paseo version. |
| Paseo 0.19+ logs `Cannot find module '@larksuiteoapi/node-sdk'` | Loading-anchor bug fixed before v0.1.6; update the plugin to v0.1.6+. |
| Paseo 0.22+ logs loop `code:4401` / `Password required`, destinations never load | Daemon endpoint bug fixed in v0.1.8; update the plugin to v0.1.8+ (owner-socket connection). |
| `无法连接本地 Paseo daemon：…` (could not connect to local Paseo daemon) / `插件正在停止…` | The plugin cannot reach the host: confirm the daemon is running, Paseo is ≥ 0.16.0, and the installation exposes `@getpaseo/client` (daemon entry or `paseo` on PATH); restart the daemon or run `paseo plugin reload paseo-im`. |

## Connections and credentials

When a connection row shows **Needs attention**, open the connection and read `lastError`; **Test connection** re-checks the credential.

| Symptom | Fix |
| --- | --- |
| `Missing required field: …` | Fill in every field marked `*`. |
| `An enabled connection with the same channel and name already exists: …` | Rename this connection or disable the other connection on the same channel. |
| `At most N connections are supported.` | Delete connections you no longer use. |
| `Settings were changed in another client. Refresh and try again.` | Reload the latest settings before saving so another client's edit is not overwritten. |
| `This channel has no enabled connection. Enter credentials and connect first.` | Enter credentials and connect before QR pairing, or enable the connection. |
| `This channel has multiple connections; pass connectionId before pairing.` | Start pairing from the specific connection's detail page. |
| `Connection is not running; cannot approve.` / `Connection is not running. Enable it before pairing.` | Enable the connection (turn on **Receive messages** and make sure the credential is valid). |

Credential notes per channel:

- **Telegram** — the token looks like `digits:letters-digits` from @BotFather. Revoking (`/revoke`) or resetting (`/token`) invalidates the old token immediately (401); copy the full new token. Occasional `fetch failed` is transient and retried automatically.
- **Slack** — needs a Bot Token (`xoxb-`) and an App Token (`xapp-`); enable **Socket Mode** and the `connections:write` scope.
- **Discord** — Bot Token from the Developer Portal; enable **Message Content Intent**.
- **Feishu (Lark)** — App ID + App Secret; the app needs `im:message` read and `im:resource` upload permissions; pick domain `feishu` or `lark`; card replies fall back to plain text when permissions are missing.
- **DingTalk** — Client ID + Client Secret; the bot capability must be enabled; an expired `sessionWebhook` falls back to the bot API.
- **QQ** — AppID + AppSecret; subject to the platform's passive reply window.
- **WeCom (bot)** — Bot ID + Secret, or QR pairing; official streaming `replyStream`.
- **WeCom (self-built app)** — corpId / agentId / secret / token / AESKey, plus a **publicly reachable callback base URL** (the WeCom servers must be able to reach your daemon).
- **WhatsApp** — QR pairing (Baileys multi-device); unofficial protocol, ban risk.
- **WeChat** — QR login + pairing code (iLink bot API); private chats only; undocumented protocol, stability and account risk.
- **iMessage** — macOS daemon only, with Full Disk Access + Messages automation; Linux reports unsupported.
- **Matrix** — homeserver + accessToken or password; E2EE is not supported yet.

## Messages and routing

| Symptom / error string | Fix |
| --- | --- |
| `No message destination configured. Choose a chat or workspace for this conversation in Paseo → IM.` | Open the connection page → **Message destination** → pick **Workspace (new chat per conversation)** or **Existing Paseo chat** → **Save settings**. A destination type of **Not set (do not respond)** ignores messages. |
| `The selected Paseo chat is currently unavailable (it may be archived).` | Pick another chat, or switch to the workspace destination. |
| `Could not restore the linked Paseo chat. Check its provider and workspace in Paseo: …` | Confirm the chat's provider/workspace is available in Paseo, or pick another chat/workspace. |
| `This Paseo chat is already linked to another IM conversation. …` | Enable **Share chat history across conversations** in routing settings, or pick a different chat. |
| `The selected workspace is unavailable (it may be archived).` / `Could not create a new IM conversation chat in this workspace…` | The workspace is archived or unavailable; pick another workspace. |
| `当前账号未被授权使用此机器人` (account not authorized; shows `directMessages=…, groupUsers=…`) | Add the sender ID to **Access policy → User list** on the connection page (channel-specific sender ID shape), or relax the direct/group policy to everyone. |
| Group messages get no reply | Defaults are **Group trigger: When mentioned or replied to**, **Who may request in groups: Listed users only**, and **Group admission: Approve first**. Mention/reply to the bot, add the sender ID to **User list**, then approve the group under **Pending groups** on the connection page. QQ / DingTalk / WeCom self-built app / iMessage do not support group-admin lookup and fall back to listed users. |
| `Task failed: …` / `Task failed. See details in Paseo.` | Open the corresponding chat in Paseo to see the failure (provider, model, permissions). |
| `The task did not complete. See details in Paseo.` | The task was interrupted or produced no result; check the chat in Paseo. |
| `The task completed without a text reply.` | The agent only ran tools/actions with no text output; this is a normal outcome. |
| `The task is waiting for permission approval in Paseo.` | The agent requested permission; approve or deny it in Paseo. |
| `Could not confirm the reply was delivered. Check that chat in Paseo.` | The result exists but delivery was unconfirmed; check the chat in Paseo. |
| The wait timed out but the task kept running and the reply arrives later | Expected: on timeout the task continues and the result is re-delivered to the original conversation (explicit failures retry at most three times; ambiguous outcomes are never retried). |

## Known limitations

Full list in the [README](../../README.md). Key points:

- Only QQ, Telegram, and WeChat are live-verified on the maintainer's host; Feishu and Discord are community live-verified; the other 7 channels have adapters and credential-free tests, with live verification pending credentials ([docs/status.md](../status.md) §1).
- WeChat and WhatsApp use unofficial protocols and can break or carry account risk; Matrix has no E2EE; iMessage is macOS-only; the WeCom self-built app needs a public callback base URL.
- Attachment retention is a reserved setting; automatic cleanup is not implemented. Voice messages are stored as files, not transcribed.

## Before filing an issue

Use the [GitHub issue templates](https://github.com/ClarePhang/paseo-im/issues/new/choose) and include:

1. `paseo --version`, plugin version/tag/commit (the `paseo-im` entry from `paseo plugin ls --json`).
2. Channel, stage (setup / inbound / reply / progress / media / stability), and reproduction steps.
3. The relevant tail of `paseo plugin logs paseo-im` (keep raw stack lines).
4. **Redact** real tokens, AppSecrets, full user IDs, and private chat content; use placeholders (`token-abc`, `user-1@im.wechat`, `<msg-id>`).

For root causes and forensics see [docs/gotchas.md](../gotchas.md) §6.
