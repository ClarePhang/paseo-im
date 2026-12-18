import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSettings } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsInput, SettingsSection, SettingsSelect } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { imSettings, type ImSettings } from "../shared/settings.ts";
import { useImI18n, type LocalePreference } from "./i18n.ts";
import { useLocalePreference } from "./locale-preference.ts";
import { PushButton } from "./controls.tsx";
import { rawErrorMessage } from "./error-text.ts";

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

const IMAGE_FIELD_KEYS: readonly NumericKey[] = [
  "imageMaxDownloadMb",
  "imageMaxSingleMb",
  "imageMaxTotalMb",
  "imageMaxCount",
  "attachmentTtlHours",
];
const IMAGE_FIELDS = IMAGE_FIELD_KEYS.map((key) => NUMERIC_FIELDS.find((field) => field.key === key)!);
const FLOW_FIELDS = [NUMERIC_FIELDS.find((field) => field.key === "deferTimeoutMinutes")!];

function GlobalSettingsForm({
  theme,
  layout,
  values,
  revision,
  saving,
  saveError,
  save,
}: {
  theme: PluginSurfaceProps["theme"];
  layout: PluginSurfaceProps["layout"];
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
      setFeedback({ tone: "error", text: t("settings.saveFailed", { error: rawErrorMessage(cause) }) });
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

  const renderInputs = (fields: readonly (typeof NUMERIC_FIELDS)[number][]) =>
    fields.map((field) => (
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
    ));

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: layout.compact ? 12 : 20,
          paddingBottom: 110,
          gap: 12,
          width: "100%",
          maxWidth: 960,
          alignSelf: "center",
        }}
      >
        <SettingsSection title={t("settings.imagesTitle")}>
          <SettingsCard>{renderInputs(IMAGE_FIELDS)}</SettingsCard>
        </SettingsSection>
        <SettingsSection title={t("settings.flowTitle")}>
          <SettingsCard>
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
            {renderInputs(FLOW_FIELDS)}
          </SettingsCard>
        </SettingsSection>
      </ScrollView>
      <View
        style={
          {
            position: "sticky",
            bottom: 0,
            zIndex: 20,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
          } as any
        }
      >
        <View
          style={{
            width: "100%",
            maxWidth: 960,
            alignSelf: "center",
            paddingHorizontal: layout.compact ? 12 : 20,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <Text accessibilityLiveRegion="polite" style={{ color: feedbackColor, fontSize: 13, flexGrow: 1, minWidth: 160 }}>
            {feedbackText}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", flexShrink: 0 }}>
            <PushButton
              theme={theme}
              label={disabled ? t("common.saving") : t("common.save")}
              variant="primary"
              onPress={() => void commit()}
              disabled={!dirty || hasErrors || disabled}
              minWidth={88}
            />
            <PushButton
              theme={theme}
              label={t("settings.discard")}
              onPress={discard}
              disabled={!dirty || disabled}
              minWidth={160}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function GlobalSettingsSection({
  theme,
  layout,
}: {
  theme: PluginSurfaceProps["theme"];
  layout: PluginSurfaceProps["layout"];
}) {
  const { t } = useImI18n();
  const settings = useSettings(imSettings);
  if (settings.status !== "ready") {
    const message =
      settings.status === "loading"
        ? t("settings.loading")
        : `${t("settings.unavailable")}${settings.error ? `: ${settings.error}` : ""}`;
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
        contentContainerStyle={{
          padding: layout.compact ? 12 : 20,
          gap: 12,
          width: "100%",
          maxWidth: 960,
          alignSelf: "center",
        }}
      >
        <SettingsSection title={t("settings.title")}>
          <SettingsCard>
            <Text style={{ color: theme.colors.foregroundMuted }}>{message}</Text>
          </SettingsCard>
        </SettingsSection>
      </ScrollView>
    );
  }
  return (
    <GlobalSettingsForm
      theme={theme}
      layout={layout}
      values={settings.values}
      revision={settings.revision}
      saving={settings.saving}
      saveError={settings.saveError}
      save={settings.save}
    />
  );
}

function LanguageSection({ theme }: { theme: PluginSurfaceProps["theme"] }) {
  const { t } = useImI18n();
  const [preference, setPreference] = useLocalePreference();
  return (
    <SettingsSection title={t("language.title")}>
      <SettingsCard>
        <SettingsSelect
          label={t("language.label")}
          hint={t("language.hint")}
          value={preference}
          options={[
            { value: "auto", label: t("language.auto") },
            { value: "en", label: t("language.en") },
            { value: "zh-CN", label: t("language.zh") },
          ]}
          onValueChange={(value) => setPreference(value as LocalePreference)}
        />
      </SettingsCard>
    </SettingsSection>
  );
}

export function ImSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  return <GlobalSettingsSection theme={theme} layout={layout} />;
}

export function ImLanguageScreen({ theme, layout }: PluginSurfaceProps) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{
        padding: layout.compact ? 12 : 20,
        gap: 12,
        width: "100%",
        maxWidth: 960,
        alignSelf: "center",
      }}
    >
      <LanguageSection theme={theme} />
    </ScrollView>
  );
}
