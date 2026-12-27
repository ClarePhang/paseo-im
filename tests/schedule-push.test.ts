import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { connectionSchema } from "../shared/config.ts";
import { atomicWrite } from "../server/files.ts";
import { readScheduleRuns } from "../server/daemon.ts";
import { pollSchedulePush, type SchedulePushDeps } from "../server/schedule-push.ts";

const connectionId = "00000000-0000-4000-8000-000000000001";
const agentId = "agent-1";
const route = {
  scheduleId: "schedule-1", name: "巡检", connectionId, group: "group:test-room", agentId,
  enabledAt: "2026-01-02T00:00:00.000Z",
};
const completed = {
  id: "run-1", startedAt: "2026-01-02T01:00:00.000Z", endedAt: "2026-01-02T02:00:00.000Z",
  status: "succeeded", output: "不公开正文\n<wecom-summary>处理完成，未见异常。</wecom-summary>",
};

async function fixture(context: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "paseo-im-schedule-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const configPath = join(root, "routes.json");
  await atomicWrite(configPath, [route]);
  const config = connectionSchema.parse({
    id: connectionId, channel: "wecom", name: "测试", enabled: true, revision: 0,
    policy: {}, target: null, bindings: { [route.group]: { kind: "agent", agentId } },
  });
  const sent: { id: string; chatId: string; text: string }[] = [];
  const warnings: string[] = [];
  const deps: SchedulePushDeps = {
    configPath, stateDir: join(root, "state"), connection: () => config, ready: () => true,
    runs: async (_id: string): Promise<unknown> => [completed],
    canSend: async () => true,
    sensitive: () => null,
    send: async (id: string, chatId: string, text: string) => { sent.push({ id, chatId, text }); },
    warn: (message: string) => { warnings.push(message); }, signal: new AbortController().signal,
  };
  return { deps, sent, warnings, config };
}

test("定时群推送只投递启用后完成的任务，并按运行 ID 去重", async (context) => {
  const { deps, sent, warnings } = await fixture(context);
  deps.runs = async (id) => {
    assert.equal(id, route.scheduleId);
    return [
      { ...completed, id: "old", startedAt: "2026-01-01T23:59:00.000Z" },
      { ...completed, id: "running", status: "running", endedAt: null },
      completed,
      { ...completed, id: "failed", status: "failed", output: "私有错误明细" },
    ];
  };
  await pollSchedulePush(deps);
  await pollSchedulePush(deps);
  assert.deepEqual(sent, [
    { id: connectionId, chatId: "test-room", text: "【巡检】任务已完成。\n处理完成，未见异常。" },
    { id: connectionId, chatId: "test-room", text: "【巡检】任务失败，请在 Paseo 查看运行记录。" },
  ]);
  assert.deepEqual(warnings, []);
});

test("机器人离线或群绑定已更换时不推送，恢复绑定后发送状态通知", async (context) => {
  const { deps, sent, config } = await fixture(context);
  const binding = config.bindings[route.group]!;
  deps.ready = () => false;
  await pollSchedulePush(deps);
  deps.ready = () => true;
  config.bindings[route.group] = { kind: "agent", agentId: "other-agent", sharedHistory: false };
  await pollSchedulePush(deps);
  assert.equal(sent.length, 0);
  config.bindings[route.group] = binding;
  deps.runs = async () => [{ ...completed, output: "私有原文" }];
  await pollSchedulePush(deps);
  assert.match(sent[0]!.text, /未生成可发布的摘要/);
  assert.doesNotMatch(sent[0]!.text, /私有原文/);
});

test("投递回执不确定时不重复发送", async (context) => {
  const { deps, warnings } = await fixture(context);
  let sends = 0;
  deps.send = async () => { sends += 1; throw new Error("连接中断"); };
  await pollSchedulePush(deps);
  await pollSchedulePush(deps);
  assert.equal(sends, 1);
  assert.equal(warnings.length, 1);
});

test("同一企微群的两台机器人只推送各自配置的任务", async (context) => {
  const { deps, sent, config } = await fixture(context);
  const secondConnectionId = "00000000-0000-4000-8000-000000000002";
  const secondAgentId = "agent-2";
  const second = connectionSchema.parse({
    ...config, id: secondConnectionId, bindings: { [route.group]: { kind: "agent", agentId: secondAgentId } },
  });
  await atomicWrite(deps.configPath, [route, {
    ...route, name: "第二项", scheduleId: "schedule-2", connectionId: secondConnectionId, agentId: secondAgentId,
  }]);
  deps.connection = (id?: string) => id === secondConnectionId ? second : config;
  deps.runs = async (id) => [{ ...completed, output: `<wecom-summary>${id}</wecom-summary>` }];
  await pollSchedulePush(deps);
  assert.deepEqual(sent, [
    { id: connectionId, chatId: "test-room", text: "【巡检】任务已完成。\nschedule-1" },
    { id: secondConnectionId, chatId: "test-room", text: "【第二项】任务已完成。\nschedule-2" },
  ]);
});

test("机器人暂时离线时不推进游标，恢复连接后再发送", async (context) => {
  const { deps, sent, warnings } = await fixture(context);
  deps.canSend = async () => false;
  await pollSchedulePush(deps);
  assert.equal(sent.length, 0);
  assert.deepEqual(warnings, []);

  deps.canSend = async () => true;
  await pollSchedulePush(deps);
  assert.deepEqual(sent, [
    { id: connectionId, chatId: "test-room", text: "【巡检】任务已完成。\n处理完成，未见异常。" },
  ]);
});

test("命中契约敏感模式时拦截推送并推进游标", async (context) => {
  const { deps, sent, warnings } = await fixture(context);
  deps.sensitive = (_agentId, text) => (text.includes("处理完成") ? "secret-pattern" : null);
  await pollSchedulePush(deps);
  await pollSchedulePush(deps);
  assert.equal(sent.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /敏感模式/);
});

test("定时任务记录接线：透传 runs，宿主错误与缺失接口都抛错", async () => {
  const runs = [completed];
  assert.deepEqual(await readScheduleRuns({ scheduleLogs: async () => ({ runs, error: null }) }, "schedule-1"), runs);
  await assert.rejects(readScheduleRuns({}, "schedule-1"), /宿主不支持定时任务记录/);
  await assert.rejects(
    readScheduleRuns({ scheduleLogs: async () => ({ runs: [], error: "boom" }) }, "schedule-1"),
    /无法查询定时任务记录/,
  );
});
