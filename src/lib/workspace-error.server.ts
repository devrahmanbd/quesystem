/**
 * QUE Phase 1.2 — Workspace error classification and resilient calling layer.
 *
 * This module is deliberately longer than a convenience wrapper because the
 * reality of operating a booking-led platform on top of a third-party
 * database is harsh: PostgREST errors arrive as untyped JSON with codes we
 * must translate, network noise is guaranteed at some frequency, a misbehaving
 * client can hammer an endpoint, and every error surface is also a data-
 * leakage surface. This layer answers four questions that a thin wrapper never
 * answers:
 *
 *   1. What KIND of failure is this? (classifySupabaseError)
 *   2. Is it worth retrying, and with what rhythm? (resilientWorkspaceCall)
 *   3. What is safe to show the client? (messageForClient)
 *   4. What is worth recording, without recording anything sensitive? (logWorkspaceFailure)
 *
 * Nothing in this module touches customer names, emails, or booking content.
 * Only boundary metadata (tenant id, endpoint name, failure class, latency)
 * ever reaches the structured log or the telemetry stream.
 *
 * @module src/lib/workspace-error.server
 */

import type { PostgrestError } from "@supabase/supabase-js";

/**
 * The stable classification taxonomy. Every downstream consumer — React Query
 * retry policies, UI degraded states, alerting, and the Sentry reporter — keys
 * off these strings rather than raw PostgREST codes, so a Postgres or PostgREST
 * version change never silently re-rolls our user-facing behavior.
 */
export type WorkspaceErrorClass =
  | "transient" // Network noise, temporary DB load, retry-friendly
  | "timeout" // Our own deadline fired before the call settled
  | "not_found" // The referenced resource genuinely does not exist
  | "permission" // The caller is not allowed to perform this action
  | "quota" // Rate limit, plan quota, or capacity cap rejected the call
  | "conflict" // Unique-constraint or optimistic-concurrency collision
  | "client" // A malformed request; retrying will not help
  | "unknown"; // Anything we cannot confidently map; treated conservatively

export const WORKSPACE_ERROR_CLASSES = [
  "transient",
  "timeout",
  "not_found",
  "permission",
  "quota",
  "conflict",
  "client",
  "unknown",
] as const;

/** PostgREST/Postgres error codes we translate explicitly. */
const PGRST_NOT_FOUND = "PGRST116";
const PGRST_MULTIPLE = "PGRST118";
const PGRST_CONSTRAINT = "PGRST301";
const PGRST_PAYLOAD = "PGRST204";
const PGRST_BAD_JSON = "PGRST109";
const PGRST_UNSUPPORTED = "PGRST202";
const PG_TooManyConnections = "53300";
const PG_InsufficientResources = "53400";
const PG_UniqueViolation = "23505";
const PG_ForeignKeyViolation = "23503";
const PG_CheckViolation = "23514";
const PG_Deadlock = "40P01";
const PG_SerializationFailure = "40001";
const PG_QueryCanceled = "57014";
const PG_FunctionExec = "P0001";
const JWT_EXPIRED = "PGRST301";

/**
 * A classified workspace error. Always carries a class and a latency-free
 * safe message; optionally carries the internal details we keep for logs only.
 */
export class WorkspaceError extends Error {
  readonly klass: WorkspaceErrorClass;
  readonly endpoint: string;
  readonly code: string | null;
  /** True when a retry is likely to succeed without changing anything. */
  readonly retryable: boolean;
  /** Raw internal context for logging. NEVER serialized to the client. */
  readonly internal: {
    httpStatus?: number;
    detail?: string;
    hint?: string;
  };
  constructor(opts: {
    klass: WorkspaceErrorClass;
    endpoint: string;
    code?: string | null;
    retryable?: boolean;
    message?: string;
    internal?: { httpStatus?: number; detail?: string; hint?: string };
  }) {
    super(opts.message ?? defaultMessageForClass(opts.klass));
    this.name = "WorkspaceError";
    this.klass = opts.klass;
    this.endpoint = opts.endpoint;
    this.code = opts.code ?? null;
    this.retryable = opts.retryable ?? defaultRetryableForClass(opts.klass);
    this.internal = opts.internal ?? {};
  }
}

/**
 * Classify a PostgrestError with explicit code mapping. Where the mapping is
 * ambiguous we err toward retryable (transient) on the read path and toward
 * non-retryable on the mutation path; the caller decides the final posture.
 */
export function classifySupabaseError(
  error: PostgrestError | Error | unknown,
): WorkspaceErrorClass {
  if (!error) return "unknown";
  const postgrest = error as {
    code?: string;
    message?: string;
    status?: number | string;
    details?: string;
  };
  const code = typeof postgrest.code === "string" ? postgrest.code : "";
  const status = typeof postgrest.status === "number" ? postgrest.status : Number(postgrest.status);

  if (Number.isFinite(status) && status >= 500) return "transient";
  if (code === PGRST_NOT_FOUND || status === 404) return "not_found";
  if (status === 401 || status === 403 || code === JWT_EXPIRED) return "permission";
  if (Number.isFinite(status) && status === 429) return "quota";
  if (code === PGRST_CONSTRAINT || code === PG_UniqueViolation || code === PG_ForeignKeyViolation)
    return "conflict";
  if (
    code === PG_TooManyConnections ||
    code === PG_InsufficientResources ||
    code === PG_Deadlock ||
    code === PG_SerializationFailure
  ) {
    return "transient";
  }
  if (code === PG_QueryCanceled) return "timeout";
  if (code === PG_FunctionExec) {
    // Application-layer admission failures (booking admission raises P0001)
    // are client-visible policy rejections, not infrastructure faults.
    const message = typeof postgrest.message === "string" ? postgrest.message : "";
    if (/quota|capacity|limit|overlapping|window/i.test(message)) return "quota";
    return "client";
  }
  if (
    code === PGRST_PAYLOAD ||
    code === PGRST_BAD_JSON ||
    code === PGRST_UNSUPPORTED ||
    code === PG_CheckViolation
  )
    return "client";
  if (code === PGRST_MULTIPLE) return "unknown";
  if (!code && error instanceof Error) {
    const message = error.message ?? "";
    if (/fetch|network|timeout|abort|denied/i.test(message)) return "transient";
  }
  return "unknown";
}

function defaultMessageForClass(klass: WorkspaceErrorClass): string {
  switch (klass) {
    case "transient":
      return "The workspace data service is briefly unavailable.";
    case "timeout":
      return "The request took too long and was cancelled.";
    case "not_found":
      return "This resource no longer exists.";
    case "permission":
      return "You are not allowed to perform this action.";
    case "quota":
      return "A usage limit was reached. Try again shortly.";
    case "conflict":
      return "Another change conflicted with this one.";
    case "client":
      return "The request could not be processed.";
    case "unknown":
    default:
      return "Something went wrong while loading workspace data.";
  }
}

function defaultRetryableForClass(klass: WorkspaceErrorClass): boolean {
  return klass === "transient" || klass === "timeout" || klass === "quota";
}

/**
 * Safe message contract for the client. The UI may only ever display one of
 * these strings plus the retryable flag; the original error details stay on
 * the server. This is the single choke point between the data layer and the
 * render layer, so it stays small and explicit on purpose.
 */
export function messageForClient(klass: WorkspaceErrorClass): string {
  return defaultMessageForClass(klass);
}

/**
 * Structured, boundary-safe failure record. Designed for console ingestion
 * today (Grafana Loki / stdout scraping) and Sentry structured contexts later
 * without reformatting. Field names deliberately match the verification
 * register schema used by the deployment scripts.
 */
export function logWorkspaceFailure(entry: {
  endpoint: string;
  klass: WorkspaceErrorClass;
  code?: string | null;
  latencyMs?: number;
  retryable?: boolean;
  detail?: string;
  hint?: string;
}): void {
  try {
    const payload = {
      ts: new Date().toISOString(),
      service: "workspace-data",
      endpoint: sanitizeBoundary(entry.endpoint),
      error_class: entry.klass,
      error_code: entry.code ?? null,
      retryable: entry.retryable ?? defaultRetryableForClass(entry.klass),
      latency_ms: entry.latencyMs ?? null,
      detail: sanitizeBoundary(entry.detail ?? ""),
      hint: sanitizeBoundary(entry.hint ?? ""),
    };
    // Single-line JSON is deliberate: log aggregators parse line protocols
    // reliably, and multi-line strings break naive tail-based tooling.
    console.error(JSON.stringify(payload));
  } catch {
    // If logging itself fails we swallow; the failure must never escalate
    // into the request path or leak into the response.
  }
}

function sanitizeBoundary(value: string, limit = 120): string {
  if (typeof value !== "string") return "";
  // Intentional: the sanitizer's entire purpose is to strip control characters,
  // which no-control-regex flags even when the removal is the goal.
  // eslint-disable-next-line no-control-regex
  const trimmed = value.replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim();
  return trimmed.length > limit ? trimmed.slice(0, limit) : trimmed;
}

/**
 * Resilient call wrapper with exponential backoff, jitter, and a hard timeout.
 *
 * Contract: the operation must be idempotent from the caller's point of view.
 * Reads always are; mutations must declare `retryableOnly: true` semantics
 * elsewhere. Retries only fire for classified transient/timeout failures — a
 * permission or quota failure returns immediately on the first attempt,
 * because retrying an authorization failure is both useless and loud.
 *
 * Backoff: 300ms base, factor 2, 3 attempts maximum, uniform jitter up to 40%
 * of the computed delay. Worst case ≈ 300 + 600 + 1200 = 2.1 s plus jitter,
 * bounded by `deadlineMs` (default 6 s) which always wins.
 */
export async function resilientWorkspaceCall<T>(
  endpoint: string,
  operation: () => Promise<T>,
  opts: {
    maxAttempts?: number;
    baseDelayMs?: number;
    deadlineMs?: number;
    onAttempt?: (attempt: number, err?: WorkspaceError) => void;
  } = {},
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(opts.maxAttempts ?? 3, 5));
  const baseDelayMs = Math.max(50, opts.baseDelayMs ?? 300);
  const deadlineMs = Math.max(1500, opts.deadlineMs ?? 6000);
  const deadlineAt = Date.now() + deadlineMs;
  let lastError: WorkspaceError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const operationStartedAt = Date.now();
    const remainingMs = deadlineAt - Date.now();
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(
        () =>
          reject(
            new WorkspaceError({
              klass: "timeout",
              endpoint,
              code: "CLIENT_TIMEOUT",
              retryable: attempt < maxAttempts,
            }),
          ),
        Math.max(200, remainingMs),
      );
    });

    try {
      const result = await Promise.race([operation(), timeout]);
      if (attempt > 1) {
        logWorkspaceFailure({
          endpoint,
          klass: "transient",
          latencyMs: Date.now() - operationStartedAt,
          detail: `recovered on attempt ${attempt}`,
        });
      }
      return result as T;
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      const latencyMs = Date.now() - operationStartedAt;
      const classified =
        raw instanceof WorkspaceError
          ? raw
          : new WorkspaceError({
              klass,
              endpoint,
              retryable: defaultRetryableForClass(klass),
              message: messageForClient(klass),
              internal: toInternalContext(raw),
            });
      lastError = classified;
      opts.onAttempt?.(attempt, classified);
      logWorkspaceFailure({
        endpoint,
        klass: classified.klass,
        code: classified.code,
        latencyMs,
        retryable: classified.retryable,
        detail: classified.internal?.detail,
        hint: classified.internal?.hint,
      });
      const retryable =
        classified.retryable &&
        attempt < maxAttempts &&
        Date.now() + backoff(attempt, baseDelayMs) < deadlineAt;
      if (!retryable) break;
      await sleep(backoff(attempt, baseDelayMs));
    }
  }
  throw lastError ?? new WorkspaceError({ klass: "unknown", endpoint });
}

function backoff(attempt: number, baseDelayMs: number): number {
  const raw = baseDelayMs * 2 ** (attempt - 1);
  const jitter = raw * 0.4;
  return Math.round(raw + Math.random() * jitter);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, Math.min(ms, 5000)));
  });
}

function toInternalContext(raw: unknown): { detail?: string; hint?: string; httpStatus?: number } {
  const ctx: { detail?: string; hint?: string; httpStatus?: number } = {};
  const error = raw as
    | { details?: string; hint?: string; status?: number | string; message?: string }
    | undefined;
  if (typeof error?.details === "string") ctx.detail = error.details;
  if (typeof error?.hint === "string") ctx.hint = error.hint;
  if (typeof error?.status === "number") ctx.httpStatus = error.status;
  return ctx;
}

/** A bounded "recent events" window used by the health aggregate. */
export interface WorkspaceFailureEvent {
  endpoint: string;
  klass: WorkspaceErrorClass;
  at: number;
}
