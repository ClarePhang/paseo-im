import { createHash } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import type { Connection } from "../shared/config.ts";
import { atomicWrite, readJson, sleep } from "./files.ts";

const routeSchema = z.object({
  scheduleId: z.string().min(1).max(128),
  name: z.string().min(1).max(80),
  connectionId: z.uuid(),
  group: z.string().startsWith("group:").min(7).max(400),
  agentId: z.string().min(1),
  enabledAt: z.iso.datetime(),
}).strict();

const routesSchema = z.array(routeSchema).max(100).refine((routes) =>
  new Set(routes.map(routeIdentity)).size === routes.length);
const cursorSchema = z.object({ endedAt: z.iso.datetime(), ids: z.array(z.string()) });
const runsSchema = z.array(z.object({
  id: z.string(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
  status: z.enum(["running", "succeeded", "failed"]),
  output: z.string().nullable(),
}));

type Route = z.output<typeof routeSchema>;
type Run = z.output<typeof runsSchema>[number];

export interface SchedulePushDeps {
  configPath: string;
  stateDir: string;
  connection: (id: string) => Connection | undefined;
  ready: (id: string) => boolean;
  runs: (id: string) => Promise<unknown>;
  canSend: (connectionId: string) => Promise<boolean>;
  sensitive: (agentId: string, text: string) => string | null;
  send: (connectionId: string, chatId: string, text: string) => Promise<void>;
  warn: (message: string) => void;
  signal: AbortSignal;
}

function routeIdentity(route: Route): string {
  return JSON.stringify([route.scheduleId, route.connectionId, route.group, route.agentId]);
}

function chatFor(route: Route, connection: Connection | undefined): string | undefined {
  if (!connection?.enabled || connection.channel !== "wecom") return;
  const binding = connection.bindings[route.group];
  if (binding?.kind === "agent" && binding.agentId === route.agentId) return route.group.slice("group:".length);
}

function message(name: string, run: Run): string {
  if (run.status === "failed") return `【${name}】任务失败，请在 Paseo 查看运行记录。`;
  const blocks = run.output?.matchAll(/<wecom-summary>\s*([^<>]*?)\s*<\/wecom-summary>/g);
  const summaries = blocks ? [...blocks] : [];
  const summary = summaries.length === 1
    ? summaries[0]![1]!.trim().replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ").replace(/[@`*_~!\[\]()]/g, " ").slice(0, 800)
    : "";
  return `【${name}】任务已完成。\n${summary || "未生成可发布的摘要，请在 Paseo 查看运行记录。"}`;
}

export async function pollSchedulePush(deps: SchedulePushDeps): Promise<void> {
  const routes = await readJson(deps.configPath, routesSchema.parse) ?? [];
  for (const route of routes) {
    if (deps.signal.aborted) return;
    const chatId = chatFor(route, deps.connection(route.connectionId));
    if (!chatId || !deps.ready(route.connectionId)) continue;
    try {
      const path = join(deps.stateDir, createHash("sha256").update(routeIdentity(route)).digest("hex") + ".json");
      let cursor = await readJson(path, cursorSchema.parse);
      const runs = runsSchema.parse(await deps.runs(route.scheduleId))
        .filter((run) => run.status !== "running" && run.endedAt && Date.parse(run.startedAt) >= Date.parse(route.enabledAt))
        .sort((left, right) => Date.parse(left.endedAt!) - Date.parse(right.endedAt!));
      for (const run of runs) {
        const endedAt = run.endedAt!;
        const difference = cursor ? Date.parse(endedAt) - Date.parse(cursor.endedAt) : 1;
        if (difference < 0 || (difference === 0 && cursor?.ids.includes(run.id))) continue;
        if (deps.signal.aborted || !deps.ready(route.connectionId) || chatFor(route, deps.connection(route.connectionId)) !== chatId) break;
        if (!(await deps.canSend(route.connectionId))) break;
        const text = message(route.name, run);
        const hit = deps.sensitive(route.agentId, text);
        cursor = { endedAt, ids: difference === 0 ? [...cursor!.ids, run.id] : [run.id] };
        await atomicWrite(path, cursor);
        if (hit) {
          deps.warn(`定时任务推送命中敏感模式「${hit}」，已拦截不发送。`);
          continue;
        }
        if (deps.signal.aborted || !deps.ready(route.connectionId) || chatFor(route, deps.connection(route.connectionId)) !== chatId) break;
        await deps.send(route.connectionId, chatId, text).catch(() => {
          deps.warn("一次定时任务群推送未确认送达；为避免重复，不会自动重发。");
        });
      }
    } catch {
      deps.warn("无法检查一条定时任务推送路由；下轮重试。");
    }
  }
}

export async function watchSchedulePush(deps: SchedulePushDeps): Promise<void> {
  while (!deps.signal.aborted) {
    await pollSchedulePush(deps).catch(() => deps.warn("无法读取定时任务群推送配置。"));
    if (!deps.signal.aborted) await sleep(30_000, deps.signal).catch(() => {});
  }
}
