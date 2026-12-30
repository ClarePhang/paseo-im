#!/usr/bin/env node
/** Release consistency guard: package.json version == npm-shrinkwrap.json == CHANGELOG top entry.
 *
 * Optional: `--tag vX.Y.Z` asserts the git tag being released matches the package version.
 * Usage: node scripts/check-release.mjs [--tag vX.Y.Z]
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
let failures = 0;
const fail = (message) => {
  failures += 1;
  console.error(`✖ ${message}`);
};
const ok = (message) => console.log(`✔ ${message}`);
const read = (rel) => readFileSync(join(root, rel), "utf8");

const SEMVER = /^\d+\.\d+\.\d+$/;
const pkg = JSON.parse(read("package.json"));
const version = pkg.version;
if (typeof version !== "string" || !SEMVER.test(version)) {
  fail(`package.json version 必须是 x.y.z（当前 ${JSON.stringify(version)}）`);
} else {
  ok(`package.json version ${version}`);
}

if (!existsSync(join(root, "npm-shrinkwrap.json"))) {
  fail("缺少 npm-shrinkwrap.json");
} else {
  const shrinkwrap = JSON.parse(read("npm-shrinkwrap.json"));
  const rootVersion = shrinkwrap.packages?.[""]?.version;
  if (shrinkwrap.version !== version) {
    fail(`npm-shrinkwrap.json version ${shrinkwrap.version} != package.json ${version}`);
  } else if (rootVersion !== version) {
    fail(`npm-shrinkwrap.json packages[""].version ${rootVersion} != package.json ${version}`);
  } else {
    ok("npm-shrinkwrap.json version 对齐");
  }
}

if (!existsSync(join(root, "CHANGELOG.md"))) {
  fail("缺少 CHANGELOG.md");
} else {
  const changelog = read("CHANGELOG.md");
  const headings = [...changelog.matchAll(/^##\s+\[(\d+\.\d+\.\d+)\]/gm)].map((match) => match[1]);
  if (headings.length === 0) {
    fail("CHANGELOG.md 缺少 `## [x.y.z]` 条目");
  } else if (headings[0] !== version) {
    fail(`CHANGELOG.md 最新条目 ${headings[0]} != package.json ${version}`);
  } else if (new Set(headings).size !== headings.length) {
    fail("CHANGELOG.md 存在重复版本条目");
  } else {
    ok(`CHANGELOG.md 最新条目 ${headings[0]}`);
  }
}

const tagIndex = process.argv.indexOf("--tag");
if (tagIndex >= 0) {
  const tag = process.argv[tagIndex + 1] ?? "";
  if (tag !== `v${version}`) fail(`tag ${tag || "(missing)"} != v${version}`);
  else ok(`tag ${tag} 与 package.json 一致`);
}

process.exit(failures ? 1 : 0);
