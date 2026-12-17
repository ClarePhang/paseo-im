import type { Connection } from "../shared/config.ts";

export type ConnectionStatus = "paused" | "attention" | "pendingGroups" | "noDestination" | "connecting" | "ready";

/** i18n message keys for each connection status code. */
export const STATUS_KEYS = {
  paused: "status.paused",
  attention: "status.attention",
  pendingGroups: "status.pendingGroups",
  noDestination: "status.noDestination",
  connecting: "status.connecting",
  ready: "status.ready",
} as const;

export function statusText(connection: {
  config: Connection;
  running: boolean;
  lastError: string | null;
  ready: boolean;
  pendingGroups: unknown[];
}): { code: ConnectionStatus; tone: "ok" | "warn" | "idle" } {
  if (!connection.config.enabled) return { code: "paused", tone: "idle" };
  if (connection.lastError) return { code: "attention", tone: "warn" };
  if (connection.pendingGroups.length > 0) return { code: "pendingGroups", tone: "warn" };
  if (!connection.config.target && Object.keys(connection.config.bindings).length === 0) {
    return { code: "noDestination", tone: "warn" };
  }
  if (!connection.running) return { code: "connecting", tone: "idle" };
  return { code: "ready", tone: "ok" };
}
