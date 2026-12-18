import type { Json } from "@/integrations/supabase/types";
// Error adapter — GlitchTip / Sentry-compatible store endpoint when
// configured, otherwise the existing platform_errors table.

export type ErrorEvent = {
  message: string;
  stack?: string;
  path?: string;
  level?: "error" | "warning" | "info";
  context?: Record<string, unknown>;
  // Per-error correlation id (UUID). A caller that also logs about the
  // error (the request-error middleware) supplies the id it logged, so
  // the journal line and the stored event join on it. When absent or not
  // a UUID, one is generated during preparation — every stored event
  // carries exactly one correlation id.
  correlationId?: string;
  // When the caller has already persisted the event itself (client-error
  // reports are written to platform_errors by reportClientError and then
  // forwarded here for GlitchTip), a GlitchTip rejection must not write a
  // second, source="server" row for the same event.
  skipDbFallback?: boolean;
};

function dsnParts() {
  const dsn = process.env.GLITCHTIP_DSN ?? process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace(/^\/+/, "");
    return {
      store: `${u.protocol}//${u.host}/api/${projectId}/store/`,
      key: u.username,
    };
  } catch {
    return null;
  }
}

export function errorDriver(): "glitchtip" | "database" {
  return dsnParts() ? "glitchtip" : "database";
}

// ---------------------------------------------------------------------------
// Safe context (Phase 01 observability, 2026-11-27)
//
// Every event is enriched with three server-authoritative facts before it
// reaches a sink:
// - correlation_id — a per-error UUID (see ErrorEvent.correlationId).
// - environment — the codebase's one environment signal, NODE_ENV, with
//   the same fallback the metrics exposition (metrics.server.ts) and
//   observability-report.server.ts already use.
// - release — DELIBERATELY ABSENT. No release signal exists in this
//   codebase: nothing stamps a release at build time and no code reads a
//   release env var (observability-stack.ts defines the SENTRY_RELEASE_RE
//   format contract, but no caller supplies a release to anything). The
//   field is omitted rather than invented; closing the gap needs the
//   build/deploy to stamp an identifier, which is an owner action.
//
// Tenant/company context is NOT manufactured here: no current call site
// legitimately knows a company (the middleware is tenant-agnostic and the
// tenant-domain cron reports platform-wide aggregates), so no tenant key
// is added. If a future call site passes an opaque identifier (e.g. a
// company UUID) in context, the scrubber below preserves it — what it
// removes is secrets and customer data, not identifiers.
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newCorrelationId(): string {
  return crypto.randomUUID();
}

export function errorEnvironment(): string {
  return process.env.NODE_ENV ?? "production";
}

// Context is caller-supplied and free-form, so it is treated as untrusted:
// secrets and customer data must never reach an error sink. This scrubber
// is deliberately stricter than the exact-match key list used for the
// envelope reporter (SENTRY_FORBIDDEN_CONTEXT_KEYS in
// observability-stack.ts): keys are matched by substring (customerEmail,
// user_phone, api_key all hit), and string VALUES are scrubbed for email
// addresses, bearer/JWT tokens, DSN-shaped strings and phone numbers
// wherever they appear, under any key. Values under a sensitive key are
// replaced with the redaction marker, never passed through.
export const ERROR_CONTEXT_REDACTION = "[REDACTED]" as const;

const SENSITIVE_KEY_RE =
  /pass(word|wd)?|secret|token|api[-_]?key|auth|credential|cookie|header|e[-_]?mail|phone|mobile|customer|card|iban|ssn|social|request[-_]?body|payload|dsn|session|private|signature/i;

const DSN_VALUE_RE = /\bhttps?:\/\/[^@\s/]+@[^\s]+\/\d+/g;
const BEARER_VALUE_RE = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_VALUE_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const EMAIL_VALUE_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Phone-shaped runs in free text: digit sequences with common separators.
// A match is only treated as a phone number when it carries >= 10 digits,
// so short numeric fragments (counts, years, small ids) survive.
const PHONE_VALUE_RE = /\+?\d[\d\s().-]{7,}\d/g;

function scrubString(value: string): string {
  const withoutSecrets = value
    .replace(DSN_VALUE_RE, ERROR_CONTEXT_REDACTION)
    .replace(BEARER_VALUE_RE, ERROR_CONTEXT_REDACTION)
    .replace(JWT_VALUE_RE, ERROR_CONTEXT_REDACTION)
    .replace(EMAIL_VALUE_RE, ERROR_CONTEXT_REDACTION);
  return withoutSecrets.replace(PHONE_VALUE_RE, (match) =>
    match.replace(/\D/g, "").length >= 10 ? ERROR_CONTEXT_REDACTION : match,
  );
}

export function sanitizeErrorContext(value: unknown, depth = 0): unknown {
  if (depth > 8) return ERROR_CONTEXT_REDACTION;
  if (typeof value === "string") return scrubString(value);
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeErrorContext(item, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    // Only plain objects are walked; class instances (Date, Error, …) are
    // dropped rather than serialized into a sink.
    const proto = Object.getPrototypeOf(value) as unknown;
    if (proto !== Object.prototype && proto !== null) return undefined;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = ERROR_CONTEXT_REDACTION;
        continue;
      }
      const scrubbed = sanitizeErrorContext(child, depth + 1);
      if (scrubbed !== undefined) out[key] = scrubbed;
    }
    return out;
  }
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return value;
  }
  return undefined;
}

export type PreparedErrorEvent = {
  // The event with its correlation id settled (supplied or generated).
  event: ErrorEvent;
  correlationId: string;
  environment: string;
  // Sanitized caller context — what the store payload's `extra` carries.
  safeContext: Record<string, unknown>;
  // The context persisted on the platform_errors fallback row: the
  // sanitized caller context plus the server-authoritative join keys.
  storedContext: Record<string, unknown>;
};

export function prepareErrorEvent(evt: ErrorEvent): PreparedErrorEvent {
  const correlationId =
    evt.correlationId && UUID_RE.test(evt.correlationId) ? evt.correlationId : newCorrelationId();
  const environment = errorEnvironment();
  const safeContext = (sanitizeErrorContext(evt.context ?? {}) ?? {}) as Record<string, unknown>;
  return {
    event: { ...evt, correlationId },
    correlationId,
    environment,
    safeContext,
    storedContext: {
      ...safeContext,
      correlation_id: correlationId,
      environment,
    },
  };
}

// The Sentry store payload for one event. GlitchTip rejects events with
// HTTP 422 when `event_id` is missing (proven live against the QUE
// project, Protect-INFRA 2026-11-26), so every payload carries a fresh
// 32-char hex event_id (a UUID without dashes, per the store contract).
// The correlation id rides as a tag (the Sentry-native join key) and the
// environment as the native top-level field; `extra` keeps its prior
// shape — sanitized caller context plus stack and path.
export function buildStorePayload(evt: ErrorEvent): Record<string, unknown> {
  const prepared = prepareErrorEvent(evt);
  return {
    event_id: crypto.randomUUID().replace(/-/g, ""),
    message: evt.message,
    level: evt.level ?? "error",
    platform: "javascript",
    timestamp: new Date().toISOString(),
    environment: prepared.environment,
    tags: { correlation_id: prepared.correlationId },
    extra: { ...prepared.safeContext, stack: evt.stack, path: evt.path },
  };
}

export async function captureServerError(evt: ErrorEvent): Promise<void> {
  const prepared = prepareErrorEvent(evt);
  const dsn = dsnParts();
  if (dsn) {
    try {
      const res = await fetch(dsn.store, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}`,
        },
        body: JSON.stringify(buildStorePayload(prepared.event)),
      });
      if (res.ok) return;
      // fetch does not throw on HTTP errors, so a rejected event (e.g.
      // GlitchTip's 422 for a malformed payload) previously looked exactly
      // like success — no fallback, no warning. Log the status only (never
      // the payload or the DSN) and fall through to the database fallback,
      // so the event is recorded exactly once: in GlitchTip when it accepts
      // the event, in platform_errors otherwise — the same treatment a
      // network-level send failure already got via the catch below.
      console.error(`[errors] glitchtip store rejected event: HTTP ${res.status}`);
    } catch (e) {
      console.warn("[errors] glitchtip send failed", (e as Error).message);
    }
  }
  if (evt.skipDbFallback) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("platform_errors").insert({
      message: evt.message,
      stack: evt.stack ?? null,
      url: evt.path ?? null,
      level: evt.level ?? "error",
      source: "server",
      context: prepared.storedContext as Json,
    });
  } catch (e) {
    console.warn("[errors] db fallback failed", (e as Error).message);
  }
}
