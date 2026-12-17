#!/usr/bin/env node
/** Documentation consistency guard: single-source facts, cross-refs, nav coverage, gate parity. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
let failures = 0;
const fail = (message) => {
  failures += 1;
  console.error(`✖ ${message}`);
};
const ok = (message) => console.log(`✔ ${message}`);
const read = (rel) => readFileSync(join(root, rel), "utf8");

const manifest = JSON.parse(read("paseo-plugin.json"));

// 1. Version requirement is declared once in the manifest and referenced verbatim in user docs.
const requirement = manifest.requirements?.paseo ?? "";
if (!requirement) fail("manifest 缺少 requirements.paseo");
else {
  for (const file of ["README.md", "README.zh-CN.md", "OVERVIEW.md"]) {
    if (!read(file).includes(requirement)) fail(`${file} 未引用 requirements.paseo 的 "${requirement}"`);
    else ok(`${file} 含 requirements.paseo ${requirement}`);
  }
}

// 2. Manifest icon exists and both READMEs display it.
if (!manifest.icon) fail("manifest 缺少 icon");
else {
  if (!existsSync(join(root, manifest.icon))) fail(`manifest.icon 文件不存在：${manifest.icon}`);
  else ok(`manifest.icon 文件存在：${manifest.icon}`);
  for (const file of ["README.md", "README.zh-CN.md"]) {
    if (!read(file).includes(manifest.icon)) fail(`${file} 未展示 manifest.icon（${manifest.icon}）`);
    else ok(`${file} 展示 icon`);
  }
}

// 3. Markdown files that may reference gotchas sections.
const markdownFiles = [];
const walk = (dir) => {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith(".md")) markdownFiles.push(path);
  }
};
walk("docs");
for (const file of ["README.md", "README.zh-CN.md", "OVERVIEW.md", "CONTRIBUTING.md", "AGENTS.md", "SECURITY.md", "CODE_OF_CONDUCT.md"]) {
  if (existsSync(join(root, file))) markdownFiles.push(file);
}
for (const entry of readdirSync(join(root, ".github/ISSUE_TEMPLATE"))) {
  if (entry.endsWith(".yml") || entry.endsWith(".md")) markdownFiles.push(join(".github/ISSUE_TEMPLATE", entry));
}
if (existsSync(join(root, ".github/PULL_REQUEST_TEMPLATE.md"))) markdownFiles.push(".github/PULL_REQUEST_TEMPLATE.md");

// 4. Every `gotchas §X` reference resolves to a real gotchas heading.
const gotchas = read("docs/gotchas.md");
const gotchasSections = new Set([...gotchas.matchAll(/^#{2,3}\s+(\d+(?:\.\d+)?)\b/gm)].map((match) => match[1]));
const reference = /gotchas(?:\.md)?`?[^§\n]{0,20}§\s*(\d+(?:\.\d+)?)/g;
let checkedReferences = 0;
for (const file of markdownFiles) {
  const source = read(file);
  for (const match of source.matchAll(reference)) {
    checkedReferences += 1;
    if (!gotchasSections.has(match[1])) {
      fail(`${file} 引用 gotchas §${match[1]}，但 docs/gotchas.md 无该章节`);
    }
  }
}
if (checkedReferences === 0) fail("未在文档中发现任何 gotchas § 引用（引用检查可能失效）");
else ok(`gotchas 章节引用可解析（${checkedReferences} 处）`);

// 5. docs/README.md navigation covers every markdown file in docs/.
const nav = read("docs/README.md");
const docsMarkdown = markdownFiles.filter((file) => file.startsWith("docs/") && file !== "docs/README.md");
for (const file of docsMarkdown) {
  const link = `./${relative("docs", file).replaceAll("\\", "/")}`;
  if (!nav.includes(link)) fail(`docs/README.md 导航未链接 ${file}（应含 ${link}）`);
}
ok(`docs 导航覆盖 ${docsMarkdown.length} 篇文档`);

// 5b. English docs map covers every doc except itself.
const enNav = read("docs/en/README.md");
const enCovered = docsMarkdown.filter((file) => file !== "docs/en/README.md");
for (const file of enCovered) {
  const link = `../${relative("docs", file).replaceAll("\\", "/")}`;
  if (!enNav.includes(link)) fail(`docs/en/README.md 未链接 ${file}（应含 ${link}）`);
}
ok(`docs/en 导航覆盖 ${enCovered.length} 篇文档`);

// 6. Channel test matrix describes coverage without hard-coded test counts (they drift).
const matrix = read("docs/channel-test-matrix.md");
for (const line of matrix.split("\n")) {
  if (/^###\s/.test(line) && /\d+\s*用例/.test(line)) {
    fail(`docs/channel-test-matrix.md 标题写死用例数（易漂移）：${line.trim()}`);
  }
}
ok("channel-test-matrix 未写死用例数");

// 7. Acceptance checklist links to the dated log (checklist vs log split stays intact).
if (!read("docs/webui-acceptance.md").includes("acceptance-log.md")) {
  fail("docs/webui-acceptance.md 未链接 acceptance-log.md");
} else ok("webui-acceptance 链接 acceptance-log");

// 8. Canonical gate command referenced consistently.
for (const file of ["AGENTS.md", "CONTRIBUTING.md", "README.md", "README.zh-CN.md", ".github/PULL_REQUEST_TEMPLATE.md"]) {
  if (!read(file).includes("check:all")) fail(`${file} 未引用统一门禁 npm run check:all`);
  else ok(`${file} 引用 check:all`);
}

// 9. English-first public surface and README pair switcher.
const readmeEn = read("README.md");
const readmeZh = read("README.zh-CN.md");
if (!readmeEn.includes("README.zh-CN.md")) fail("README.md 缺少中文 README 链接");
else ok("README.md 链接 README.zh-CN.md");
if (!readmeZh.includes("(./README.md)")) fail("README.zh-CN.md 缺少英文 README 链接");
else ok("README.zh-CN.md 链接 README.md");
for (const [file, needle] of [
  ["CONTRIBUTING.md", "## Documentation language"],
  ["SECURITY.md", "# Security Policy"],
  ["CODE_OF_CONDUCT.md", "Code of Conduct"],
  [".github/PULL_REQUEST_TEMPLATE.md", "## Summary / 变更说明"],
]) {
  if (!read(file).includes(needle)) fail(`${file} 缺少英文公开面标记「${needle}」`);
  else ok(`${file} 英文公开面标记`);
}

if (failures) {
  console.error(`共 ${failures} 处文档一致性问题`);
  process.exit(1);
}
console.log("✔ 文档一致性守卫通过");
