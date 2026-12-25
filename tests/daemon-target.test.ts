import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDaemonTarget } from "../server/daemon.ts";

/** A Paseo home holding only the files the daemon writes about itself. */
async function fakeHome(lock: unknown, workerRecord?: unknown): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), "paseo-im-daemon-target-"));
  await writeFile(join(home, "paseo.pid"), JSON.stringify(lock));
  if (workerRecord !== undefined) {
    await writeFile(join(home, "worker-owner-endpoint.json"), JSON.stringify(workerRecord));
  }
  return home;
}

async function withHome<T>(home: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

test("0.22 守护进程：优先使用 owner socket（无需凭据）", async () => {
  const home = await fakeHome({
    pid: 4242,
    listen: "0.0.0.0:6767",
    serverId: "server-alpha",
    ownerEndpoint: "/tmp/paseo-test/owner-abc.sock",
  });
  await withHome(home, async () => {
    const target = await readDaemonTarget(home);
    assert.equal(target.connection, "/tmp/paseo-test/owner-abc.sock");
    assert.equal(target.usesOwnerSocket, true);
    assert.equal(target.serverId, "server-alpha");
  });
});

test("0.21 守护进程：无 owner endpoint 时回退到 TCP 监听地址", async () => {
  const home = await fakeHome({ pid: 4242, listen: "127.0.0.1:6767", serverId: "server-alpha" });
  await withHome(home, async () => {
    const target = await readDaemonTarget(home);
    assert.equal(target.connection, "127.0.0.1:6767");
    assert.equal(target.usesOwnerSocket, false);
  });
});

test("原地升级：supervisor 未发布 owner endpoint 时读 worker 记录", async () => {
  const home = await fakeHome(
    { pid: 100, listen: "127.0.0.1:6767", serverId: "server-alpha" },
    { pid: 200, supervisorPid: 100, serverId: "server-alpha", ownerEndpoint: "/tmp/paseo-test/owner-worker.sock" },
  );
  await withHome(home, async () => {
    const target = await readDaemonTarget(home);
    assert.equal(target.connection, "/tmp/paseo-test/owner-worker.sock");
    assert.equal(target.usesOwnerSocket, true);
  });
});

test("原地升级：worker 记录与当前实例不匹配时忽略", async () => {
  const stale = await fakeHome(
    { pid: 100, listen: "127.0.0.1:6767", serverId: "server-alpha" },
    { pid: 200, supervisorPid: 999, serverId: "server-beta", ownerEndpoint: "/tmp/paseo-test/owner-stale.sock" },
  );
  await withHome(stale, async () => {
    const target = await readDaemonTarget(stale);
    assert.equal(target.connection, "127.0.0.1:6767");
    assert.equal(target.usesOwnerSocket, false);
  });

  const otherServer = await fakeHome(
    { pid: 100, listen: "127.0.0.1:6767", serverId: "server-alpha" },
    { pid: 200, supervisorPid: 100, serverId: "server-beta", ownerEndpoint: "/tmp/paseo-test/owner-stale.sock" },
  );
  await withHome(otherServer, async () => {
    const target = await readDaemonTarget(otherServer);
    assert.equal(target.connection, "127.0.0.1:6767");
    assert.equal(target.usesOwnerSocket, false);
  });
});

test("损坏的锁文件与 worker 记录不导致崩溃", async () => {
  const home = await mkdtemp(join(tmpdir(), "paseo-im-daemon-target-"));
  await writeFile(join(home, "paseo.pid"), JSON.stringify({ pid: 1 }));
  await writeFile(join(home, "worker-owner-endpoint.json"), "{ not json");
  await withHome(home, async () => {
    await assert.rejects(readDaemonTarget(home), /等待本地 Paseo daemon 监听信息/);
  });
});
