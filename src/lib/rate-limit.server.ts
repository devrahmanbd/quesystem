/**
 * Server-only rate limiter backed by Redis (primary) and Postgres (fallback).
 *
 * Phase 14 of TODO-HARDENING.md: extend to tier registry, per-route
 * application, and strict fail-closed posture for security surfaces.
 *
 * Hardening round (2026-11-27): the Redis window increment is atomic
 * (single Lua EVAL — see adapters/cache), denials carry an accurate
 * `retryAfterSec`, sensitive keys are hashed before they reach any log
 * or security-event payload, and client-IP attribution follows the
 * verified proxy chain (see resolveClientIp) instead of trusting
 * forwarding headers blindly.
 */
import { createHash } from "node:crypto";

export type RateLimitResult = {
  ok: boolean;
  remaining?: number;
  tier?: string;
  /** Seconds until the current window resets; set on denials. */
  retryAfterSec?: number;
};

/**
 * One-way fingerprint of a rate-limit key for logs and security events.
 * Keys routinely embed emails, IPs and tokens — the raw value must never
 * be written to a log or a security-event payload. 16 hex chars of
 * SHA-256 keep events correlatable per key without exposing the key.
 */
export function hashRateLimitKey(key: string): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

/** Seconds until the current epoch-aligned fixed window resets. */
export function windowResetSeconds(windowSec: number, nowMs: number = Date.now()): number {
  const nowSec = Math.floor(nowMs / 1000);
  return windowSec - (nowSec % windowSec);
}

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
      return { ok: false, tier, retryAfterSec: 60 };
    }
    return { ok: true, tier };
  }

  // Preferred path: Redis fixed window via the cache adapter. The
  // increment + expiry are one atomic Lua step (cacheIncrWindowEx), so
  // a counter can never be left without a TTL.
  try {
    const { cacheDriver, cacheIncrWindowEx } = await import("@/lib/adapters/cache");
    if (cacheDriver() === "redis") {
      const window = Math.floor(Date.now() / 1000 / windowSec);
      const hit = await cacheIncrWindowEx(`rl:${opts.bucket}:${opts.key}:${window}`, windowSec);
      if (hit != null) {
        recordSuccess();
        const ok = hit.count <= limit;
        if (!ok && sensitive && opts.tenantId) {
          await logRateLimitTriggered(opts.bucket, opts.key, opts.tenantId);
        }
        return {
          ok,
          remaining: Math.max(0, limit - hit.count),
          tier,
          ...(ok ? {} : { retryAfterSec: Math.max(1, Math.ceil(hit.ttlMs / 1000)) }),
        };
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
        return { ok: false, tier, retryAfterSec: 60 };
      }
      return { ok: true, tier };
    }
    recordSuccess();
    const ok = Boolean(data);
    if (!ok && sensitive && opts.tenantId) {
      await logRateLimitTriggered(opts.bucket, opts.key, opts.tenantId);
    }
    // The Postgres window is epoch-aligned (check_rate_limit computes
    // window_start from epoch % window), so the reset delay is exact.
    return { ok, tier, ...(ok ? {} : { retryAfterSec: windowResetSeconds(windowSec) }) };
  } catch (e) {
    recordFailure();
    if (failureMode === "closed") {
      await logDegradation(opts.bucket, `exception: ${(e as Error).message}`, opts.tenantId);
      return { ok: false, tier, retryAfterSec: 60 };
    }
    return { ok: true, tier };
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
      // The raw key can embed an email, IP or token — only its one-way
      // hash is ever recorded (hardening round, 2026-11-27).
      payload: { bucket, key_hash: hashRateLimitKey(key) },
    });
  } catch (e) {
    console.error("[rate-limit] failed to log trigger", (e as Error).message);
  }
}

/**
 * Trusted-proxy client-IP resolution.
 *
 * Verified deployment chain (2026-11-27, live config): client →
 * HAProxy :443 (`option forwardfor` appends the real client IP to
 * X-Forwarded-For) → OpenResty :4443 (appends its own peer — HAProxy,
 * 127.0.0.1 — to X-Forwarded-For; sets X-Real-IP to its peer, which is
 * therefore always 127.0.0.1 and useless) → app. Cloudflare is not in
 * the chain, so `cf-connecting-ip` is never set by infrastructure and
 * is treated as client-supplied noise. The app port also binds
 * 0.0.0.0, so a caller can bypass both proxies entirely — in that case
 * the socket peer is the caller and every forwarding header it sends
 * is spoofable.
 *
 * Rule: forwarding headers are honored only as a chain. Given the
 * socket peer and the number of trusted proxies that append to
 * X-Forwarded-For (default 2: HAProxy + OpenResty, env
 * TRUSTED_PROXY_COUNT), the client IP is the entry that the outermost
 * trusted proxy appended — everything to its left is client-controlled.
 * If the immediate peer is not a trusted proxy (env TRUSTED_PROXY_IPS,
 * default loopback), or the chain is shorter than the trusted depth,
 * the socket peer itself is the identity and headers are ignored.
 */
export type ClientIpSource = "forwarded" | "peer" | "unknown";
export interface ClientIpResolution {
  ip: string;
  source: ClientIpSource;
}

function normalizeIp(ip: string): string {
  const v = ip.trim().toLowerCase();
  return v.startsWith("::ffff:") ? v.slice("::ffff:".length) : v;
}

export function trustedProxyCount(): number {
  const n = Number.parseInt(process.env.TRUSTED_PROXY_COUNT ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : 2;
}

export function trustedProxyIps(): string[] {
  const raw = process.env.TRUSTED_PROXY_IPS;
  const list = raw
    ? raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : ["127.0.0.1", "::1"];
  return list.map(normalizeIp);
}

export function resolveClientIp(opts: {
  forwardedFor?: string | null;
  peer?: string | null;
  trustedProxyCount?: number;
  trustedProxyIps?: string[];
}): ClientIpResolution {
  const count = opts.trustedProxyCount ?? trustedProxyCount();
  const trusted = (opts.trustedProxyIps ?? trustedProxyIps()).map(normalizeIp);
  const xff = (opts.forwardedFor ?? "")
    .split(",")
    .map((s) => normalizeIp(s))
    .filter((s) => s.length > 0);
  const peer = opts.peer ? normalizeIp(opts.peer) : null;

  if (peer) {
    const chain = [...xff, peer];
    if (trusted.includes(peer) && chain.length > count) {
      return { ip: chain[chain.length - 1 - count], source: "forwarded" };
    }
    return { ip: peer, source: "peer" };
  }
  // No socket peer available: accept the header chain only when its
  // tail is a trusted proxy's append and the chain is deeper than the
  // trusted depth; otherwise the headers are unverifiable.
  if (xff.length > count && trusted.includes(xff[xff.length - 1])) {
    return { ip: xff[xff.length - count], source: "forwarded" };
  }
  return { ip: "unknown", source: "unknown" };
}

/**
 * Resolve the trusted client IP for the current request. The socket
 * peer comes from the server runtime (never from a header); the
 * X-Forwarded-For chain is taken from the Request when one is passed,
 * else from the request context.
 */
export async function trustedClientIp(request?: Request): Promise<string> {
  let peer: string | null = null;
  let forwardedFor: string | null = request?.headers.get("x-forwarded-for") ?? null;
  try {
    const srv = await import("@tanstack/react-start/server");
    peer = srv.getRequestIP() ?? null;
    if (forwardedFor == null) forwardedFor = srv.getRequestHeader("x-forwarded-for") ?? null;
  } catch {
    // Outside a request context there is no socket peer to verify
    // against; resolveClientIp then trusts only a complete header chain.
  }
  return resolveClientIp({ forwardedFor, peer }).ip;
}

/** Back-compat name for route callers; now trusted-proxy aware. */
export async function clientIp(request: Request): Promise<string> {
  return trustedClientIp(request);
}

export function tooManyRequests(extraHeaders: Record<string, string> = {}, retryAfterSec?: number) {
  const retry =
    extraHeaders["Retry-After"] ??
    (retryAfterSec != null ? String(Math.max(1, Math.ceil(retryAfterSec))) : "60");
  return new Response(JSON.stringify({ error: "Too many requests" }), {
    status: 429,
    headers: {
      "Content-Type": "application/json",
      "Retry-After": retry,
      ...extraHeaders,
    },
  });
}
