import type { PluginClientContext, PluginScreenProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
import { Icon, SettingsAction, SettingsCard, SettingsInput, SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import {
  choicesRpc,
  connectRpc,
  disconnectRpc,
  listRpc,
  pairingPollRpc,
  pairingStartRpc,
  reviewRpc,
  revokeRpc,
  saveRpc,
  testRpc,
  type Choices,
  type ConnectionView,
} from "../shared/contracts.ts";
import { CHANNEL_LIST, type ChannelSpec } from "../shared/channels.ts";
import { imSettings, type ImSettings } from "../shared/settings.ts";
import type { Connection, Policy, Target } from "../shared/config.ts";
import { RouteEditor, PolicyEditor } from "./route-editor.tsx";
import { statusText, STATUS_KEYS } from "./status.ts";
import { channelCopy, useImI18n, type ImTranslate } from "./i18n.ts";
import { PushButton } from "./controls.tsx";

const pollMs = 5_000;

interface ListResult {
  channels: { channel: string; connections: ConnectionView[] }[];
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function useConnectionList(client: Pick<PluginClientContext, "rpc">, refreshToken: number) {
  const [state, setState] = useState<{ result: ListResult | null; error: string | null; loaded: boolean }>({
    result: null,
    error: null,
    loaded: false,
  });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const next = await client.rpc(listRpc, {});
        if (alive) setState({ result: next, error: null, loaded: true });
      } catch (cause) {
        if (alive) setState((prev) => ({ result: prev.result, error: errorMessage(cause), loaded: true }));
      }
    };
    void load();
    const timer = setInterval(() => void load(), pollMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [client, refreshToken]);
  return state;
}

function statusColor(theme: PluginScreenProps["theme"], tone: "ok" | "warn" | "idle"): string {
  if (tone === "ok") return theme.colors.statusSuccess;
  if (tone === "warn") return theme.colors.statusDanger;
  return theme.colors.foregroundMuted;
}

const PAIRING_KEYS = {
  preparing: "pairing.preparing",
  pending: "pairing.pending",
  scanned: "pairing.scanned",
  ok: "pairing.ok",
  expired: "pairing.expired",
  failed: "pairing.failed",
} as const;

function pairingStatusLabel(t: ImTranslate, status: string, detail?: string | null): string {
  const key = status in PAIRING_KEYS ? PAIRING_KEYS[status as keyof typeof PAIRING_KEYS] : null;
  const base = key ? t(key) : status;
  return detail ? `${base}: ${detail}` : base;
}

function ConnectionsRow({
  theme,
  view,
  active,
  onPress,
}: {
  theme: PluginScreenProps["theme"];
  view: ConnectionView;
  active: boolean;
  onPress: () => void;
}) {
  const { t } = useImI18n();
  const status = statusText(view);
  const label = t(STATUS_KEYS[status.code]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${view.config.name}, ${label}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        paddingVertical: 12,
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: active ? theme.colors.surface1 : "transparent",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor(theme, status.tone) }} />
        <Text style={{ color: theme.colors.foreground, flex: 1 }} numberOfLines={1}>
          {view.config.name}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{label}</Text>
      </View>
    </Pressable>
  );
}

// labelAccessory renders on the web host only and is absent from the mobile host + SDK types,
// so the reveal toggle lives in a plain Pressable strip under the input (renders everywhere).
function SecureField({
  theme,
  label,
  hint,
  placeholder,
  error,
  onTextChange,
}: {
  theme: PluginScreenProps["theme"];
  label: string;
  hint?: string;
  placeholder?: string;
  error?: string | null;
  onTextChange: (text: string) => void;
}) {
  const { t } = useImI18n();
  const [revealed, setRevealed] = useState(false);
  return (
    <View>
      <SettingsInput
        label={label}
        hint={hint}
        placeholder={placeholder}
        error={error}
        secureTextEntry={!revealed}
        onChangeText={onTextChange}
      />
      <Pressable
        onPress={() => setRevealed((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={revealed ? t("common.hidePassword", { label }) : t("common.showPassword", { label })}
        hitSlop={6}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignSelf: "flex-end",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          minHeight: 44,
          paddingHorizontal: 8,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Icon name={revealed ? "eye-off" : "eye"} size={14} color={theme.colors.foregroundMuted} />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          {revealed ? t("common.hide") : t("common.showPlaintext")}
        </Text>
      </Pressable>
    </View>
  );
}

function ConnectForm({
  theme,
  spec,
  client,
  onDone,
}: {
  theme: PluginScreenProps["theme"];
  spec: ChannelSpec;
  client: Pick<PluginClientContext, "rpc">;
  onDone: (id: string) => void;
}) {
  const { t, locale } = useImI18n();
  const copy = channelCopy(locale, spec.id);
  const [name, setName] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 扫码配对渠道（微信/WhatsApp/企微可选）：服务端 pairingStart 不带 connectionId
  // 时会自动创建连接并在配对成功后激活，避免「凭据只能由配对产生」的鸡生蛋死锁。
  const [pairAttempt, setPairAttempt] = useState<string | null>(null);
  const [pairQr, setPairQr] = useState<string | null>(null);
  const [pairStatus, setPairStatus] = useState<{ status: string; detail?: string | null } | null>(null);
  const manual = spec.fields.length > 0;

  const updateField = (key: string, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const startPairing = async () => {
    setError(null);
    setPairQr(null);
    setPairStatus({ status: "preparing" });
    try {
      const result = await client.rpc(pairingStartRpc, { channel: spec.id });
      setPairAttempt(result.attemptId);
      setPairStatus({ status: "pending" });
    } catch (cause) {
      setPairStatus(null);
      setError(errorMessage(cause));
    }
  };

  useEffect(() => {
    if (!pairAttempt) return;
    let alive = true;
    const poll = async () => {
      try {
        const result = await client.rpc(pairingPollRpc, { attemptId: pairAttempt });
        if (!alive) return;
        setPairQr(result.qrDataUrl ?? null);
        setPairStatus({ status: result.status, detail: result.detail });
        if (result.status === "ok") {
          setPairAttempt(null);
          if (result.connectionId) onDone(result.connectionId);
        } else if (result.status === "expired" || result.status === "failed") {
          setPairAttempt(null);
        }
      } catch (cause) {
        if (alive) setError(errorMessage(cause));
        setPairAttempt(null);
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [pairAttempt, client, onDone]);

  const submit = async () => {
    const missing = spec.fields.filter((field) => field.required && !(fields[field.key] ?? "").trim());
    if (missing.length > 0) {
      const nextErrors: Record<string, string> = {};
      for (const field of missing) nextErrors[field.key] = t("common.requiredField");
      setFieldErrors(nextErrors);
      setError(null);
      return;
    }
    setFieldErrors({});
    setBusy(true);
    setError(null);
    try {
      const result = await client.rpc(connectRpc, {
        channel: spec.id,
        name: name.trim() || t("connect.defaultName", { channel: copy.title }),
        fields,
      });
      onDone(result.id);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection title={t("connect.sectionTitle", { channel: copy.title })}>
      <SettingsCard>
        {manual ? (
          <SettingsInput
            label={t("connect.name")}
            placeholder={t("connect.namePlaceholder", { channel: copy.title })}
            onChangeText={setName}
          />
        ) : null}
        {spec.fields.map((field) => {
          const fieldCopy = copy.fields[field.key] ?? { label: field.label, placeholder: field.placeholder ?? "" };
          const label = field.required ? t("common.requiredLabel", { label: fieldCopy.label }) : fieldCopy.label;
          const placeholder = fieldCopy.placeholder || undefined;
          return field.secure ? (
            <SecureField
              key={field.key}
              theme={theme}
              label={label}
              hint={field.help}
              placeholder={placeholder}
              error={fieldErrors[field.key] ?? null}
              onTextChange={(value) => updateField(field.key, value)}
            />
          ) : (
            <SettingsInput
              key={field.key}
              label={label}
              hint={field.help}
              placeholder={placeholder}
              error={fieldErrors[field.key] ?? null}
              onChangeText={(value) => updateField(field.key, value)}
            />
          );
        })}
        {manual ? (
          <SettingsAction
            label={t("connect.actionLabel")}
            actionLabel={busy ? t("connect.connecting") : t("connect.connect")}
            disabled={busy}
            onPress={() => void submit()}
          />
        ) : null}
        {spec.pairing ? (
          pairAttempt ? (
            <>
              {pairQr ? (
                <Image
                  source={{ uri: pairQr }}
                  accessible
                  accessibilityLabel={t("pairing.qrAlt")}
                  style={{ width: 220, height: 220, alignSelf: "center", margin: 12 }}
                />
              ) : null}
              <SettingsRow label={t("connect.pairingStatus")} hint={t("connect.pairingHint")}>
                <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foreground }}>
                  {pairStatus ? pairingStatusLabel(t, pairStatus.status, pairStatus.detail) : t("pairing.preparing")}
                </Text>
              </SettingsRow>
              <SettingsAction
                label={t("connect.repair")}
                actionLabel={t("connect.repair")}
                onPress={() => {
                  setPairAttempt(null);
                  void startPairing();
                }}
              />
            </>
          ) : (
            <SettingsAction
              label={t("connect.pairing")}
              actionLabel={t("connect.pairingStart")}
              onPress={() => void startPairing()}
            />
          )
        ) : null}
      </SettingsCard>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusDanger, marginTop: 8 }}>
          {error}
        </Text>
      ) : null}
    </SettingsSection>
  );
}

function PairingPanel({
  theme,
  spec,
  client,
  connectionId,
  onRefresh,
}: {
  theme: PluginScreenProps["theme"];
  spec: ChannelSpec;
  client: Pick<PluginClientContext, "rpc">;
  connectionId: string;
  onRefresh: () => void;
}) {
  const { t, locale } = useImI18n();
  const copy = channelCopy(locale, spec.id);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [status, setStatus] = useState<{ status: string; detail?: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setError(null);
    setStatus({ status: "pending" });
    try {
      const result = await client.rpc(pairingStartRpc, { channel: spec.id, connectionId });
      setAttemptId(result.attemptId);
    } catch (cause) {
      setStatus(null);
      setError(errorMessage(cause));
    }
  };

  useEffect(() => {
    if (!attemptId) return;
    let alive = true;
    const poll = async () => {
      try {
        const result = await client.rpc(pairingPollRpc, { attemptId });
        if (!alive) return;
        setQr(result.qrDataUrl ?? null);
        setStatus({ status: result.status, detail: result.detail });
        if (result.status === "ok" || result.status === "expired" || result.status === "failed") {
          setAttemptId(null);
          if (result.status === "ok") onRefresh();
        }
      } catch (cause) {
        if (alive) setError(errorMessage(cause));
        setAttemptId(null);
      }
    };
    const timer = setInterval(() => void poll(), 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [attemptId, client, onRefresh]);

  const statusTextValue = status
    ? pairingStatusLabel(t, status.status, status.detail)
    : attemptId
      ? t("pairing.pending")
      : t("pairing.notStarted");

  return (
    <SettingsSection title={t("pairing.sectionTitle")}>
      <SettingsCard>
        <SettingsRow label={t("pairing.status")} hint={copy.hint}>
          <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foreground }}>
            {statusTextValue}
          </Text>
        </SettingsRow>
        {qr ? (
          <Image
            source={{ uri: qr }}
            accessible
            accessibilityLabel={t("pairing.qrAlt")}
            style={{ width: 220, height: 220, alignSelf: "center", margin: 12 }}
          />
        ) : null}
        <SettingsAction
          label={t("pairing.action")}
          actionLabel={attemptId ? t("pairing.repair") : t("pairing.start")}
          onPress={() => void start()}
        />
      </SettingsCard>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusDanger, marginTop: 8 }}>
          {error}
        </Text>
      ) : null}
    </SettingsSection>
  );
}

type ConfirmState = {
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
};

function ConnectionDetail({
  theme,
  client,
  view,
  choices,
  choicesError,
  onRetryChoices,
  onRefresh,
  onBack,
  compact,
}: {
  theme: PluginScreenProps["theme"];
  client: Pick<PluginClientContext, "rpc">;
  view: ConnectionView;
  choices: Choices | null;
  choicesError: string | null;
  onRetryChoices: () => void;
  onRefresh: () => void;
  onBack: () => void;
  compact: boolean;
}) {
  const { t, locale } = useImI18n();
  const config = view.config;
  const [name, setName] = useState(config.name);
  const [enabled, setEnabled] = useState(config.enabled);
  const [target, setTarget] = useState<Target | null>(config.target);
  const [bindings, setBindings] = useState<Record<string, Target>>(config.bindings as Record<string, Target>);
  const [policy, setPolicy] = useState<Policy>(config.policy);
  const [scope, setScope] = useState("default");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmState | null>(null);
  const [nameResetKey, setNameResetKey] = useState(0);
  const spec = CHANNEL_LIST.find((entry) => entry.id === config.channel)!;
  const copy = channelCopy(locale, spec.id);
  const status = statusText(view);

  const snapshot = (nextName: string, nextEnabled: boolean, nextTarget: Target | null, nextBindings: Record<string, Target>, nextPolicy: Policy) =>
    stableStringify({ name: nextName, enabled: nextEnabled, target: nextTarget, bindings: nextBindings, policy: nextPolicy });
  const [baseline, setBaseline] = useState(() =>
    snapshot(config.name, config.enabled, config.target, config.bindings as Record<string, Target>, config.policy),
  );
  const currentSnapshot = snapshot(name, enabled, target, bindings, policy);
  const dirty = currentSnapshot !== baseline;

  const discard = () => {
    setName(config.name);
    setEnabled(config.enabled);
    setTarget(config.target);
    setBindings(config.bindings as Record<string, Target>);
    setPolicy(config.policy);
    setScope("default");
    setBaseline(snapshot(config.name, config.enabled, config.target, config.bindings as Record<string, Target>, config.policy));
    setNameResetKey((key) => key + 1);
    setFeedback(null);
    setPendingConfirm(null);
  };

  const requestBack = () => {
    if (dirty) {
      setPendingConfirm({
        message: t("detail.confirmLeave"),
        confirmLabel: t("detail.leaveDiscard"),
        onConfirm: onBack,
      });
    } else {
      onBack();
    }
  };

  const save = async () => {
    setBusyAction("save");
    setFeedback(null);
    try {
      const nextSnapshot = currentSnapshot;
      await client.rpc(saveRpc, { id: config.id, revision: config.revision, name, enabled, target, bindings, policy });
      setBaseline(nextSnapshot);
      setFeedback({ tone: "ok", text: t("detail.saved") });
      onRefresh();
    } catch (cause) {
      setFeedback({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusyAction(null);
    }
  };

  const removeConnection = async () => {
    setBusyAction("delete");
    setFeedback(null);
    try {
      await client.rpc(disconnectRpc, { id: config.id });
      onRefresh();
      onBack();
    } catch (cause) {
      setFeedback({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusyAction(null);
    }
  };

  const test = async () => {
    setBusyAction("test");
    setFeedback(null);
    try {
      const result = await client.rpc(testRpc, { id: config.id });
      setFeedback(
        result.ok
          ? { tone: "ok", text: t("detail.testPassed") }
          : { tone: "error", text: t("detail.testFailed", { detail: result.detail ?? t("common.unknownReason") }) },
      );
    } catch (cause) {
      setFeedback({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusyAction(null);
    }
  };

  const reviewGroup = async (chatId: string, approve: boolean) => {
    setBusyAction(`${approve ? "approve" : "reject"}:${chatId}`);
    setFeedback(null);
    try {
      await client.rpc(reviewRpc, { id: config.id, chatId, approve });
      onRefresh();
    } catch (cause) {
      setFeedback({
        tone: "error",
        text: t("common.actionFailed", {
          action: approve ? t("common.approve") : t("common.reject"),
          error: errorMessage(cause),
        }),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const revokeGroup = async (chatId: string) => {
    setBusyAction(`revoke:${chatId}`);
    setFeedback(null);
    try {
      await client.rpc(revokeRpc, { id: config.id, chatId });
      onRefresh();
    } catch (cause) {
      setFeedback({
        tone: "error",
        text: t("common.actionFailed", { action: t("common.remove"), error: errorMessage(cause) }),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const currentTarget = scope === "default" ? target : bindings[scope] ?? null;
  const scopeOptions = [
    { value: "default", label: t("detail.defaultScope") },
    ...view.conversations.map((conversation) => ({ value: conversation.key, label: conversation.title ?? conversation.key })),
  ];
  const busy = busyAction !== null;
  const feedbackText = feedback?.text ?? (dirty ? t("detail.unsaved") : "");
  const feedbackColor =
    feedback?.tone === "error"
      ? theme.colors.statusDanger
      : feedback?.tone === "ok"
        ? theme.colors.statusSuccess
        : theme.colors.foregroundMuted;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: compact ? 12 : 20, gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          onPress={requestBack}
          hitSlop={6}
          style={({ pressed }) => ({
            alignSelf: "flex-start",
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 4,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: theme.colors.accent }}>{t("common.backToChannel", { channel: copy.title })}</Text>
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: statusColor(theme, status.tone) }} />
          <Text accessibilityRole="header" style={{ color: theme.colors.foreground, fontSize: 18, fontWeight: 600, flexShrink: 1 }} numberOfLines={2}>
            {config.name}
          </Text>
          <Text style={{ color: theme.colors.foregroundMuted }}>{t(STATUS_KEYS[status.code])}</Text>
        </View>
        {view.lastError ? (
          <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusDanger }}>
            {view.lastError}
          </Text>
        ) : null}

        <SettingsSection title={t("detail.connection")}>
          <SettingsCard>
            <SettingsInput
              key={`name-${nameResetKey}`}
              label={t("detail.name")}
              initialValue={config.name}
              onChangeText={setName}
            />
            <SettingsSwitch label={t("detail.receiveMessages")} value={enabled} onValueChange={setEnabled} />
            <SettingsAction
              label={t("detail.test")}
              actionLabel={busyAction === "test" ? t("common.loading") : t("detail.testConnection")}
              disabled={busy}
              onPress={() => void test()}
            />
            <SettingsAction
              label={t("detail.remove")}
              actionLabel={t("detail.deleteConnection")}
              disabled={busy}
              onPress={() =>
                setPendingConfirm({
                  message: t("detail.confirmDelete", { name: config.name }),
                  confirmLabel: t("detail.deleteConnection"),
                  danger: true,
                  onConfirm: removeConnection,
                })
              }
            />
          </SettingsCard>
        </SettingsSection>

        {spec.pairing ? (
          <PairingPanel theme={theme} spec={spec} client={client} connectionId={config.id} onRefresh={onRefresh} />
        ) : null}

        <SettingsSection title={t("detail.destination")}>
          <SettingsCard>
            <SettingsSelect
              label={t("detail.scope")}
              value={scope}
              options={scopeOptions}
              onValueChange={(value) => setScope(value)}
            />
            {choicesError ? (
              <View style={{ gap: 8, paddingVertical: 8 }}>
                <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusDanger }}>
                  {t("channel.choicesError", { error: choicesError })}
                </Text>
                <View style={{ flexDirection: "row" }}>
                  <PushButton theme={theme} label={t("common.retry")} onPress={onRetryChoices} />
                </View>
              </View>
            ) : null}
            {!choices && !choicesError ? (
              <Text style={{ color: theme.colors.foregroundMuted, paddingVertical: 8 }}>{t("channel.choicesLoading")}</Text>
            ) : null}
            <RouteEditor
              theme={theme}
              choices={choices}
              target={currentTarget}
              onChange={(next) => {
                if (scope === "default") setTarget(next);
                else if (next) setBindings((current) => ({ ...current, [scope]: next }));
                else
                  setBindings((current) => {
                    const { [scope]: _removed, ...rest } = current;
                    return rest;
                  });
              }}
            />
          </SettingsCard>
        </SettingsSection>

        <SettingsSection title={t("detail.policy")}>
          <PolicyEditor policy={policy} onChange={setPolicy} />
        </SettingsSection>

        {view.pendingGroups.length ? (
          <SettingsSection title={t("detail.pendingGroups")}>
            <SettingsCard>
              {view.pendingGroups.map((group) => (
                <SettingsRow key={group.id} label={group.title ?? group.id}>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <SettingsAction
                      label={t("common.approve")}
                      actionLabel={t("common.approve")}
                      disabled={busy}
                      onPress={() => void reviewGroup(group.id, true)}
                    />
                    <SettingsAction
                      label={t("common.reject")}
                      actionLabel={t("common.reject")}
                      disabled={busy}
                      onPress={() => void reviewGroup(group.id, false)}
                    />
                  </View>
                </SettingsRow>
              ))}
            </SettingsCard>
          </SettingsSection>
        ) : null}

        {view.groups.length ? (
          <SettingsSection title={t("detail.joinedGroups")}>
            <SettingsCard>
              {view.groups.map((group) => (
                <SettingsRow key={group.id} label={group.title ?? group.id}>
                  <SettingsAction
                    label={t("common.remove")}
                    actionLabel={t("common.remove")}
                    disabled={busy}
                    onPress={() =>
                      setPendingConfirm({
                        message: t("detail.confirmRevoke", { name: group.title ?? group.id }),
                        confirmLabel: t("common.remove"),
                        danger: true,
                        onConfirm: () => revokeGroup(group.id),
                      })
                    }
                  />
                </SettingsRow>
              ))}
            </SettingsCard>
          </SettingsSection>
        ) : null}

        {view.conversations.length ? (
          <SettingsSection title={t("detail.linkedConversations")}>
            <SettingsCard>
              {view.conversations.map((conversation) => (
                <SettingsRow
                  key={conversation.key}
                  label={conversation.title ?? conversation.key}
                  hint={conversation.agentId ?? undefined}
                >
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
                    {conversation.key}
                  </Text>
                </SettingsRow>
              ))}
            </SettingsCard>
          </SettingsSection>
        ) : null}
      </ScrollView>

      <View
        style={{
          borderTopWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface0,
          padding: compact ? 10 : 12,
          gap: 8,
        }}
      >
        {pendingConfirm ? (
          <>
            <Text style={{ color: theme.colors.foreground }}>{pendingConfirm.message}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <PushButton
                theme={theme}
                label={t("common.cancel")}
                onPress={() => setPendingConfirm(null)}
                disabled={busy}
              />
              <PushButton
                theme={theme}
                label={pendingConfirm.confirmLabel}
                variant={pendingConfirm.danger ? "danger" : "primary"}
                onPress={() => {
                  const action = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  void action();
                }}
                disabled={busy}
              />
            </View>
          </>
        ) : (
          <>
            <Text accessibilityLiveRegion="polite" style={{ color: feedbackColor, fontSize: 13 }}>
              {feedbackText}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <PushButton
                theme={theme}
                label={busyAction === "save" ? t("detail.saving") : t("detail.save")}
                variant="primary"
                onPress={() => void save()}
                disabled={!dirty || busy}
              />
              <PushButton
                theme={theme}
                label={t("detail.discard")}
                onPress={discard}
                disabled={!dirty || busy}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const NUMERIC_FIELDS = [
  {
    key: "imageMaxDownloadMb",
    min: 1,
    max: 200,
    integer: false,
    labelKey: "settings.imageMaxDownloadMb",
    hintKey: "settings.imageMaxDownloadMbHint",
  },
  {
    key: "imageMaxSingleMb",
    min: 1,
    max: 20,
    integer: false,
    labelKey: "settings.imageMaxSingleMb",
    hintKey: "settings.imageMaxSingleMbHint",
  },
  {
    key: "imageMaxTotalMb",
    min: 1,
    max: 100,
    integer: false,
    labelKey: "settings.imageMaxTotalMb",
    hintKey: "settings.imageMaxTotalMbHint",
  },
  {
    key: "imageMaxCount",
    min: 1,
    max: 20,
    integer: true,
    labelKey: "settings.imageMaxCount",
    hintKey: "settings.imageMaxCountHint",
  },
  {
    key: "attachmentTtlHours",
    min: -1,
    max: 8760,
    integer: false,
    labelKey: "settings.attachmentTtlHours",
    hintKey: "settings.attachmentTtlHoursHint",
  },
  {
    key: "deferTimeoutMinutes",
    min: 5,
    max: 720,
    integer: true,
    labelKey: "settings.deferTimeoutMinutes",
    hintKey: "settings.deferTimeoutMinutesHint",
  },
] as const;

type NumericKey = (typeof NUMERIC_FIELDS)[number]["key"];

function GlobalSettingsForm({
  theme,
  values,
  revision,
  saving,
  saveError,
  save,
}: {
  theme: PluginScreenProps["theme"];
  values: ImSettings;
  revision: string;
  saving: boolean;
  saveError: string | null;
  save: (values: ImSettings, revision: string) => Promise<boolean>;
}) {
  const { t } = useImI18n();
  const draftsFromValues = () =>
    Object.fromEntries(NUMERIC_FIELDS.map((field) => [field.key, String(values[field.key])])) as Record<NumericKey, string>;
  const [drafts, setDrafts] = useState<Record<NumericKey, string>>(draftsFromValues);
  const [busyMode, setBusyMode] = useState<"queue" | "steer">(values.busyMode);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  const errors: Partial<Record<NumericKey, string>> = {};
  const parsed: Partial<Record<NumericKey, number>> = {};
  for (const field of NUMERIC_FIELDS) {
    const raw = drafts[field.key].trim();
    if (!raw) {
      errors[field.key] = t("settings.invalidNumber");
      continue;
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      errors[field.key] = t("settings.invalidNumber");
      continue;
    }
    if (field.integer && !Number.isInteger(num)) {
      errors[field.key] = t("settings.notInteger");
      continue;
    }
    if (num < field.min || num > field.max) {
      errors[field.key] = t("settings.outOfRange", { min: field.min, max: field.max });
      continue;
    }
    parsed[field.key] = num;
  }
  const hasErrors = Object.keys(errors).length > 0;
  const dirty =
    busyMode !== values.busyMode ||
    NUMERIC_FIELDS.some((field) => {
      const value = parsed[field.key];
      return value === undefined ? drafts[field.key].trim() !== String(values[field.key]) : value !== values[field.key];
    });
  const disabled = saving || submitting;
  const feedbackText = feedback?.text ?? (dirty ? t("settings.unsaved") : "");
  const feedbackColor =
    feedback?.tone === "error"
      ? theme.colors.statusDanger
      : feedback?.tone === "ok"
        ? theme.colors.statusSuccess
        : theme.colors.foregroundMuted;

  const commit = async () => {
    if (hasErrors || !dirty) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = { ...values, busyMode };
      for (const field of NUMERIC_FIELDS) payload[field.key] = parsed[field.key];
      const ok = await save(payload as unknown as ImSettings, revision);
      if (ok) setFeedback({ tone: "ok", text: t("settings.saved") });
      else {
        setFeedback({
          tone: "error",
          text: t("settings.saveFailed", { error: saveError ?? t("common.unknownReason") }),
        });
      }
    } catch (cause) {
      setFeedback({ tone: "error", text: t("settings.saveFailed", { error: errorMessage(cause) }) });
    } finally {
      setSubmitting(false);
    }
  };

  const discard = () => {
    setDrafts(draftsFromValues());
    setBusyMode(values.busyMode);
    setResetKey((key) => key + 1);
    setFeedback(null);
  };

  return (
    <SettingsSection title={t("settings.title")}>
      <SettingsCard>
        {NUMERIC_FIELDS.map((field) => (
          <SettingsInput
            key={`${field.key}-${resetKey}`}
            label={t(field.labelKey)}
            hint={t(field.hintKey)}
            error={errors[field.key] ?? null}
            initialValue={String(values[field.key])}
            disabled={disabled}
            onChangeText={(text) => {
              setDrafts((current) => ({ ...current, [field.key]: text }));
              if (feedback) setFeedback(null);
            }}
          />
        ))}
        <SettingsSelect
          label={t("settings.busyBehavior")}
          hint={t("settings.busyBehaviorHint")}
          value={busyMode}
          disabled={disabled}
          options={[
            { value: "queue", label: t("settings.busyQueue") },
            { value: "steer", label: t("settings.busySteer") },
          ]}
          onValueChange={(value) => {
            setBusyMode(value as "queue" | "steer");
            if (feedback) setFeedback(null);
          }}
        />
        <View style={{ paddingVertical: 8, gap: 8 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: feedbackColor, fontSize: 13 }}>
            {feedbackText}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <PushButton
              theme={theme}
              label={disabled ? t("common.saving") : t("common.save")}
              variant="primary"
              onPress={() => void commit()}
              disabled={!dirty || hasErrors || disabled}
            />
            <PushButton
              theme={theme}
              label={t("settings.discard")}
              onPress={discard}
              disabled={!dirty || disabled}
            />
          </View>
        </View>
      </SettingsCard>
    </SettingsSection>
  );
}

function GlobalSettingsSection({ theme }: { theme: PluginScreenProps["theme"] }) {
  const { t } = useImI18n();
  const settings = useSettings(imSettings);
  if (settings.status !== "ready") {
    const message =
      settings.status === "loading"
        ? t("settings.loading")
        : `${t("settings.unavailable")}${settings.error ? `: ${settings.error}` : ""}`;
    return (
      <SettingsSection title={t("settings.title")}>
        <SettingsCard>
          <Text style={{ color: theme.colors.foregroundMuted }}>{message}</Text>
        </SettingsCard>
      </SettingsSection>
    );
  }
  return (
    <GlobalSettingsForm
      theme={theme}
      values={settings.values}
      revision={settings.revision}
      saving={settings.saving}
      saveError={settings.saveError}
      save={settings.save}
    />
  );
}

export function ImScreen({ theme, layout, client }: PluginScreenProps & { client: PluginClientContext }) {
  const { t, locale } = useImI18n();
  const [refreshToken, setRefreshToken] = useState(0);
  const list = useConnectionList(client, refreshToken);
  const [selection, setSelection] = useState<{ channel: string; connectionId: string } | null>(null);
  const [openChannel, setOpenChannel] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [choicesError, setChoicesError] = useState<string | null>(null);

  const loadChoices = () => {
    setChoicesError(null);
    void client
      .rpc(choicesRpc, {})
      .then(setChoices)
      .catch((cause) => setChoicesError(errorMessage(cause)));
  };

  useEffect(() => {
    loadChoices();
  }, [client]);

  const refresh = () => setRefreshToken((token) => token + 1);
  const compact = layout.compact;

  const selected = useMemo(() => {
    if (!selection || !list.result) return null;
    const channel = list.result.channels.find((entry) => entry.channel === selection.channel);
    return channel?.connections.find((view) => view.config.id === selection.connectionId) ?? null;
  }, [selection, list.result]);

  if (selected) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <ConnectionDetail
          theme={theme}
          client={client}
          view={selected}
          choices={choices}
          choicesError={choicesError}
          onRetryChoices={loadChoices}
          onRefresh={refresh}
          onBack={() => setSelection(null)}
          compact={compact}
        />
      </View>
    );
  }

  if (openChannel) {
    const spec = CHANNEL_LIST.find((entry) => entry.id === openChannel)!;
    const copy = channelCopy(locale, spec.id);
    const connections = list.result?.channels.find((entry) => entry.channel === openChannel)?.connections ?? [];
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
        contentContainerStyle={{ padding: compact ? 12 : 20, gap: 12 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          onPress={() => setOpenChannel(null)}
          hitSlop={6}
          style={({ pressed }) => ({
            alignSelf: "flex-start",
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 4,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: theme.colors.accent }}>{t("common.backToChannels")}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ color: theme.colors.foreground, fontSize: 18 }}>
          {copy.title}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted }}>{copy.hint}</Text>
        {list.error ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusDanger, flexShrink: 1 }}>
              {t("channel.listError", { error: list.error })}
            </Text>
            <PushButton theme={theme} label={t("common.retry")} onPress={refresh} />
          </View>
        ) : null}
        {!list.loaded && !list.error ? (
          <Text style={{ color: theme.colors.foregroundMuted }}>{t("channel.listLoading")}</Text>
        ) : null}
        {connections.length ? (
          <SettingsCard>
            {connections.map((view) => (
              <ConnectionsRow
                key={view.config.id}
                theme={theme}
                view={view}
                active={false}
                onPress={() => setSelection({ channel: openChannel, connectionId: view.config.id })}
              />
            ))}
          </SettingsCard>
        ) : null}
        <ConnectForm
          theme={theme}
          spec={spec}
          client={client}
          onDone={(id) => {
            refresh();
            setSelection({ channel: openChannel, connectionId: id });
          }}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{ padding: compact ? 12 : 20, gap: 12 }}
    >
      <Text accessibilityRole="header" style={{ color: theme.colors.foreground, fontSize: 20, fontWeight: 600 }}>
        {t("nav.pageTitle")}
      </Text>
      <Text style={{ color: theme.colors.foregroundMuted }}>{t("nav.pageSubtitle")}</Text>
      {list.error ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusDanger, flexShrink: 1 }}>
            {t("channel.listError", { error: list.error })}
          </Text>
          <PushButton theme={theme} label={t("common.retry")} onPress={refresh} />
        </View>
      ) : null}
      {!list.loaded && !list.error ? (
        <Text style={{ color: theme.colors.foregroundMuted }}>{t("channel.listLoading")}</Text>
      ) : null}
      {list.result ? (
        <SettingsCard>
          {CHANNEL_LIST.map((spec) => {
            const connections = list.result?.channels.find((entry) => entry.channel === spec.id)?.connections ?? [];
            const activeCount = connections.filter((view) => view.running).length;
            const copy = channelCopy(locale, spec.id);
            const statusLabel = connections.length
              ? t("channel.online", { online: activeCount, total: connections.length })
              : t("channel.notConnected");
            return (
              <Pressable
                key={spec.id}
                accessibilityRole="button"
                accessibilityLabel={t("channel.rowLabel", { channel: copy.title, status: statusLabel })}
                onPress={() => setOpenChannel(spec.id)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 12,
                  minHeight: 44,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Icon name={spec.icon} size={18} color={theme.colors.foregroundMuted} />
                <Text style={{ color: theme.colors.foreground, flex: 1 }} numberOfLines={1}>
                  {copy.title}
                </Text>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{statusLabel}</Text>
                <Text style={{ color: theme.colors.foregroundMuted }}>›</Text>
              </Pressable>
            );
          })}
        </SettingsCard>
      ) : null}
      <GlobalSettingsSection theme={theme} />
    </ScrollView>
  );
}
