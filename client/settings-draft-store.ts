import type { ImSettings } from "../shared/settings.ts";
import type { NumericKey } from "./settings-diff.ts";

export interface SettingsFormDraft {
  base: { values: ImSettings; revision: string };
  drafts: Record<NumericKey, string>;
  busyMode: ImSettings["busyMode"];
  conflict: boolean;
}

let current: SettingsFormDraft | null = null;

export function readSettingsFormDraft(): SettingsFormDraft | null {
  return current;
}

export function writeSettingsFormDraft(draft: SettingsFormDraft): void {
  current = draft;
}

export function clearSettingsFormDraft(): void {
  current = null;
}
