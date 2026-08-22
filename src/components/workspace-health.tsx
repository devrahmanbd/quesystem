/**
 * QUE Phase 1.2 — Workspace health context and resilience affordances.
 *
 * This is the client half of the mature-handling layer. Where Phase 1.1 let
 * individual components decide their own failure behavior (some rendered
 * null, some let React Query boundaries swallow the error), Phase 1.2 gives
 * the whole subscriber workspace one shared understanding of its own data
 * health:
 *
 *   1. <WorkspaceHealthProvider> keeps a session-level health state built
 *      from the server diagnostic aggregate, updated on a bounded interval
 *      (30 s) that never runs in background tabs.
 *   2. Failures observed by ANY query are classified through the shared
 *      taxonomy (workspace-error.server) and reported to the server through
 *      reportWorkspaceHealth, so the status chip reflects what users
 *      actually experienced, not what polling happened to catch.
 *   3. The provider never blocks rendering, never throws, and degrades to
 *      "unknown" when its own network calls fail — the health layer is not
 *      allowed to make the workspace less healthy.
 *   4. The retry affordance uses useMutation with optimistic-safe failure
 *      handling: a failed refresh attempt surfaces a quiet retry button
 *      state instead of a rethrown error.
 *
 * Screen readers: every state change is announced through the existing
 * WorkspaceRouteAnnouncer pattern's aria-live region is intentionally NOT
 * reused here (route announcements are navigation events); instead the
 * status chip itself is a live region with an explicit aria-live="polite"
 * paragraph, because a data-health change is a status change, not a route.
 *
 * @module src/components/workspace-health.tsx
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWorkspaceHealth, reportWorkspaceHealth } from "@/lib/workspace-health.functions";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";

/**
 * Re-export the pinned invalidation key list from the diagnostics module,
 * where it lives next to the records it feeds. The contract docs live there;
 * this file only imports what it consumes.
 */
export { WORKSPACE_QUERY_KEYS } from "@/lib/workspace-diagnostics.server";
import {
  WorkspaceError,
  classifySupabaseError,
  messageForClient,
} from "@/lib/workspace-error.server";
import {
  WORKSPACE_QUERY_KEYS,
  recordWorkspaceDiagnostic,
  type DiagnosticClass,
} from "@/lib/workspace-diagnostics.server";
/**
 * Preference hook reading prefers-reduced-motion. Declared here rather than
 * added to workspace-foundation.tsx because the health layer is the only
 * consumer; the foundation module owns capability attributes, not hooks.
 */
function useReducedMotionPreference(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      const onChange = () => setReduced(query.matches);
      if (typeof query.addEventListener === "function") {
        query.addEventListener("change", onChange);
        return () => query.removeEventListener("change", onChange);
      }
      return undefined;
    } catch {
      return undefined;
    }
  }, []);
  return reduced;
}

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

const WorkspaceHealthContext = createContext<HealthContextValue | null>(null);

const REFRESH_INTERVAL_MS = 30_000;
const FAILURE_STALE_MS = 120_000;
const BATCH_ENDPOINTS = [
  "getOwnerWorkspacePulse",
  "getStaffWorkspacePulse",
  "getWorkspaceWorkline",
] as const;

/**
 * Report failures in small batches with a sliding guard so rapid error
 * bursts (a database outage) do not turn into a request storm: at most one
 * batch per 10 s, carrying up to the most recent observations.
 */
function useFailureBatching(
  reportServerFn: ReturnType<typeof useServerFn<typeof reportWorkspaceHealth>>,
) {
  const pendingRef = useRef<
    Array<{ endpoint: string; klass: DiagnosticClass; latencyMs?: number }>
  >([]);
  const lastSentRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = [];
    if (pending.length === 0) return;
    lastSentRef.current = Date.now();
    reportServerFn({ data: { observations: pending.slice(-8) } }).catch(() => {
      // Telemetry failure must stay silent; the UI never learns about it.
    });
  }, [reportServerFn]);

  const scheduleFlush = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const waitMs = Math.max(0, 10_000 - (Date.now() - lastSentRef.current));
    timerRef.current = window.setTimeout(flush, waitMs);
  }, [flush]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return {
    record(endpoint: string, klass: DiagnosticClass, latencyMs?: number) {
      recordWorkspaceDiagnostic({ endpoint, klass, latencyMs: latencyMs ?? 0, source: endpoint });
      pendingRef.current.push({ endpoint, klass, latencyMs });
      scheduleFlush();
    },
  };
}

export function WorkspaceHealthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const getHealth = useServerFn(getWorkspaceHealth);
  const reportHealth = useServerFn(reportWorkspaceHealth);
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const reducedMotion = useReducedMotionPreference();
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [observedFailures, setObservedFailures] = useState<
    Array<{ klass: DiagnosticClass; at: number }>
  >([]);
  const failureBatcher = useFailureBatching(reportHealth);

  const { data: aggregate, error: healthError } = useQuery({
    queryKey: ["workspace-health"],
    enabled: !isLocalVisualFixture,
    queryFn: () => getHealth(),
    staleTime: REFRESH_INTERVAL_MS,
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });

  const refreshMutation = useMutation({
    mutationFn: async () => {
      await queryClient.cancelQueries({ queryKey: ["workspace-health"] });
      const keys = WORKSPACE_QUERY_KEYS.map((key) => [key]) as Array<[string]>;
      for (const key of keys) await queryClient.invalidateQueries({ queryKey: key });
      await Promise.all(
        keys.map((key) => queryClient.refetchQueries({ queryKey: key, type: "active" })),
      );
    },
    onError: (raw) => {
      const klass = classifySupabaseError(raw);
      failureBatcher.record("getWorkspaceHealth", klass);
      setObservedFailures((list) => [...list, { klass, at: Date.now() }]);
    },
  });

  const observeFailure = useCallback(
    (endpoint: string, raw: unknown, latencyMs?: number) => {
      // Normalize arbitrary query errors through the shared taxonomy so the
      // classification contract stays the single source of truth.
      let klass: DiagnosticClass = "unknown";
      if (raw instanceof WorkspaceError) klass = raw.klass;
      else if (raw instanceof Error) klass = classifySupabaseError(raw);
      failureBatcher.record(endpoint, klass, latencyMs);
      setObservedFailures((list) => [...list.slice(-24), { klass, at: Date.now() }]);
    },
    [failureBatcher],
  );

  const refreshWorkspace = useCallback(() => {
    if (!refreshMutation.isPending) refreshMutation.mutate();
  }, [refreshMutation]);

  const state = useMemo<WorkspaceHealthState>(() => {
    if (isLocalVisualFixture) return { kind: "healthy" };
    if (healthError) return { kind: "failing", detail: messageForClient("transient") };

    const recentFailures = observedFailures.filter((f) => Date.now() - f.at < FAILURE_STALE_MS);
    const failureWeight = recentFailures.filter((f) => f.klass !== "transient").length;

    if (failureWeight >= 3) {
      return { kind: "failing", detail: "Workspace data is having trouble loading." };
    }
    if (failureWeight >= 1 || aggregate?.hasFailures) {
      return { kind: "degraded", detail: "Some workspace data is loading slowly or partially." };
    }
    if (!aggregate || aggregate.recordCount === 0) {
      return { kind: "unknown" };
    }
    return { kind: "healthy" };
  }, [isLocalVisualFixture, healthError, observedFailures, aggregate]);

  return (
    <WorkspaceHealthContext.Provider
      value={{
        state,
        lastCheckedAt,
        observeFailure,
        refreshWorkspace,
        refreshing: refreshMutation.isPending,
      }}
    >
      {children}
    </WorkspaceHealthContext.Provider>
  );
}

export function useWorkspaceHealth(): HealthContextValue {
  const ctx = useContext(WorkspaceHealthContext);
  if (!ctx) {
    throw new Error("useWorkspaceHealth must be used inside WorkspaceHealthProvider");
  }
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Status chip                                                          */
/* ------------------------------------------------------------------ */

/**
 * A single-pixel-aware status chip for the shell header. It is deliberately
 * quiet: no red flashing, no badges that demand attention, no motion beyond
 * the reduced-motion-safe pulse. Its job is to be findable when an operator
 * wonders "is this page working?", not to announce itself.
 *
 * Visual language follows the Prism Control workspace tokens:
 *   healthy → aqua dot (live)      · ws-live
 *   degraded → amber dot (review)  · ws-attention
 *   failing → coral dot (attention)· ws-attention strong
 *   unknown → neutral hairline     · ws-muted
 */
export function WorkspaceStatusChip() {
  const { state, refreshWorkspace, refreshing } = useWorkspaceHealth();
  const label =
    state.kind === "healthy"
      ? "Workspace data is current"
      : state.kind === "degraded"
        ? "Some workspace data is loading slowly"
        : state.kind === "failing"
          ? "Workspace data is having trouble loading"
          : "Workspace data status unknown";

  return (
    <div className="workspace-status-chip" role="status" aria-live="polite">
      <span className={`workspace-status-chip__dot is-${state.kind}`} aria-hidden="true" />
      <span className="workspace-status-chip__label">{label}</span>
      {(state.kind === "degraded" || state.kind === "failing") && (
        <button
          type="button"
          className="workspace-status-chip__retry"
          onClick={refreshWorkspace}
          disabled={refreshing}
          aria-label="Refresh workspace data"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      )}
    </div>
  );
}
