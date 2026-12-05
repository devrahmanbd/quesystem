/** Workspace health context + hook (non-component module). */
import { createContext, useContext } from "react";

export type WorkspaceHealthState =
  | { kind: "healthy" }
  | { kind: "degraded"; detail: string }
  | { kind: "failing"; detail: string }
  | { kind: "unknown" };

interface HealthContextValue {
  state: WorkspaceHealthState;
  /** ISO timestamp of the last server aggregate received, or null. */
  lastCheckedAt: string | null;
  /** Classify and record an error observed by a workspace query. */
  observeFailure: (endpoint: string, raw: unknown, latencyMs?: number) => void;
  /** Explicit user-driven full refresh of workspace query caches. */
  refreshWorkspace: () => void;
  /** True while a refresh is in flight. */
  refreshing: boolean;
}

export const WorkspaceHealthContext = createContext<HealthContextValue | null>(null);

export function useWorkspaceHealth(): HealthContextValue {
  const ctx = useContext(WorkspaceHealthContext);
  if (!ctx) {
    throw new Error("useWorkspaceHealth must be used inside WorkspaceHealthProvider");
  }
  return ctx;
}
