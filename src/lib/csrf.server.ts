// Server-only origin guard for state-changing public endpoints.
//
// Cross-origin access is allowlist-only. There is intentionally no production
// wildcard bypass: embed telemetry must use an origin configured through
// CSRF_ALLOWED_ORIGINS and must not be treated as authenticated state change.

export type CsrfResult = { ok: true } | { ok: false; reason: string };

type OriginOptions = { allowNoOrigin?: boolean };

function hostOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

function envAllowedHosts(): string[] {
  return (process.env.CSRF_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => hostOf(value.trim()) ?? value.trim().toLowerCase())
    .filter(Boolean);
}

function allowedHosts(request: Request): Set<string> {
  const selfHost = hostOf(`https://${request.headers.get("host") ?? ""}`);
  return new Set([selfHost, ...envAllowedHosts()].filter(Boolean) as string[]);
}

export function requestOrigin(request: Request): string | null {
  return hostOf(request.headers.get("origin")) ?? hostOf(request.headers.get("referer"));
}

export function isAllowedOrigin(request: Request): boolean {
  const origin = requestOrigin(request);
  return origin != null && allowedHosts(request).has(origin);
}

export function corsHeaders(request: Request): Record<string, string> {
  const origin = hostOf(request.headers.get("origin"));
  if (!origin || !allowedHosts(request).has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": request.headers.get("origin") ?? origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    Vary: "Origin",
  };
}

export function checkOrigin(request: Request, opts: OriginOptions = {}): CsrfResult {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD") return { ok: true };

  const origin = requestOrigin(request);
  if (!origin) {
    if (opts.allowNoOrigin) return { ok: true };
    return { ok: false, reason: "missing-origin" };
  }

  // A legacy bypass variable must never silently weaken production security.
  if (process.env.CSRF_ALLOW_ANY === "1") {
    return { ok: false, reason: "global-origin-bypass-disabled" };
  }

  if (allowedHosts(request).has(origin)) return { ok: true };
  return { ok: false, reason: "origin-not-allowed" };
}

export function forbidden(reason: string, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify({ error: "Forbidden", reason }), {
    status: 403,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}
