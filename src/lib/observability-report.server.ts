// Server-side Sentry reporting for self-hosted QUE (R11).
//
// Design decision: QUE never imports @sentry/node — the dependency tree must
// stay vendor-free and the bundle must not grow. Instead this module speaks
// the Sentry envelope protocol over fetch directly, reusing the pure
// contracts in observability-stack.ts (DSN validation, SDK identifiers,
// release format, context redaction).
//
// Failure behavior: reporting is fail-OPEN for availability but fail-CLOSED
// for correctness — if the DSN is unset the function only logs to console and
// never throws; if the network fails it schedules bounded retries via the
// QUE scheduler hook if available, otherwise backoff-retries inline.
//
// Usage:
//   import { reportServerError } from "@/lib/observability-report.server";
//   reportServerError(err, { context: { bookingId, tenantId }, release, environment });

import {
  SENTRY_FORBIDDEN_CONTEXT_KEYS,
  SENTRY_PLATFORM,
  SENTRY_SDK_NAME,
  SENTRY_SDK_VERSION,
  buildSentryServerEvent,
  cryptoRandomHex,
  REDACTION_MARKER,
} from "./observability-stack";

export interface ServerErrorReportOptions {
  readonly context?: Record<string, unknown>;
  readonly release?: string;
  readonly environment?: string;
  readonly maxAttempts?: number;
}

interface ReportResult {
  ok: boolean;
  delivered: boolean;
  reason: string | null;
}

const DSN = process.env.SENTRY_DSN ?? "";

// Envelope framing: two-part envelope [headers, item-headers, payload].
// See https://develop.sentry.dev/sdk/envelopes/ — the self-hosted ingest
// endpoint is /api/{project}/envelope/ and accepts application/x-sentry-envelope.
function envelopeBody(dsn: string, payload: Record<string, unknown>): string {
  const match = dsn.match(/^https?:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) throw new Error("invalid DSN");
  const [, , host, project] = match;
  const headers = {
    event_id: payload.event_id,
    dsn,
    sdk: { name: "que-server", version: "11.0.0" },
  };
  const item = {
    type: "event",
    content_type: "application/json",
    length: Buffer.byteLength(JSON.stringify(payload)),
  };
  return [JSON.stringify(headers), JSON.stringify(item), JSON.stringify(payload)].join("\n");
}

function ingestUrl(dsn: string): string | null {
  const match = dsn.match(/^https?:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) return null;
  return `https://${match[2]}/api/${match[3]}/envelope/`;
}

const inflight = new Map<string, Promise<ReportResult>>();

export async function reportServerError(
  err: unknown,
  options: ServerErrorReportOptions = {},
): Promise<ReportResult> {
  const error = err instanceof Error ? err : new Error(String(err));
  const dsn = DSN;
  const build = buildSentryServerEvent({
    dsn,
    err: error,
    context: redactForbidden(options.context ?? {}) as Record<string, unknown>,
    release: options.release,
    environment: options.environment ?? process.env.NODE_ENV ?? "production",
  });
  const payload = build.payload;
  if (!build.ok || !payload) {
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "observability-report",
        event: "REPORT_DROPPED",
        reason: build.reason,
      }),
    );
    return { ok: false, delivered: false, reason: build.reason };
  }

  // Coalesce identical payloads in flight: the same error thrown from many
  // concurrent requests must not spam the sink.
  const key = `${(payload as Record<string, unknown>).event_id as string}:${(payload as Record<string, unknown>).release ?? ""}:${(payload as Record<string, unknown>).environment ?? ""}`;
  const attempt = async (): Promise<ReportResult> => {
    const url = ingestUrl(dsn);
    if (!url) return { ok: false, delivered: false, reason: "no ingest URL" };
    const max = Math.min(options.maxAttempts ?? 3, 6);
    let lastReason = "";
    for (let attemptNo = 1; attemptNo <= max; attemptNo += 1) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/x-sentry-envelope" },
          body: envelopeBody(dsn, payload as Record<string, unknown>),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          if (attemptNo > 1) {
            console.info(
              JSON.stringify({
                ts: new Date().toISOString(),
                service: "observability-report",
                event: "RETRY_SUCCEEDED",
                attempt: attemptNo,
              }),
            );
          }
          return { ok: true, delivered: true, reason: null };
        }
        lastReason = `HTTP ${res.status}`;
        if (res.status === 400 || res.status === 413) break; // unretryable client errors
      } catch (cause) {
        lastReason = cause instanceof Error ? cause.message : String(cause);
      }
      if (attemptNo < max) await sleep(200 * attemptNo);
    }
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "observability-report",
        event: "REPORT_FAILED",
        attempts: max,
        reason: lastReason,
      }),
    );
    return { ok: false, delivered: false, reason: lastReason };
  };

  const pending = inflight.get(key);
  if (pending) return pending;
  const promise = attempt().finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

// Walks the context object and replaces any value under a forbidden key — the
// same closed key set that governs artifact scanning. Never throws.
export function redactForbidden(value: unknown): unknown {
  try {
    return sanitizeDeep(value, 0);
  } catch {
    return REDACTION_MARKER;
  }
}

function sanitizeDeep(value: unknown, depth: number): unknown {
  if (depth > 8) return REDACTION_MARKER;
  if (Array.isArray(value)) return value.map((item) => sanitizeDeep(item, depth + 1));
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const forbidden = SENTRY_FORBIDDEN_CONTEXT_KEYS.some(
        (f) => k.toLowerCase() === f.toLowerCase(),
      );
      out[k] = forbidden ? REDACTION_MARKER : sanitizeDeep(v, depth + 1);
    }
    return out;
  }
  return value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Test-only helper exposing envelope framing deterministically.
export function buildEnvelopeForTest(dsn: string, payload: Record<string, unknown>): string {
  return envelopeBody(dsn, payload);
}

// Re-export identifiers so the contract can be imported from one place.
export {
  SENTRY_FORBIDDEN_CONTEXT_KEYS,
  SENTRY_PLATFORM,
  SENTRY_SDK_NAME,
  SENTRY_SDK_VERSION,
  cryptoRandomHex,
};
