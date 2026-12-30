import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

interface FixtureOptions {
  version?: string;
  shrinkwrapVersion?: string;
  shrinkwrapRootVersion?: string;
  changelog?: string;
}

async function fixture(options: FixtureOptions = {}): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "paseo-im-release-guard-"));
  await mkdir(join(dir, "scripts"), { recursive: true });
  await cp(join(repoRoot, "scripts/check-release.mjs"), join(dir, "scripts/check-release.mjs"));
  const version = options.version ?? "0.1.8";
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "paseo-im", version }, null, 2));
  await writeFile(
    join(dir, "npm-shrinkwrap.json"),
    JSON.stringify(
      {
        name: "paseo-im",
        version: options.shrinkwrapVersion ?? version,
        lockfileVersion: 3,
        packages: { "": { name: "paseo-im", version: options.shrinkwrapRootVersion ?? version } },
      },
      null,
      2,
    ),
  );
  await writeFile(
    join(dir, "CHANGELOG.md"),
    options.changelog ?? `# Changelog\n\n## [Unreleased]\n\n## [${version}] - 2026-12-27\n\n- entry\n`,
  );
  return dir;
}

async function runGuard(dir: string, args: string[] = []): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await exec(process.execPath, [join(dir, "scripts/check-release.mjs"), ...args]);
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string };
    return { code: failure.code ?? 1, stdout: failure.stdout ?? "", stderr: failure.stderr ?? "" };
  }
}

test("check-release：版本、shrinkwrap、CHANGELOG 对齐时通过", async () => {
  const dir = await fixture();
  try {
    const result = await runGuard(dir);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /package\.json version 0\.1\.8/);
    assert.match(result.stdout, /CHANGELOG\.md 最新条目 0\.1\.8/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("check-release：shrinkwrap 版本漂移时失败", async () => {
  const dir = await fixture({ shrinkwrapVersion: "0.1.0" });
  try {
    const result = await runGuard(dir);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /npm-shrinkwrap\.json version 0\.1\.0 != package\.json 0\.1\.8/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("check-release：shrinkwrap packages[\"\"] 版本漂移时失败", async () => {
  const dir = await fixture({ shrinkwrapRootVersion: "0.1.0" });
  try {
    const result = await runGuard(dir);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /packages\[""\]\.version 0\.1\.0 != package\.json 0\.1\.8/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("check-release：CHANGELOG 最新条目与 package.json 不一致时失败", async () => {
  const dir = await fixture({ changelog: "# Changelog\n\n## [Unreleased]\n\n## [0.1.7] - 2026-12-19\n" });
  try {
    const result = await runGuard(dir);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /CHANGELOG\.md 最新条目 0\.1\.7 != package\.json 0\.1\.8/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("check-release：CHANGELOG 重复版本条目时失败", async () => {
  const dir = await fixture({
    changelog: "# Changelog\n\n## [0.1.8] - 2026-12-27\n\n## [0.1.8] - 2026-12-26\n",
  });
  try {
    const result = await runGuard(dir);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /CHANGELOG\.md 存在重复版本条目/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("check-release：--tag 与版本一致时通过，不一致时失败", async () => {
  const dir = await fixture();
  try {
    const passing = await runGuard(dir, ["--tag", "v0.1.8"]);
    assert.equal(passing.code, 0, passing.stderr);
    assert.match(passing.stdout, /tag v0\.1\.8 与 package\.json 一致/);
    const failing = await runGuard(dir, ["--tag", "v0.1.9"]);
    assert.notEqual(failing.code, 0);
    assert.match(failing.stderr, /tag v0\.1\.9 != v0\.1\.8/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
