/**
 * QUE Phase 1.2 — Bounded workspace diagnostic dispatch.
 *
 * The workspace shell needs to know, on the client, whether its data is
 * arriving promptly or degrading — without sending booking content, customer
 * names, or arbitrary strings anywhere. This module is the server side of
 * that boundary: it receives small, classified timing records from the pulse
 * and workline endpoints and exposes a windowed aggregate that the client
 * health layer consumes through `recordWorkspaceDiagnostic`-compatible
 * entries.
 *
 * Design rules, mirroring the workspace-foundation diagnostic throttle:
 *
 *   1. Only classified events ever cross this boundary. The `klass` comes
 *      from workspace-error.server's stable taxonomy; raw PostgREST codes
 *      and messages are logged server-side only.
 *   2. Records contain no tenant, customer, booking, or staff identifiers.
 *      The endpoint name is a static string constant; nothing user-supplied
 *      enters the window.
 *   3. The window is bounded (60 s, max 24 records) and fail-safe: any
 *      storage failure degrades to "unknown health" rather than throwing.
 *   4. This module deliberately has NO network egress. Aggregation lives in
 *      memory per process; the client pulls it through the health server
 *      function (workspace-health.functions.ts). A stateful deployment can
 *      swap this for Redis-backed aggregation later without changing the
 *      contract.
 *
 * @module src/lib/workspace-diagnostics.server
 */

/**
 * Query keys that belong to the workspace data surface. Declared here (next to
 * the diagnostic records they feed) so the invalidation contract can be pinned
 * in tests: a manual refresh must invalidate exactly these keys, and any new
 * workspace endpoint that forgets to add itself here will fail a test instead
 * of silently staying stale.
 */
export const WORKSPACE_QUERY_KEYS = [
  "owner-workspace-pulse",
  "staff-workspace-pulse",
  "workspace-workline",
  "workspace-health",
  "persona-context-check",
  "persona-workline",
  "decision-deck",
  "staff-flow-view",
] as const;

export type DiagnosticClass =
  | "transient"
  | "timeout"
  | "not_found"
  | "permission"
  | "quota"
  | "conflict"
  | "client"
  | "unknown";

export interface WorkspaceDiagnosticEntry {
  endpoint: string;
  klass: DiagnosticClass;
  latencyMs: number;
  source: string;
}

const DIAGNOSTIC_WINDOW_MS = 60_000;
const DIAGNOSTIC_CAPACITY = 24;

const VALID_CLASSES = new Set<DiagnosticClass>([
  "transient",
  "timeout",
  "not_found",
  "permission",
  "quota",
  "conflict",
  "client",
  "unknown",
]);

const VALID_ENDPOINTS = new Set([
  "getOwnerWorkspacePulse",
  "getStaffWorkspacePulse",
  "getWorkspaceWorkline",
  "getWorkspaceHealth",
  "getPersonaContextCheck",
  "getPersonaWorkline",
  "getOwnerDecisionDeck",
  "getStaffFlowView",
]);

interface SanitizedEntry {
  endpoint: string;
  klass: DiagnosticClass;
  latencyMs: number;
  at: number;
}

const records: SanitizedEntry[] = [];

/**
 * Sanitize and window a classified diagnostic record. Records that fail
 * sanitization are dropped silently; they must never poison the window or
 * escalate into the request path.
 */
export function recordWorkspaceDiagnostic(entry: WorkspaceDiagnosticEntry): void {
  try {
    if (!VALID_CLASSES.has(entry.klass)) return;
    if (!VALID_ENDPOINTS.has(entry.endpoint)) return;
    const latencyMs = Number.isFinite(entry.latencyMs)
      ? Math.max(0, Math.min(entry.latencyMs, 30_000))
      : null;
    if (latencyMs === null) return;
    const now = Date.now();
    pruneWindow(now);
    if (records.length >= DIAGNOSTIC_CAPACITY) records.shift();
    records.push({ endpoint: entry.endpoint, klass: entry.klass, latencyMs, at: now });
  } catch {
    // Fail-safe: a broken window must not affect the endpoint that reported.
  }
}

function pruneWindow(now: number): void {
  const cutoff = now - DIAGNOSTIC_WINDOW_MS;
  let firstValid = 0;
  for (let i = 0; i < records.length; i += 1) {
    if (records[i].at >= cutoff) {
      firstValid = i;
      break;
    }
  }
  if (firstValid > 0) records.splice(0, firstValid);
}

export interface WorkspaceHealthAggregate {
  /** Number of classified records in the current window. */
  recordCount: number;
  /** P90-ish latency of the window, in ms, or null when empty. */
  latencyP90Ms: number | null;
  /** True when any record in the window was classified non-transient. */
  hasFailures: boolean;
  /** Endpoint failure map for the window (boundary strings only). */
  failuresByEndpoint: Record<string, number>;
  /** ISO timestamp of the newest record, or null when empty. */
  newestAt: string | null;
}

/**
 * Snapshot the current diagnostic window. Returned shape is deliberately
 * small: the client renders a status chip, not an observability console.
 */
export function summarizeWorkspaceDiagnostics(now: number = Date.now()): WorkspaceHealthAggregate {
  pruneWindow(now);
  const latencies = records.map((r) => r.latencyMs).sort((a, b) => a - b);
  const p90Index = Math.max(0, Math.ceil(latencies.length * 0.9) - 1);
  const failuresByEndpoint: Record<string, number> = {};
  let hasFailures = false;
  for (const record of records) {
    if (record.klass !== "transient") {
      hasFailures = true;
      failuresByEndpoint[record.endpoint] = (failuresByEndpoint[record.endpoint] ?? 0) + 1;
    }
  }
  return {
    recordCount: records.length,
    latencyP90Ms: latencies.length > 0 ? latencies[p90Index] : null,
    hasFailures,
    failuresByEndpoint,
    newestAt: records.length > 0 ? new Date(records[records.length - 1].at).toISOString() : null,
  };
}
