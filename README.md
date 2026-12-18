# paseo-im

<img src="assets/icon.png" width="96" height="96" alt="paseo-im logo">

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
![Channels](https://img.shields.io/badge/IM%20channels-12-blue)
![Platform](https://img.shields.io/badge/platform-Paseo-green)

Connect 12 IM channels to Paseo agents: Feishu (Lark), WeChat, DingTalk, WeCom (bot), WeCom (self-built app), QQ, Slack, Telegram, Discord, WhatsApp, iMessage, Matrix. Inbound IM message → bridged to the bound Paseo agent → reply delivered back in the channel's native shape (message edit / streaming card / typing / chunked text).

[中文 / Chinese](./README.zh-CN.md)

Reference implementations: [dsh-im](https://github.com/xmanrui/dsh-im) (channel protocol facts, MIT) and [paseo-telegram](https://github.com/Daaaaave/paseo-telegram) (plugin layout template, MIT).

## Screenshots

![IM sidebar screen: 12 channels and plugin settings](docs/webui-acceptance/shots/02-im-screen-en.png)

| Bot settings | Language |
| --- | --- |
| ![Bot settings](docs/webui-acceptance/shots/02b-settings-en.png) | ![Language preference](docs/webui-acceptance/shots/02c-language-en.png) |

One plugin, twelve channels: branded channel icons, credential or QR pairing, native progress replies, and a bilingual settings surface (**Bot settings** / **Language**) with per-device language preference. Illustrated setup and `app.paseo.sh` plugin authorization: [Paseo plugin registration & installation](./docs/en/plugin-register.md) · [中文图文指南](./docs/plugin-register.md).

## Live channel status

| Channel | Status | Notes |
| --- | --- | --- |
| QQ / Telegram / WeChat | ✅ Live on this host | Official WS / long polling / iLink QR pairing |
| Feishu / Discord | ✅ Community live-verified | Progress card and thread-message fixes verified live |
| Other 7 channels | Adapters + unit tests | Live verification pending credentials |

[docs/status.md](./docs/status.md) is the single source of truth for channel status, the defect fix index, and no-human acceptance commands; dated live records are in [docs/acceptance-log.md](./docs/acceptance-log.md).

## Install

Requires Paseo **0.16.0 or newer** (manifest `requirements.paseo: ">=0.16.0"`; the plugin loads the host's own `@getpaseo/client` at runtime instead of bundling a fixed copy, so a host upgrade is not rejected by a narrow version range).

Install from npm / GitHub / the registry (published as TypeScript source; `npm ci --omit=dev --ignore-scripts` runs and builds at install):

```sh
paseo plugin add clarephang/im
```

For a local directory: run `npm ci --omit=dev --ignore-scripts` inside it first (a directory source is built in place and does not run the manifest `build`), then:

```sh
paseo plugin add /absolute/path/to/paseo-im
```

An **IM** entry appears in the sidebar after install (the sidebar row and Command Center use the same inline SVG logo), and the plugin list/settings show `assets/icon.png`. For the full walkthrough — local install, `app.paseo.sh` plugin authorization, settings tabs, and the registry pre-publish checklist — see [Paseo plugin registration & installation](./docs/en/plugin-register.md).

## Channels

| Channel | Credentials | Progress display | Notes |
| --- | --- | --- | --- |
| Telegram | Bot Token from @BotFather | edit-in-place + typing | DM direct reply; group @/reply trigger; native topic threads |
| Slack | Bot Token (xoxb) + App Token (xapp), Socket Mode required | native streaming | needs `connections:write` scopes |
| Discord | Developer Portal Bot Token | edit-in-place + typing | enable Message Content Intent; first @ in a guild auto-creates a thread |
| Feishu (Lark) | App ID + App Secret (feishu/lark domain) | cardkit streaming card (falls back to plain send) | needs `im:message` read + `im:resource` upload |
| DingTalk | Client ID + Client Secret | AI Card streaming | bot capability must be enabled; expired sessionWebhook falls back to bot API |
| QQ | AppID + AppSecret | typing | markdown rejection falls back to plain text; passive reply window limits |
| WeCom (bot) | Bot ID + Secret, or QR pairing | official streaming replyStream | — |
| WeCom (self-built app) | corpId / agentId / secret / token / AESKey | encrypted reply + proactive send | **needs a publicly reachable callback base URL** |
| WhatsApp | QR pairing (Baileys multi-device) | edit + composing + read receipt | unofficial protocol, ban risk; self-chat default can be relaxed in policy |
| WeChat | QR login + pairing code (iLink bot API) | typing (sendtyping) | private chat only; unofficial protocol, stability risk |
| iMessage | none (macOS permissions) | direct final reply | macOS daemon only: Full Disk Access + Messages automation; unsupported on Linux |
| Matrix | homeserver + accessToken, or password | m.replace edit + typing | E2EE not yet supported |

## Routing (message destination)

Each connection picks a default destination, overridable per conversation:

- **Existing Paseo chat**: messages enter the same agent and history (multi-session sharing optional).
- **Workspace**: each IM conversation spawns its own agent in the workspace (provider/model/mode/thinking/system prompt configurable).

Saving a new destination automatically migrates per-conversation bindings that followed the previous agent — see gotchas §5.8.

## Access & security

- Direct messages: everyone, or an allowlist (channel-specific sender id shape).
- Group trigger: @/reply or all messages; admission: allowlist / group admin / everyone.
- Group joining: auto, or approve-first (approve/remove from the settings page).
- Secrets (token/secret) stored at `$PASEO_HOME/plugin-data/paseo-im/secrets/<id>.json` (0600); connection config contains no secrets; writes use optimistic locking.
- Dispatch replay protection: deterministic id per inbound message, verified against the agent timeline after recovery — never sent twice.
- Timeout re-delivery: on wait timeout the task keeps running and the result is re-delivered to the original conversation (explicit failures retry at most three times; ambiguous outcomes are never retried).
- Agent clarification questions are forwarded to the IM chat; reply with an option number to answer on the user's behalf.

## Bot settings

Image input limits (original size cap / per-image model cap / total cap / count), attachment retention, busy behavior (queue or steer), delayed re-delivery wait window.

Edit them in **Settings → Plugins → IM** (tabs **Bot settings** / **Language**), or open the same settings with the **Plugin settings** button on the IM sidebar screen. The sidebar screen is focused on channels and connections; Language is a per-device preference (Auto / English / 简体中文) that applies immediately to plugin-rendered content; host-rendered title labels still follow the Paseo app language.

## Docs

| Doc | Content |
| --- | --- |
| [docs/README.md](./docs/README.md) | Documentation map: audience, living vs historical, single-source rules |
| [docs/en/README.md](./docs/en/README.md) | English documentation map and language policy (deep docs are Chinese-canonical) |
| [docs/en/plugin-register.md](./docs/en/plugin-register.md) | Illustrated plugin registration, installation, authorization, and verification guide |
| [docs/plugin-register.md](./docs/plugin-register.md) | 插件注册与安装图文指南（中文） |
| [docs/status.md](./docs/status.md) | Current status handbook: channel states, defect fix index (commit map), no-human acceptance commands, backlog |
| [docs/gotchas.md](./docs/gotchas.md) | Pitfalls/experience/debugging knowledge base (runtime constraints, protocol traps, channel-specific items, forensics, version/install acceptance) |
| [docs/acceptance-log.md](./docs/acceptance-log.md) | Dated live acceptance and fix records (appended over time) |
| [docs/channel-test-matrix.md](./docs/channel-test-matrix.md) | 12 channels × 11 categories credential-free test matrix |
| [docs/design.md](./docs/design.md) | Architecture design |
| [docs/webui-acceptance.md](./docs/webui-acceptance.md) | WebUI / install / version-compatibility acceptance checklist |
| [docs/archive/plan.md](./docs/archive/plan.md) | Historical implementation plan (archived) |

## Contributing

Human and agent contributors are equally welcome:

- [CONTRIBUTING.md](./CONTRIBUTING.md): setup, gates, commit conventions, PR checklist, maintainer conventions
- [AGENTS.md](./AGENTS.md): agent collaborator operating rules (gate iron rules / boundaries / knowledge loop / collaboration boundaries / disclosure)
- [SECURITY.md](./SECURITY.md): private vulnerability reporting
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md): code of conduct
- PRs with agent involvement must disclose participation level and model per the PR template (Harness Model format)

## Development

```sh
npm install
npm run typecheck   # dual tsconfig (server + client)
npm test            # node --test (runs TS natively, Node 22.18+) + redaction/docs-link guards
npm run check:package
npm run check:runtime
npm run check:docs  # documentation consistency guard (version/cross-refs/nav)
npm run check:all   # run all gates above (required before PR)
paseo plugin install /absolute/path/to/paseo-im   # or reload during local development
```

Layout: `server/channels/<channel>/` per-channel adapter (transport + normalize + send + pairing); `server/` bridging engine (policy/routing/queue/progress/questions/deferred/bridge/manager); `shared/` contracts (model/config/RPC, shared by client+server); `client/` settings UI (RN primitives); `tests/` node:test unit tests (all fake transports, no real network).

## License

MIT — see [LICENSE](./LICENSE). Third-party attribution and dependency license audit: [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md). Channel protocol facts ported from xmanrui/dsh-im (MIT), with provenance noted in file headers. The WeChat and iMessage channels use unpublished or unofficial protocols; stability and account risk apply, and use implies acknowledgement and acceptance.
