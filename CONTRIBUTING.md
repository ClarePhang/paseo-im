# Contributing

Thanks for helping build paseo-im — a [Paseo](https://paseo.sh) plugin that bridges 12 IM channels to Paseo agents. Human and agent contributors are equally welcome (agent rules live in [AGENTS.md](./AGENTS.md); see the Chinese summary at the bottom).

## Setup

- Node ≥ 22.18 (the project runs TypeScript directly in strip-only mode)
- `npm install`
- A local Paseo daemon reachable via `paseo daemon status`; live channel verification needs the corresponding channel credentials

## Gates (required for every PR)

```sh
npm run check:all   # typecheck + test (incl. redaction/docs-link guards) + check:package + check:runtime + check:release + check:docs
```

You can also run them individually: `npm run typecheck`, `npm test`, `npm run check:package`, `npm run check:runtime`, `npm run check:release`, `npm run check:docs`.

Suggestion: for runtime-behavior changes run `npm test` twice (parallel full runs can hit a load-related WhatsApp pairing timing flake; see gotchas §7 "附带坑"; the state-store tmp-cleanup race has been fixed).

## Branches and commits

- Branch from `main`; commits follow Conventional Commits (`fix:` / `feat:` / `test:` / `docs:` / `chore:`). Subject and body must say what changed and why (Chinese or English both fine).
- Live bug fixes require three pieces: code + regression test + a `docs/gotchas.md` section (symptom / root cause / fix / verification).
- Add a row to the fix index in `docs/status.md` §2 (symptom / root cause / commit / details link).

## PR checklist

- [ ] `npm run check:all` is green
- [ ] Channel behavior changes update `docs/channel-test-matrix.md`
- [ ] Live acceptance records are appended to `docs/acceptance-log.md`
- [ ] No real IDs or local absolute paths in docs/examples (the guard blocks known patterns, but review the meaning yourself)
- [ ] Status and indexes are synced (`docs/status.md` / `docs/gotchas.md`)
- [ ] **Agent participation disclosure** (required, see PR template): none / assisted / autonomous+reviewed, plus model (`provider/model`)

## Good first contributions

Three small, self-contained ways to start (no IM credentials needed):

1. **Fill a channel test gap** — pick a `good first issue` or a P1 gap from [docs/channel-test-matrix.md](./docs/channel-test-matrix.md); add tests under `tests/channels/<channel>.test.ts` using fake transports (no network).
2. **Write a channel setup page** — add a step-by-step setup guide for one channel (credentials, permissions, common errors) mirroring [docs/en/quickstart.md](./docs/en/quickstart.md) / [docs/quickstart.md](./docs/quickstart.md), and link it from the README channels table.
3. **Report a live acceptance record** — run a channel with real credentials and append the result (what passed, what failed, evidence) to [docs/acceptance-log.md](./docs/acceptance-log.md); this is how channels move from 🧪 unit-tested to ✅ community verified.

Questions and show-and-tell: [GitHub Discussions](https://github.com/ClarePhang/paseo-im/discussions). Starter issues: [good first issue](https://github.com/ClarePhang/paseo-im/labels/good%20first%20issue).

## Live acceptance (new channel)

Without credentials: exhaust the credential-free items in `docs/channel-test-matrix.md` and add tests. With credentials: follow the matrix "K 实机联调" checklist and append results to `docs/acceptance-log.md` (checklist in `docs/webui-acceptance.md`). For failures, use the `docs/gotchas.md` §6 debugging workflow.

## Documentation language

- Public entry points are English-first: `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `OVERVIEW.md`, and the issue/PR templates. A Chinese README lives at `README.zh-CN.md`.
- Deep engineering docs under `docs/` keep Chinese canonical text; `docs/en/README.md` maps them in English.
- English entries are welcome in append-only records (`docs/acceptance-log.md`, `docs/gotchas.md`); maintainers may lightly harmonize style.

## Maintainer conventions

- `docs/status.md` is the living status document: update the channel table and fix index whenever a PR changes channel state or fixes a defect.
- Documentation map and living/historical split: `docs/README.md`. Keep each fact in one place (version in `paseo-plugin.json`, state in `docs/status.md`, live log in `docs/acceptance-log.md`); other places link instead of repeating.
- Use generic paths in public commands/docs (`$HOME`, `$PASEO_HOME`, `git rev-parse --show-toplevel`); never write contributor-local paths; use placeholders in docs/logs.
- Before release: `npm run check:all` green + `check-redaction` clean; the npm/registry `files` whitelist excludes `docs/` and `tests/` (historical plan archived at `docs/archive/plan.md`, not shipped).

## Release process

Releases are annotated git tags plus a GitHub Release; installs from the registry (`paseo plugin add clarephang/im`) follow the pin in `getpaseo/plugins`, not npm.

1. Start from a green `main`: `npm run check:all` and `node scripts/check-redaction.mjs` clean.
2. Bump the version in `package.json` and `npm-shrinkwrap.json` (root `version` and `packages[""].version`), and add the new `## [x.y.z] - YYYY-MM-DD` entry at the top of `CHANGELOG.md` (below `## [Unreleased]`). `npm run check:release` fails when the three disagree.
3. Commit `chore(release): vX.Y.Z`, create an annotated tag `vX.Y.Z` on that commit, and push the commit and tag (tags require an explicit push). The tag-triggered `Release tag check` workflow runs `node scripts/check-release.mjs --tag "$GITHUB_REF_NAME"` and re-runs the gates.
4. Create the GitHub Release from the tag; notes mirror the CHANGELOG entry and include the agent participation disclosure.
5. Update the marketplace registry pin: submit a PR to `getpaseo/plugins` updating `plugins/clarephang/im.json` (`artifact.commit` = tag commit SHA, `artifact.tag` = `vX.Y.Z`, `reviewedAt`/`review` from the review) or use the registry's Git update flow. `paseo plugin add clarephang/im` installs that pin, and the weekly `Paseo compatibility` workflow's `registry` job smoke-tests it against the latest Paseo.
6. Never move or rewrite a published tag; ship a new patch version instead.

## Code of Conduct

Participation means agreeing to [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## 中文摘要

- 门禁：`npm run check:all`（typecheck + test + check:package + check:runtime + check:release + check:docs）必须全绿。
- 发布：版本号（`package.json` + `npm-shrinkwrap.json`）与 `CHANGELOG.md` 顶部条目保持一致（`npm run check:release` 校验）；打 annotated tag `vX.Y.Z` 后创建 GitHub Release，再更新 `getpaseo/plugins` 的 `plugins/clarephang/im.json` pin（完整流程见 Release process）。
- 实机 bug 三件套：代码 + 回归测试 + `docs/gotchas.md` 对应节；同步 `docs/status.md` 修复索引。
- 上手指南：`good first issue`（补测试缺口 / 写渠道 setup 页 / 报实机验收记录）；提问与展示见 GitHub Discussions。
- 验收记录追加到 `docs/acceptance-log.md`，检查清单在 `docs/webui-acceptance.md`。
- 对外文档（README/CONTRIBUTING/SECURITY/OVERVIEW/模板）英文为默认；`docs/` 深度文档中文母版，英文地图见 `docs/en/README.md`；append-only 记录允许英文条目。
- 维护约定与单一事实源见 `docs/README.md`；提交/PR 需填 agent 参与披露。
