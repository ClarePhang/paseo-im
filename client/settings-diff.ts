import type { ImSettings } from "../shared/settings.ts";

export type SettingsNumericKey = Exclude<keyof ImSettings, "busyMode">;

/** A numeric draft differs from the loaded base when it is unparsable or numerically different. */
export function isNumericDraftDirty(draft: string, base: number, parsed: number | undefined): boolean {
  return parsed === undefined ? draft.trim() !== String(base) : parsed !== base;
}

/** Build a save payload from the loaded base, overwriting only fields edited locally. */
export function applySettingsDraft(
  base: ImSettings,
  dirtyNumeric: readonly SettingsNumericKey[],
  parsed: Partial<Record<SettingsNumericKey, number>>,
  busyMode: ImSettings["busyMode"],
): ImSettings {
  const payload: ImSettings = { ...base };
  for (const key of dirtyNumeric) {
    const value = parsed[key];
    if (value !== undefined) (payload as Record<string, unknown>)[key] = value;
  }
  if (busyMode !== base.busyMode) payload.busyMode = busyMode;
  return payload;
}
