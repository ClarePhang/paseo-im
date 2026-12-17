import { useSyncExternalStore } from "react";
import type { LocalePreference } from "./i18n.ts";

export const LOCALE_STORAGE_KEY = "paseo-im:locale";

const listeners = new Set<() => void>();
let snapshot: LocalePreference | null = null;

function isLocalePreference(value: unknown): value is LocalePreference {
  return value === "auto" || value === "en" || value === "zh-CN";
}

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function localStorage(): KeyValueStorage | undefined {
  try {
    return (globalThis as { localStorage?: KeyValueStorage }).localStorage;
  } catch {
    return undefined;
  }
}

function readPreference(): LocalePreference {
  if (snapshot !== null) return snapshot;
  try {
    const raw = localStorage()?.getItem(LOCALE_STORAGE_KEY);
    snapshot = isLocalePreference(raw) ? raw : "auto";
  } catch {
    snapshot = "auto";
  }
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLocalePreference(value: LocalePreference): void {
  snapshot = value;
  try {
    localStorage()?.setItem(LOCALE_STORAGE_KEY, value);
  } catch {
    // Device-local preference only; unavailable storage falls back to in-memory state.
  }
  for (const listener of listeners) listener();
}

export function useLocalePreference(): [LocalePreference, (value: LocalePreference) => void] {
  const value = useSyncExternalStore(
    subscribe,
    readPreference,
    () => "auto" as const,
  );
  return [value, setLocalePreference];
}
