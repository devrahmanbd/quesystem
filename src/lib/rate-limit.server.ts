/**
 * Server-only rate limiter backed by Redis (primary) and Postgres (fallback).
 *
 * Phase 14 of TODO-HARDENING.md: extend to tier registry, per-route
 * application, and strict fail-closed posture for security surfaces.
 */

export type RateLimitResult = { ok: boolean; remaining?: number; tier?: string };

/**
 * Tiers define the base allowances for different actor classes.
 * Tighter for anonymous public access; generous for internal automation.
 */
export const RATE_LIMIT_TIERS = {
  /** Public booking links, embed scripts, public discovery. IP-keyed. */
  ANONYMOUS: { limit: 60, windowSec: 60 },
  /** Signed-in dashboard sessions. UserID-keyed. */
  AUTHENTICATED: { limit: 300, windowSec: 60 },
  /** Future public API keys. KeyID-keyed. */
  API: { limit: 120, windowSec: 60 },
  /** Cron, internal webhooks, system maintenance. Service-keyed. */
  INTERNAL: { limit: 1000, windowSec: 60 },
} as const;

export type RateLimitTier = keyof typeof RATE_LIMIT_TIERS;

/**
 * Per-endpoint rate limit overrides for API v1 routes.
 * Applied on top of the base tier limits for fine-grained control.
 */
export const API_V1_ENDPOINT_LIMITS: Record<string, { limit: number; windowSec: number }> = {
  "/api/v1/me": { limit: 300, windowSec: 60 },
  "/api/v1/bookings": { limit: 200, windowSec: 60 },
  "/api/v1/customers": { limit: 200, windowSec: 60 },
  "/api/v1/event-types": { limit: 120, windowSec: 60 },
  "/api/v1/schedules": { limit: 120, windowSec: 60 },
  "/api/v1/availability": { limit: 60, windowSec: 60 },
  "/api/v1/webhooks": { limit: 60, windowSec: 60 },
};

/** Maximum page size for list endpoints (DoS protection). */
export const API_V1_MAX_PAGE_SIZE = 100;

/**
 * Resolve rate limit settings for a specific API v1 endpoint.
 * Uses endpoint-specific limits if defined, otherwise falls back to tier defaults.
 */
export function resolveApiV1RateLimit(
  endpoint: string,
  baseLimit: number,
  baseWindowSec: number,
): {
  limit: number;
  windowSec: number;
} {
  const override = API_V1_ENDPOINT_LIMITS[endpoint];
  if (override) return override;
  return { limit: baseLimit, windowSec: baseWindowSec };
}

/**
 * Buckets that protect credential / account-takeover surfaces. These MUST
 * fail closed when the rate-limit infra is unavailable.
 */
const FAIL_CLOSED_PREFIXES = [
  "auth",
  "login",
  "signin",
  "signup",
  "password",
  "mfa",
  "otp",
  "magic",
  "content.publish",
  "booking.create",
  "payment",
  "card",
];

function isSensitive(bucket: string): boolean {
  const b = bucket.toLowerCase();
  return FAIL_CLOSED_PREFIXES.some((p) => b.includes(p));
}

// Tiny circuit breaker: after N consecutive RPC failures, stop calling the DB
// for `cooldownMs` and apply the bucket's fail policy directly.
const breaker = { failures: 0, openedAt: 0 };
const BREAKER_THRESHOLD = 5;
const BREAKER_COOLDOWN_MS = 30_000;

function breakerOpen(): boolean {
  if (breaker.failures < BREAKER_THRESHOLD) return false;
  if (Date.now() - breaker.openedAt < BREAKER_COOLDOWN_MS) return true;
  breaker.failures = 0;
  return false;
}

function recordFailure() {
  breaker.failures += 1;
  if (breaker.failures === BREAKER_THRESHOLD) breaker.openedAt = Date.now();
}

function recordSuccess() {
  breaker.failures = 0;
  breaker.openedAt = 0;
}

/**
 * Content-surface buckets (TODO.md step 22, Phase B).
 *
 * Autosave bursts ride `content.save`; uploads and SEO analysis are capped to
 * keep expensive work honest; the publish path is sensitive — its
 * `failureMode` defaults to "closed" via FAIL_CLOSED_PREFIXES, so a degraded
 * rate-limit backend halts publication rather than allowing unsupervised
 * writes.
 */
export const CONTENT_RATE_LIMITS: Readonly<
  Record<
    "content.save" | "content.publish" | "media.upload" | "seo.audit",
    {
      bucket: string;
      tier: RateLimitTier;
      limit: number;
      windowSec: number;
    }
  >
> = {
  "content.save": { bucket: "content.save", tier: "AUTHENTICATED", limit: 60, windowSec: 60 },
  "content.publish": { bucket: "content.publish", tier: "AUTHENTICATED", limit: 10, windowSec: 60 },
  "media.upload": { bucket: "media.upload", tier: "AUTHENTICATED", limit: 20, windowSec: 60 },
  "seo.audit": { bucket: "seo.audit", tier: "AUTHENTICATED", limit: 30, windowSec: 60 },
} as const;

export async function rateLimit(opts: {
  bucket: string;
  key: string;
  limit?: number;
  windowSec?: number;
  tier?: RateLimitTier;
  /** Tenant context for security logging. Required for sensitive paths. */
  tenantId?: string;
  /** Explicitly opt out only for non-security telemetry that can be dropped. */
  failureMode?: "open" | "closed";
}): Promise<RateLimitResult> {
  const tier = opts.tier ?? "ANONYMOUS";
  const limit = opts.limit ?? RATE_LIMIT_TIERS[tier].limit;
  const windowSec = opts.windowSec ?? RATE_LIMIT_TIERS[tier].windowSec;
  const sensitive = isSensitive(opts.bucket);
  const failureMode = opts.failureMode ?? (sensitive ? "closed" : "open");

  if (breakerOpen()) {
    if (failureMode === "closed") {
      await logDegradation(opts.bucket, "breaker_open", opts.tenantId);
      return { ok: false, tier };
    }
    return { ok: true, tier };
  }

  // Preferred path: Redis token bucket via the cache adapter.
  try {
    const { cacheDriver, cacheIncrWindow } = await import("@/lib/adapters/cache");
    if (cacheDriver() === "redis") {
      const window = Math.floor(Date.now() / 1000 / windowSec);
      const hits = await cacheIncrWindow(`rl:${opts.bucket}:${opts.key}:${window}`, windowSec);
      if (hits != null) {
        recordSuccess();
        const ok = hits <= limit;
        if (!ok && sensitive && opts.tenantId) {
          await logRateLimitTriggered(opts.bucket, opts.key, opts.tenantId);
        }
        return { ok, remaining: Math.max(0, limit - hits), tier };
      }
    }
  } catch (e) {
    console.warn("[rate-limit] redis path failed, falling back", (e as Error).message);
  }

  // Fallback path: Postgres RPC.
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (
      supabaseAdmin as unknown as {
        rpc: (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ data: unknown; error: { message: string } | null }>;
      }
    ).rpc("check_rate_limit", {
      _bucket: opts.bucket,
      _key: opts.key,
      _limit: limit,
      _window_seconds: windowSec,
    });
    if (error) {
      recordFailure();
      if (failureMode === "closed") {
        await logDegradation(opts.bucket, `rpc_error: ${error.message}`, opts.tenantId);
      }
      return { ok: failureMode === "open", tier };
    }
    recordSuccess();
    const ok = Boolean(data);
    if (!ok && sensitive && opts.tenantId) {
      await logRateLimitTriggered(opts.bucket, opts.key, opts.tenantId);
    }
    return { ok, tier };
  } catch (e) {
    recordFailure();
    if (failureMode === "closed") {
      await logDegradation(opts.bucket, `exception: ${(e as Error).message}`, opts.tenantId);
    }
    return { ok: failureMode === "open", tier };
  }
}

async function logDegradation(bucket: string, reason: string, tenantId?: string) {
  console.error("[rate-limit] degradation", JSON.stringify({ bucket, reason, tenantId }));
  if (!tenantId) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
      await import("@/lib/security-events.server");
    await logSecurityEvent(supabaseAdmin, {
      tenantId,
      event: SECURITY_EVENTS.RATE_LIMIT_FAIL_CLOSED,
      severity: SECURITY_SEVERITY.HIGH,
      payload: { bucket, reason, failure_mode: "closed" },
    });
  } catch (e) {
    console.error("[rate-limit] failed to log degradation", (e as Error).message);
  }
}

async function logRateLimitTriggered(bucket: string, key: string, tenantId?: string) {
  if (!tenantId) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
      await import("@/lib/security-events.server");
    await logSecurityEvent(supabaseAdmin, {
      tenantId,
      event: SECURITY_EVENTS.RATE_LIMIT_TRIGGERED,
      severity: SECURITY_SEVERITY.WARNING,
      payload: { bucket, key },
    });
  } catch (e) {
    console.error("[rate-limit] failed to log trigger", (e as Error).message);
  }
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "anon"
  );
}

export function tooManyRequests(extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify({ error: "Too many requests" }), {
    status: 429,
    headers: {
      "Content-Type": "application/json",
      "Retry-After": "60",
      ...extraHeaders,
    },
  });
}
