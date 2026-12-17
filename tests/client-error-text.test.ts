import assert from "node:assert/strict";
import { test } from "node:test";
import { imMessages, type ImTranslate } from "../client/i18n.ts";
import { cleanErrorMessage, localizedError, matchServerError, rawErrorMessage, translateErrorMessage } from "../client/error-text.ts";

function flatten(value: unknown, prefix = "", out = new Map<string, string>()): Map<string, string> {
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof entry === "string") out.set(path, entry);
    else flatten(entry, path, out);
  }
  return out;
}

function translator(locale: "en" | "zh-CN"): ImTranslate {
  const catalog = flatten((imMessages.resources as Record<string, unknown>)[locale]);
  return ((key: string, options: Record<string, string | number> = {}) => {
    const template = catalog.get(key);
    assert.ok(template, `missing translation key: ${key}`);
    return template.replace(/\{\{\s*([^},\s]+)[^}]*\}\}/g, (_match, name: string) => String(options[name] ?? `{{${name}}}`));
  }) as unknown as ImTranslate;
}

test("错误文本清洗：剥离宿主 RPC 包装与元数据后缀", () => {
  const wrapped = "Request failed: 连接不存在。 requestType=plugin.rpc.invoke.request code=handler_error";
  assert.equal(cleanErrorMessage(wrapped), "连接不存在。");
  assert.equal(rawErrorMessage({ userMessage: wrapped }), "连接不存在。");
  assert.equal(rawErrorMessage({ message: "Request failed: boom code=handler_error" }), "boom");
  assert.equal(rawErrorMessage(new Error("连接不存在。")), "连接不存在。");
  assert.equal(rawErrorMessage("plain failure"), "plain failure");
});

test("服务端错误匹配：核心 UserFacingError 与参数", () => {
  assert.deepEqual(matchServerError("连接不存在。"), { key: "connectionNotFound" });
  assert.deepEqual(matchServerError("连接不存在或渠道不匹配。"), { key: "connectionNotFoundOrMismatch" });
  assert.deepEqual(matchServerError("未实现的渠道：wecom"), { key: "channelUnsupported", params: { channel: "wecom" } });
  assert.deepEqual(matchServerError("最多支持 50 个连接。"), { key: "maxConnections", params: { max: "50" } });
  assert.deepEqual(matchServerError("缺少必填字段：App Secret"), { key: "missingField", params: { field: "App Secret" } });
  assert.deepEqual(matchServerError("设置已在其他客户端修改，请刷新后重试。"), { key: "revisionConflict" });
  assert.deepEqual(matchServerError("尚未配置消息去向：请在 Paseo → IM 中为该会话选择聊天或工作区。"), {
    key: "destinationNotConfigured",
  });
  assert.deepEqual(matchServerError("无法在该工作区创建新的 IM 会话聊天（重复返回已归档实例），请检查工作区后重试。"), {
    key: "workspaceCreateArchived",
  });
  assert.deepEqual(matchServerError("任务执行失败：provider unavailable"), {
    key: "taskFailed",
    params: { detail: "provider unavailable" },
  });
  const dup = "已存在同渠道同名的启用连接「TG」（9a1b2c3d）；同渠道同名多实例会竞速同一渠道会话，请先改名或停用原连接。";
  assert.deepEqual(matchServerError(dup), { key: "duplicateConnection", params: { name: "TG", id: "9a1b2c3d" } });
  assert.equal(matchServerError("飞书发送消息失败（错误码 230001）"), null);
});

test("错误翻译：英文/中文输出与未知错误回落", () => {
  const en = translator("en");
  const zh = translator("zh-CN");
  const wrapped = "Request failed: 连接不存在。 requestType=plugin.rpc.invoke.request code=handler_error";
  assert.equal(translateErrorMessage(en, wrapped), "Connection not found.");
  assert.equal(translateErrorMessage(zh, wrapped), "连接不存在。");
  assert.equal(
    translateErrorMessage(en, "已存在同渠道同名的启用连接「TG」（9a1b2c3d）；同渠道同名多实例会竞速同一渠道会话，请先改名或停用原连接。"),
    "An enabled connection with the same channel and name already exists: TG (9a1b2c3d). Multiple instances of one channel and name race for the same channel session; rename or disable the existing one first.",
  );
  assert.equal(translateErrorMessage(en, "缺少必填字段：App Secret"), "Missing required field: App Secret");
  assert.equal(translateErrorMessage(en, "无法连接本地 Paseo daemon：超时"), "Could not connect to the local Paseo daemon: timeout");
  assert.equal(translateErrorMessage(en, "任务执行失败：boom"), "Task failed: boom");
  assert.equal(translateErrorMessage(zh, "任务执行失败：boom"), "任务执行失败：boom");
  assert.equal(localizedError(en, { userMessage: wrapped }), "Connection not found.");
  // Unknown server messages keep the cleaned original text as fallback.
  assert.equal(
    translateErrorMessage(en, "Request failed: 飞书发送消息失败（错误码 230001） requestType=plugin.rpc.invoke.request code=handler_error"),
    "飞书发送消息失败（错误码 230001）",
  );
});
