import assert from "node:assert/strict";
import { test } from "node:test";
import type { Connection, Target } from "../shared/config.ts";
import { imSettings } from "../shared/settings.ts";
import {
  connectionDraftSnapshot,
  reconcileSavedConnection,
  stableStringify,
} from "../client/connection-state.ts";
import { applySettingsDraft, isNumericDraftDirty } from "../client/settings-diff.ts";

test("settings draft：脏字段判断与仅覆盖编辑字段的 payload", () => {
  assert.equal(isNumericDraftDirty("30", 30, 30), false);
  assert.equal(isNumericDraftDirty(" 30 ", 30, 30), false);
  assert.equal(isNumericDraftDirty("31", 30, 31), true);
  assert.equal(isNumericDraftDirty("", 30, undefined), true);
  assert.equal(isNumericDraftDirty("abc", 30, undefined), true);

  const base = imSettings.schema.parse({});
  const onlyDownload = applySettingsDraft(base, ["imageMaxDownloadMb"], { imageMaxDownloadMb: 42, imageMaxSingleMb: 99 }, base.busyMode);
  assert.equal(onlyDownload.imageMaxDownloadMb, 42);
  assert.equal(onlyDownload.imageMaxSingleMb, base.imageMaxSingleMb, "non-dirty field keeps loaded base value");
  assert.equal(onlyDownload.busyMode, base.busyMode);

  const withBusy = applySettingsDraft(base, [], {}, "steer");
  assert.equal(withBusy.busyMode, "steer");
  assert.equal(withBusy.imageMaxDownloadMb, base.imageMaxDownloadMb);
});

test("connection-state：stableStringify 与保存响应核对", () => {
  const left = { b: 1, a: { y: 2, x: [1, 2] }, skip: undefined };
  const right = { a: { x: [1, 2], y: 2 }, b: 1 };
  assert.equal(stableStringify(left), stableStringify(right));

  const saved = {
    id: "00000000-0000-4000-8000-000000000000",
    channel: "telegram",
    name: "trimmed-name",
    enabled: true,
    target: null,
    bindings: { "conv:1": { kind: "agent", agentId: "agent-a2", sharedHistory: false } },
    policy: {
      groupAdmission: "approval",
      directMessages: "operators",
      groupUsers: "operators",
      operators: ["u1"],
      invocation: "mentions",
    },
    revision: 7,
    createdAt: "2026-12-18T00:00:00.000Z",
  } as unknown as Connection;

  const reconciled = reconcileSavedConnection(saved);
  assert.equal(reconciled.name, "trimmed-name");
  assert.equal(reconciled.revision, 7);
  assert.deepEqual(reconciled.bindings, saved.bindings);
  assert.equal(
    reconciled.snapshot,
    connectionDraftSnapshot({
      name: saved.name,
      enabled: saved.enabled,
      target: saved.target,
      bindings: saved.bindings as Record<string, Target>,
      policy: saved.policy,
    }),
  );
});
