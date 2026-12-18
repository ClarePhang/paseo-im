# Paseo Plugin Registration & Installation (Illustrated)

[中文版本](../plugin-register.md)

This guide covers registering, installing, authorizing, and verifying `paseo-im` in Paseo. The Paseo CLI has no standalone `paseo plugin register` subcommand; "registration" here means registering a plugin source with and trusting it into the local daemon (`paseo plugin add` / `install`), then authorizing it in the web client. Screenshots correspond to Paseo 0.21.x on `app.paseo.sh` / local WebUI (`http://127.0.0.1:6767/`).

![IM main screen: 12 channels and plugin settings](../webui-acceptance/shots/02-im-screen-en.png)

## 1. Prerequisites

- Paseo **0.16.0 or newer** (single source: `requirements.paseo` in `paseo-plugin.json`; README / OVERVIEW must quote the same string).
- `paseo-plugin.json` declares `id`, `name`, `description`, `icon`, `requirements.paseo`, `build`, and `media`; the version lives in `package.json` (`version`), and entry points follow the `index.client.tsx` / `index.server.ts` file convention.
- The plugin loads the host's `@getpaseo/client` at runtime instead of bundling a fixed copy.
- The repository contains `assets/icon.png` and `client/logo.ts` (inline SVG logo for the sidebar).

## 2. Register and install locally

### 2.1 From the registry / npm / Git

```sh
paseo plugin add clarephang/im
```

`source` accepts a registry `owner/slug` or `host/owner/slug`, `git:owner/repo`, a Git URL, or an `npm:` source. Use `--ref` to pin a branch/tag/commit and `--id` to override the runtime plugin ID.

### 2.2 From a local directory (development / acceptance)

Directory sources build in place and do not run the manifest `build`; install production dependencies first:

```sh
cd /absolute/path/to/paseo-im
npm ci --omit=dev --ignore-scripts
paseo plugin add /absolute/path/to/paseo-im
```

Reload the plugin after local edits without restarting the daemon:

```sh
paseo plugin reload paseo-im
```

## 3. Authorize the plugin in app.paseo.sh / WebUI

1. Open `https://app.paseo.sh/` (or local WebUI `http://127.0.0.1:6767/`).
2. On first connect, the app asks "Allow plugin in this app?" for each installed plugin.
3. Allow only **IM (`paseo-im`)** and choose **Don't allow** for the others. Plugins run unsandboxed; authorize only plugins you trust.

![Plugin authorization dialog: allow only IM (paseo-im)](../webui-acceptance/shots/07-plugin-auth-en.png)

## 4. Verify the installation

```sh
paseo plugin ls paseo-im
paseo plugin logs paseo-im
```

Expected: `running / enabled`, and `[paseo] Plugin ready` at the end of the log. An **IM** entry appears in the sidebar; open it to reach the 12-channel screen:

![IM main screen (English)](../webui-acceptance/shots/02-im-screen-en.png)

Chinese host screenshots use [`02-im-screen.png`](../webui-acceptance/shots/02-im-screen.png).

## 5. Settings tabs and language preference

The **Plugin settings** button opens two host tabs: **Bot settings** and **Language**.

| Bot settings | Language |
| --- | --- |
| ![Bot settings](../webui-acceptance/shots/02b-settings-en.png) | ![Language preference](../webui-acceptance/shots/02c-language-en.png) |

- **Bot settings**: image/attachment limits, busy behavior, delayed result wait window; the Save/Discard bar stays pinned above the content.
- **Language**: Auto (follow Paseo app) / English / 简体中文; stored per device, applied immediately to plugin-rendered content; host-rendered labels still follow the Paseo app language.
- Chinese screenshots: [`02b-settings.png`](../webui-acceptance/shots/02b-settings.png), [`02c-language.png`](../webui-acceptance/shots/02c-language.png).

## 6. Registry pre-publish checklist

1. `paseo-plugin.json` has `id`, `name`, `description`, `icon`, `requirements.paseo`, and `build`; `package.json` `version` is bumped; README / README.zh-CN / OVERVIEW quote the same `requirements.paseo` string.
2. `npm run check:all` is green (typecheck, full tests, `check:package`, `check:runtime`, `check:docs`, redaction/link guards).
3. On a clean copy, `paseo plugin add <source>` succeeds and `paseo plugin ls` reports `running / enabled`; `paseo plugin logs` shows `Plugin ready`.
4. Re-run the WebUI acceptance on `app.paseo.sh` or local WebUI: `node docs/webui-acceptance/accept.mjs` (read-only by default; set `WEBUI_ALLOW_WRITE=1` to create a test connection).
5. Screenshots must be sanitized: no real server IDs, local paths, private hostnames, or credentials. Capture to a temporary directory, review, then copy into `docs/webui-acceptance/shots/`.
6. Disclose agent participation and model in the PR/release notes (see the repository PR template).

## 7. Troubleshooting

- **No IM entry in the sidebar**: check `paseo plugin ls paseo-im` and `paseo plugin logs paseo-im`. If the log shows `Could not resolve type dependency`, run `npm ci --omit=dev --ignore-scripts` on a clean copy and install from the correct source (see `docs/gotchas.md` §8).
- **IM exists but no settings tabs**: confirm the plugin exposes both `im-settings` and `im-language` settings screens and the host version is within the supported range.
- **Refreshing documentation screenshots**: run `node docs/webui-acceptance/accept.mjs` (`WEBUI_BASE` selects local WebUI, `WEBUI_OUT` sets the output directory), then sanitize and replace the tracked images using the checklist above.
