# Changelog

Notable changes per release tag. Each entry mirrors the GitHub Release for that tag; the top version entry must match `package.json` and `npm-shrinkwrap.json` (`npm run check:release` enforces it). Dates are the tag dates (UTC).

## [Unreleased]

## [0.1.8] - 2026-12-27

### Highlights

- **Paseo 0.22 local daemon connectivity**: picks the endpoint with the same priority as the host CLI — `paseo.pid` `ownerEndpoint` owner socket (no credentials), `worker-owner-endpoint.json` with worker pid/boot liveness checks for in-place upgrades, and legacy TCP + `local-credential` fallback for Paseo 0.21 and earlier. Fixes Feishu delivery failures and the settings destination timeout on Paseo 0.22.
- **WeCom scheduled run result push**: opt-in `$PASEO_HOME/paseo-im-schedule-groups.json` routes completed Paseo schedule runs to a bound WeCom group through the existing smart-bot connection. Includes per-route cursors, success/failure notices, a single `<wecom-summary>…</wecom-summary>` publish block, bots+ contract `sensitiveCheck` interception, and offline deferral without advancing the cursor.
- **Tests and documentation**: daemon target/credential and schedule push coverage; `docs/gotchas.md` §10–§11, `docs/status.md`, `docs/channel-test-matrix.md`, and `docs/acceptance-log.md` updated.

### Verification

- `npm run check:all` green; redaction guard clean.
- Paseo 0.22.4 real-daemon validation recorded in `docs/acceptance-log.md` (owner socket handshake, `im.choices` recovery).
- WeCom scheduled push covered by simulated regression; live scheduled delivery to a real group is still pending acceptance.

## [0.1.7] - 2026-12-19

### Highlights

- **Settings tabs**: plugin settings split into **Bot settings** and **Language** (Auto / English / 简体中文, per device); the IM screen gains a **Plugin settings** entry.
- **Settings reliability**: save responses are no longer rolled back by stale config props, save-in-progress edits are locked, drafts are host-scoped and cleaned after save/unmount, and save feedback survives revision sync.
- **i18n and errors**: core server errors are translated in the client UI, including missing-field labels and pairing statuses.
- **Branded channel icons**: channel rows use inline SVG brand icons; Slack icon restored.
- **Marketplace and docs**: bilingual `OVERVIEW.md` / `OVERVIEW.zh-CN.md`, `paseo-plugin.json` media and zh-CN translations, screenshots, README refresh, bilingual `docs/publisher-guide.md`.
- **bots+ deferral**: owner pairing / bots+ association is no longer advertised in public docs (guarded by `check:docs`).

### Verification

- Serial tests, typecheck, package/runtime/docs guards, redaction and link guards passed.
- WebUI acceptance on `app.paseo.sh` / local WebUI passed; screenshots captured and sanitized.

## [0.1.6] - 2026-12-17

### Fixes

- **Discord**: force `v=10&encoding=json` on the gateway URL so thread `MESSAGE_CREATE` events are delivered (#8).
- **Feishu**: cardkit progress messages use `msg_type=interactive` instead of `card` (fixes 230001) (#11, #12).
- **Agents**: resume closed linked chats via `agent.reload()` on Paseo 0.19+ instead of timeline refetch (#9, #10).
- **Runtime loader**: resolve channel SDKs from the plugin directory on the Paseo 0.19+ shared plugin process (#6).
- **DingTalk**: abort during reconnect backoff no longer escapes as an unhandled rejection; stop/delete keeps the plugin process alive (#7).

### Plugin UI

- 512×512 manifest icon (`assets/icon.png`) and inline SVG logo for sidebar / Command Center (`client/logo.ts`).

### Docs and tooling

- Documentation map (Chinese + English), checklist split from dated `docs/acceptance-log.md`, archived plan.
- `scripts/check-docs.mjs` with `npm run check:docs`, `check:all`, and `test:serial`.
- GitHub Actions CI running typecheck, serial tests, package/runtime/docs guards.
- English-first public surface: `README.md` default, `README.zh-CN.md`, English CONTRIBUTING / SECURITY / Code of Conduct with Chinese summaries, bilingual issue/PR templates.

## [0.1.5] - 2026-12-17

### Highlights

- **Version compatibility**: `server/daemon.ts` resolves the running daemon's own `@getpaseo/client` at runtime (`createRequire` + dynamic import) and derives `appVersion` from that copy instead of bundling `@getpaseo/client@0.16.0` with a hardcoded version. `@getpaseo/client` is a devDependency again; types derive from the plugin SDK (`server/paseo-types.ts`).
- **Requirements**: `requirements.paseo` is now `>=0.16.0` with no upper bound, so host upgrades are no longer rejected by a narrow range. Verified on Paseo 0.19.1 (isolated and main daemon: running, `[paseo] Plugin ready`, `im.list` 12 channels, `im.choices` OK).
- **Logo**: 512×512 plugin icon (`assets/icon.png`, source `assets/icon.svg`) declared in `paseo-plugin.json`; `check:package` validates the icon.
- **Guards and tests**: `tests/runtime-deps.test.ts` (no bundled client, no hardcoded appVersion); full suite green.
- **Docs**: design, gotchas (§8 + §9 install acceptance), status, webui-acceptance, plan, and both READMEs updated.

## [0.1.4] - 2026-11-25

Documentation-only release requested during registry review (getpaseo/plugins#2939).

- `OVERVIEW.md` covers the bots+ integration (owner pairing, `批 <ref>` / `拒 <ref>` decisions, provider handling).
- Guards: tests, redaction and docs-link checks.

## [0.1.3] - 2026-11-21

### Fixes

- **Install from Git no longer fails** (#1): `@getpaseo/client` is a production dependency so `npm ci --omit=dev` installs what the host bundler needs to resolve `server/*.ts` imports. `npm-shrinkwrap.json` is the only lockfile and pins the SDK as non-dev.
- **Guard against regression**: `npm run check:package` fails when a `@getpaseo/*` package used by `server/`, `shared/` or `client/` is not in `dependencies`, including side-effect imports, dynamic imports and `require()`.
- **`appVersion` aligned** with the bundled client (`0.16.0`).
- **`check-redaction` works on clean clones**: missing git-ignored identity rules no longer crash `npm test`.

### Verification

- `npm run typecheck && npm test`; Paseo 0.16.2 isolated `PASEO_HOME` clean install reaches `running` / `Plugin ready` with `im.list` returning 12 channels.

## [0.1.2] - 2026-11-21

Fixes #1: install failed during the server build because `@getpaseo/client` was declared only in `devDependencies` while the manifest installs with `npm ci --omit=dev`.

- `@getpaseo/client@0.16.0` moved to `dependencies`; `npm-shrinkwrap.json` regenerated.
- Redundant `package-lock.json` removed (npm ignores it when a shrinkwrap exists).
- `npm run check:package` guards `@getpaseo/*` imports against devDependency drift.
- `check-redaction` no longer crashes on clean clones without the git-ignored identity rules file.
- Docs: dependency policy, gotchas §8, status index, fresh-install acceptance checklist.

## [0.1.1] - 2026-11-20

- Content fix over v0.1.0: internal provider/model examples removed from public content (PR template, docs examples).
- Redaction guard v2: identity rules externalized to a git-ignored file, allowlist for Paseo placeholder variables, commit-message scanning wired into `npm test`.

## [0.1.0] - 2026-11-09

- 12-channel IM bridge plugin for Paseo agents.
- Live-verified: QQ (official WS gateway), Telegram (long-polling after the IPv6 blackhole fix), WeChat (iLink QR pairing with local PNG QR generation).
- Remaining channels ship with adapters and unit tests, pending credentials for live verification.
- Reload recovery replays interrupted in-flight replies.
- Destination changes reconcile conversation bindings automatically.

License: MIT.
