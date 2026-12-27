import { readFileSync } from "node:fs";
import { access, readFile, realpath } from "node:fs/promises";
import { uptime } from "node:os";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { PaseoApi } from "./paseo-types.ts";

/** Local daemon discovery and credential handshake, mirroring the CLI. The
 * bridge needs a long-lived API; plugins receive one only inside RPCs/hooks.
 *
 * Paseo compiles this plugin from source on the daemon host and injects only
 * `@getpaseo/plugin`. It therefore loads the daemon's own `@getpaseo/client`
 * at runtime (never a bundled copy, so the handshake always matches the
 * running daemon) and derives `appVersion` from that copy's manifest. When no
 * copy can be resolved the connection fails loudly instead of speaking a
 * stale protocol. */

export interface DaemonConnection {
  api: PaseoApi;
  serverId: string | null;
  scheduleRuns(id: string): Promise<unknown>;
  close(): Promise<void>;
}

export interface ScheduleLogsClient {
  scheduleLogs?(options: { id: string }): Promise<{ runs: unknown; error: string | null }>;
}

interface HostClientModule {
  createHostClient(
    connection: string,
    config: {
      clientId: string;
      clientType: string;
      appVersion: string;
      localCredential?: () => string | undefined | Promise<string | undefined>;
      connectTimeoutMs?: number;
      reconnect?: { enabled: boolean; baseDelayMs?: number; maxDelayMs?: number };
      logger?: { debug?(): void; info?(): void; warn?(): void; error?(): void };
    },
  ): {
    connect(): Promise<void>;
    close(): Promise<void>;
  } & ScheduleLogsClient;
}

interface HostApiModule {
  createPaseoApi(client: unknown): PaseoApi;
}

const silentLogger = { debug() {}, info() {}, warn() {}, error() {} };

/** Files of the running Paseo to resolve the client from: this process (run by
 * @getpaseo/server), then `paseo` on PATH. */
export async function installAnchors(
  env: NodeJS.ProcessEnv = process.env,
  argv: readonly string[] = process.argv,
): Promise<string[]> {
  const anchors: string[] = [];
  if (argv[1]) anchors.push(argv[1]);
  for (const directory of (env.PATH ?? "").split(delimiter)) {
    if (!directory) continue;
    const candidate = join(directory, "paseo");
    try {
      await access(candidate);
      anchors.push(await realpath(candidate));
      break;
    } catch {
      // Not here.
    }
  }
  return anchors;
}

/** The daemon's `@getpaseo/client` node and root entries, plus its version. */
export async function resolveHostClient(
  anchors: readonly string[],
): Promise<{ nodeEntry: string; rootEntry: string; version: string | null }> {
  for (const anchor of anchors) {
    const require = createRequire(anchor);
    let nodeEntry: string;
    let rootEntry: string;
    try {
      nodeEntry = require.resolve("@getpaseo/client/node");
      rootEntry = require.resolve("@getpaseo/client");
    } catch {
      continue;
    }
    return { nodeEntry, rootEntry, version: await packageVersion(nodeEntry, "@getpaseo/client") };
  }
  throw new Error("未找到 Paseo 自带的 @getpaseo/client（插件应运行在 Paseo daemon 内，或 PATH 上应有 paseo）");
}

async function packageVersion(file: string, name: string): Promise<string | null> {
  let directory = dirname(file);
  for (let depth = 0; depth < 8; depth += 1) {
    try {
      const manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8")) as {
        name?: string;
        version?: string;
      };
      if (manifest.name === name) return manifest.version ?? null;
    } catch {
      // Keep walking up.
    }
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return null;
}

/** Read a schedule's run records through the host client, translating its
 * `{ runs, error }` payload into either runs or an error for the watcher. */
export async function readScheduleRuns(client: ScheduleLogsClient, id: string): Promise<unknown> {
  if (!client.scheduleLogs) throw new Error("宿主不支持定时任务记录");
  const result = await client.scheduleLogs({ id });
  if (result.error) throw new Error("无法查询定时任务记录");
  return result.runs;
}

export async function connectLocalDaemon(home: string): Promise<DaemonConnection> {
  const target = await readDaemonTarget(home);
  const { nodeEntry, rootEntry, version } = await resolveHostClient(await installAnchors());
  // Runtime paths: the bundler leaves them alone and Node loads the daemon's
  // own copy with its own dependencies.
  const host = (await import(pathToFileURL(nodeEntry).href)) as HostClientModule;
  const apiModule = (await import(pathToFileURL(rootEntry).href)) as HostApiModule;
  const client = host.createHostClient(target.connection, {
    clientId: "paseo-im",
    clientType: "cli",
    appVersion: version ?? "0.0.0",
    connectTimeoutMs: 8000,
    // The owner socket is admitted by the daemon as `local_credential`, so it
    // needs no credential at all. Only the pre-0.22 TCP listener still expects
    // the `local-credential` file, which the host no longer writes.
    ...(target.usesOwnerSocket ? {} : { localCredential: () => readLocalCredential(home, target) }),
    reconnect: { enabled: true, baseDelayMs: 1000, maxDelayMs: 15_000 },
    logger: silentLogger,
  });
  try {
    await client.connect();
  } catch {
    await client.close().catch(() => {});
    throw new Error("无法连接本地 Paseo daemon");
  }
  return {
    api: apiModule.createPaseoApi(client),
    serverId: target.serverId,
    scheduleRuns: (id) => readScheduleRuns(client, id),
    close: async () => {
      await client.close();
    },
  };
}

/** The daemon instance to talk to, and how it must be authenticated.
 *
 * Paseo 0.22 moved local clients to the owner unix socket: the daemon admits
 * that socket as `local_credential` without a password, and stopped writing
 * the `local-credential` file the TCP listener used to accept. The socket path
 * is a pure function of the Paseo home, so it survives daemon restarts. */
export interface DaemonTarget {
  /** `createHostClient` target: an owner socket path, or `host:port`. */
  connection: string;
  /** The owner socket needs no credential; the TCP listener does. */
  usesOwnerSocket: boolean;
  serverId: string | null;
  /** The lock the target was derived from; the credential reader compares against it. */
  pid: number;
  listen: string;
}

interface DaemonLock {
  pid?: number;
  listen?: string;
  serverId?: string;
  ownerEndpoint?: string;
}

const WORKER_OWNER_ENDPOINT_FILE = "worker-owner-endpoint.json";

/** Reads `paseo.pid` and picks the endpoint the daemon accepts without a password. */
export async function readDaemonTarget(home: string): Promise<DaemonTarget> {
  const lock: DaemonLock = JSON.parse(await readFile(join(home, "paseo.pid"), "utf8"));
  const pid = lock.pid;
  const listen = lock.listen;
  if (typeof pid !== "number" || !Number.isSafeInteger(pid) || typeof listen !== "string") {
    throw new Error("等待本地 Paseo daemon 监听信息");
  }
  const ownerEndpoint = lock.ownerEndpoint ?? (await readWorkerOwnerEndpoint(home, lock));
  if (typeof ownerEndpoint === "string" && ownerEndpoint.length > 0) {
    return {
      connection: ownerEndpoint,
      usesOwnerSocket: true,
      serverId: lock.serverId ?? null,
      pid,
      listen,
    };
  }
  return { connection: listen, usesOwnerSocket: false, serverId: lock.serverId ?? null, pid, listen };
}

/** The owner endpoint of a supervised worker, when a 0.21 supervisor owns it.
 *
 * An in-place upgrade keeps a 0.21 supervisor running while it respawns the
 * 0.22 worker; that supervisor publishes no owner endpoint in `paseo.pid`, so
 * the worker publishes it in `worker-owner-endpoint.json` instead. */
async function readWorkerOwnerEndpoint(home: string, lock: DaemonLock): Promise<string | null> {
  let raw: string;
  try {
    raw = await readFile(join(home, WORKER_OWNER_ENDPOINT_FILE), "utf8");
  } catch {
    return null;
  }
  let record: {
    pid?: number;
    supervisorPid?: number;
    serverId?: string;
    ownerEndpoint?: string;
    startedAt?: string;
    bootId?: string;
  };
  try {
    record = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    typeof record.pid !== "number" ||
    !Number.isSafeInteger(record.pid) ||
    typeof record.supervisorPid !== "number" ||
    !Number.isSafeInteger(record.supervisorPid) ||
    record.supervisorPid !== lock.pid ||
    record.serverId !== lock.serverId ||
    typeof record.ownerEndpoint !== "string" ||
    record.ownerEndpoint.length === 0 ||
    typeof record.startedAt !== "string" ||
    (record.bootId !== undefined && typeof record.bootId !== "string") ||
    !isWorkerRecordRunning(record.pid, record.startedAt, record.bootId)
  ) {
    return null;
  }
  return record.ownerEndpoint;
}

/** Mirrors the host's `isStampedProcessRunning`: a worker record is trusted only
 * while the worker it names is still alive in the current boot. */
function isWorkerRecordRunning(pid: number, startedAt: string, bootId?: string): boolean {
  if (!writtenDuringThisBoot(startedAt, bootId)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Mirrors the host's boot stamping: bootId disambiguates Linux VM resumes,
 * while wall-clock/uptime covers platforms without `/proc` boot ids. */
function writtenDuringThisBoot(startedAt: string, bootId?: string): boolean {
  const thisBoot = currentBootId();
  if (bootId && thisBoot) return bootId === thisBoot;
  const stamped = Date.parse(startedAt);
  if (Number.isNaN(stamped)) return false;
  return stamped >= Date.now() - uptime() * 1000 - 5_000;
}

function currentBootId(): string | null {
  try {
    return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() || null;
  } catch {
    return null;
  }
}

/** The `local-credential` file the pre-0.22 TCP listener accepted. */
async function readLocalCredential(home: string, target: DaemonTarget): Promise<string | undefined> {
  // Re-read before every reconnect: a restarted daemon invalidates the old
  // credential, and a different instance must not be joined.
  const lock: DaemonLock = JSON.parse(await readFile(join(home, "paseo.pid"), "utf8"));
  if (lock.pid !== target.pid || lock.listen !== target.listen) {
    throw new Error("本地 daemon 实例已更换");
  }
  try {
    const token = (await readFile(join(home, "local-credential"), "utf8")).trim();
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
  } catch {
    return undefined;
  }
}
