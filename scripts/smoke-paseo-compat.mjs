#!/usr/bin/env node
/** Paseo compatibility smoke test — isolated PASEO_HOME, real daemon, real plugin.
 *
 * Verifies the compatibility contract against whatever `paseo` is on PATH:
 *   1. `paseo plugin add <repo checkout | clarephang/im>` builds and loads;
 *   2. `im.list` returns all 12 channels and `im.choices` performs the host
 *      client handshake (the compatibility-critical path);
 *   3. `paseo plugin reload`, `disable`, `enable` keep the plugin healthy.
 *
 * Never touches the user's daemon: a temp PASEO_HOME on a free port is created
 * and removed. On failure the temp home (with daemon.log) is kept and printed.
 *
 * Usage:
 *   node scripts/smoke-paseo-compat.mjs [--source repo|registry] [--keep]
 * Exit code 0 = PASS; non-zero = FAIL.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import net from "node:net";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const source = option("--source", "repo");
if (source !== "repo" && source !== "registry") {
  console.error(`unknown --source ${source} (expected repo or registry)`);
  process.exit(2);
}
const keep = args.includes("--keep");
const pluginSource = source === "registry" ? "clarephang/im" : root;
const EXPECTED_CHANNELS = 12;

const silent = { debug() {}, info() {}, warn() {}, error() {} };
const tail = (text, lines = 40) => String(text ?? "").trimEnd().split("\n").slice(-lines).join("\n");

function findPaseo() {
  for (const directory of (process.env.PATH ?? "").split(delimiter)) {
    if (!directory) continue;
    const candidate = join(directory, "paseo");
    if (existsSync(candidate)) return realpathSync(candidate);
  }
  throw new Error("paseo not found on PATH");
}

const paseo = findPaseo();

function run(bin, argv, env, timeout = 240_000) {
  const result = spawnSync(bin, argv, { env, encoding: "utf8", timeout });
  if (result.error) throw new Error(`${bin} ${argv.join(" ")}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(
      `${bin} ${argv.join(" ")} exited ${result.status}\n${tail(result.stdout)}\n${tail(result.stderr)}`,
    );
  }
  return (result.stdout ?? "").trim();
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}

/** Mirrors server/daemon.ts: owner socket (0.22+) or TCP + local-credential. */
async function resolveDaemonTarget(home) {
  const lock = JSON.parse(readFileSync(join(home, "paseo.pid"), "utf8"));
  let ownerEndpoint = typeof lock.ownerEndpoint === "string" && lock.ownerEndpoint ? lock.ownerEndpoint : null;
  if (!ownerEndpoint) {
    try {
      const worker = JSON.parse(readFileSync(join(home, "worker-owner-endpoint.json"), "utf8"));
      if (worker.supervisorPid === lock.pid && worker.serverId === lock.serverId && worker.ownerEndpoint) {
        ownerEndpoint = worker.ownerEndpoint;
      }
    } catch {
      // No supervised-worker record (older or fresh daemon).
    }
  }
  if (ownerEndpoint) return { connection: ownerEndpoint, usesOwnerSocket: true };
  return { connection: lock.listen, usesOwnerSocket: false };
}

function resolveHostClient() {
  const require_ = createRequire(paseo);
  const nodeEntry = require_.resolve("@getpaseo/client/node");
  const rootEntry = require_.resolve("@getpaseo/client");
  let version = "0.0.0";
  let directory = dirname(nodeEntry);
  for (let depth = 0; depth < 8; depth += 1) {
    try {
      const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
      if (manifest.name === "@getpaseo/client" && manifest.version) {
        version = manifest.version;
        break;
      }
    } catch {
      // Keep walking up.
    }
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return { nodeEntry, rootEntry, version };
}

async function connectClient(home, version) {
  const { nodeEntry, rootEntry } = resolveHostClient();
  const { createHostClient } = await import(pathToFileURL(nodeEntry).href);
  const { createPaseoApi } = await import(pathToFileURL(rootEntry).href);
  const target = await resolveDaemonTarget(home);
  const client = createHostClient(target.connection, {
    clientId: "paseo-im-smoke",
    clientType: "cli",
    appVersion: version,
    connectTimeoutMs: 8000,
    ...(target.usesOwnerSocket
      ? {}
      : { localCredential: () => readFileSync(join(home, "local-credential"), "utf8").trim() }),
    logger: silent,
  });
  await client.connect();
  return { client, api: createPaseoApi(client), target };
}

async function waitForList(client, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "no response";
  while (Date.now() < deadline) {
    try {
      const list = await client.invokePluginRpc("paseo-im", "im.list", {});
      if (Array.isArray(list?.channels) && list.channels.length === EXPECTED_CHANNELS) return list;
      lastError = `channels=${list?.channels?.length ?? "missing"}`;
    } catch (error) {
      lastError = error?.message ?? String(error);
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`im.list not ready within ${timeoutMs / 1000}s: ${lastError}`);
}

function pluginStatus(home, env) {
  const raw = run(paseo, ["plugin", "ls", "--json"], env, 60_000);
  const entries = JSON.parse(raw);
  const entry = Array.isArray(entries) ? entries.find((item) => item?.id === "paseo-im") : null;
  if (!entry) throw new Error("paseo plugin ls --json did not list paseo-im");
  return entry;
}

const version = run(paseo, ["--version"], process.env, 30_000);
const home = mkdtempSync(join(tmpdir(), "paseo-im-smoke-"));
const port = await freePort();
const env = { ...process.env, PASEO_HOME: home };
let client = null;
let daemonStarted = false;
let failed = false;
try {
  run(paseo, ["daemon", "config", "set", "daemon.listen", `127.0.0.1:${port}`], env, 30_000);
  run(paseo, ["daemon", "config", "set", "pluginsEnabled", "true"], env, 30_000);
  run(paseo, ["daemon", "start", "--home", home, "--timeout", "60"], env, 120_000);
  daemonStarted = true;

  run(paseo, ["plugin", "add", pluginSource], env, 300_000);
  const connected = await connectClient(home, version);
  client = connected.client;
  console.log(
    `PASS paseo ${version}: daemon up (${connected.target.usesOwnerSocket ? "owner socket" : "tcp"}), plugin added (${source})`,
  );

  const list = await waitForList(client);
  console.log(`PASS im.list: ${list.channels.length} channels`);

  const choices = await client.invokePluginRpc("paseo-im", "im.choices", {});
  if (!choices || !Array.isArray(choices.agents) || !Array.isArray(choices.workspaces) || !Array.isArray(choices.providers)) {
    throw new Error(`im.choices returned unexpected shape: ${JSON.stringify(choices).slice(0, 200)}`);
  }
  console.log(
    `PASS im.choices: host client handshake (agents=${choices.agents.length}, workspaces=${choices.workspaces.length}, providers=${choices.providers.length})`,
  );

  let entry = pluginStatus(home, env);
  if (entry.enabled !== true || entry.status !== "running") {
    throw new Error(`plugin status after add: enabled=${entry.enabled} status=${entry.status}`);
  }
  console.log(`PASS plugin ls: ${entry.status} / enabled=${entry.enabled}`);

  run(paseo, ["plugin", "reload", "paseo-im"], env, 120_000);
  await waitForList(client);
  console.log("PASS reload: im.list ready again");

  run(paseo, ["plugin", "disable", "paseo-im"], env, 120_000);
  entry = pluginStatus(home, env);
  if (entry.enabled !== false) throw new Error(`plugin disable: enabled=${entry.enabled}`);
  console.log(`PASS disable: enabled=${entry.enabled}`);

  run(paseo, ["plugin", "enable", "paseo-im"], env, 120_000);
  await waitForList(client);
  entry = pluginStatus(home, env);
  if (entry.enabled !== true || entry.status !== "running") {
    throw new Error(`plugin status after enable: enabled=${entry.enabled} status=${entry.status}`);
  }
  console.log(`PASS enable: ${entry.status} / enabled=${entry.enabled}`);
} catch (error) {
  failed = true;
  console.error(`FAIL: ${error?.message ?? error}`);
  const log = join(home, "daemon.log");
  if (existsSync(log)) console.error(`--- daemon.log (tail) ---\n${tail(readFileSync(log, "utf8"), 80)}`);
  console.error(`temp home kept: ${home}`);
} finally {
  if (client) await client.close().catch(() => {});
  if (daemonStarted) {
    try {
      run(paseo, ["daemon", "stop", "--home", home], env, 60_000);
    } catch (error) {
      if (!failed) console.error(`daemon stop failed: ${error?.message ?? error}`);
    }
  }
  if (!failed && !keep) rmSync(home, { recursive: true, force: true });
  else if (!failed) console.log(`temp home kept: ${home}`);
}
process.exit(failed ? 1 : 0);
