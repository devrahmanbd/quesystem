// Server-only rate limiter backed by Postgres (no Redis required).
// Use inside `/api/public/*` handlers.

export type RateLimitResult = { ok: boolean; remaining?: number };

// Buckets that protect credential / account-takeover surfaces. These MUST
// fail closed when the rate-limit infra is unavailable.
const FAIL_CLOSED_PREFIXES = [
  "auth",
  "login",
  "signin",
  "signup",
  "password",
  "mfa",
  "otp",
  "magic",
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

export async function rateLimit(opts: {
  bucket: string;
  key: string;
  limit: number;
  windowSec: number;
  /** Explicitly opt out only for non-security telemetry that can be dropped. */
  failureMode?: "open" | "closed";
}): Promise<RateLimitResult> {
  const sensitive = isSensitive(opts.bucket);
  const failureMode = opts.failureMode ?? "closed";

  if (breakerOpen()) {
    // Circuit open: do not touch unavailable backing stores. Browser writes,
    // authentication, and payment-adjacent buckets fail closed by default.
    if (failureMode === "closed" || sensitive) {
      console.warn("[rate-limit] breaker-open fail-closed", opts.bucket);
      return { ok: false };
    }
    return { ok: true };
  }

  // Preferred path: Redis token bucket via the cache adapter.
  try {
    const { cacheDriver, cacheIncrWindow } = await import("@/lib/adapters/cache");
    if (cacheDriver() === "redis") {
      const window = Math.floor(Date.now() / 1000 / opts.windowSec);
      const hits = await cacheIncrWindow(
        `rl:${opts.bucket}:${opts.key}:${window}`,
        opts.windowSec,
      );
      if (hits != null) {
        recordSuccess();
        return { ok: hits <= opts.limit, remaining: Math.max(0, opts.limit - hits) };
      }
    }
  } catch (e) {
    console.warn("[rate-limit] redis path failed, falling back", (e as Error).message);
  }

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any).rpc("check_rate_limit", {
      _bucket: opts.bucket,
      _key: opts.key,
      _limit: opts.limit,
      _window_seconds: opts.windowSec,
    });
    if (error) {
      recordFailure();
      console.warn("[rate-limit] rpc error", error.message);
      return { ok: failureMode === "open" && !sensitive };
    }
    recordSuccess();
    return { ok: Boolean(data) };
  } catch (e) {
    recordFailure();
    console.warn("[rate-limit] exception", (e as Error).message);
    return { ok: !sensitive };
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
