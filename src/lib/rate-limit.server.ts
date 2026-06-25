// Server-only rate limiter backed by Postgres (no Redis required).
// Use inside `/api/public/*` handlers.

export type RateLimitResult = { ok: boolean; remaining?: number };

export async function rateLimit(opts: {
  bucket: string;
  key: string;
  limit: number;
  windowSec: number;
}): Promise<RateLimitResult> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any).rpc("check_rate_limit", {
      _bucket: opts.bucket,
      _key: opts.key,
      _limit: opts.limit,
      _window_seconds: opts.windowSec,
    });
    if (error) {
      // Fail open: never block traffic if the rate-limit infra is down.
      console.warn("[rate-limit] rpc error", error.message);
      return { ok: true };
    }
    return { ok: Boolean(data) };
  } catch (e) {
    console.warn("[rate-limit] fail-open", (e as Error).message);
    return { ok: true };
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
