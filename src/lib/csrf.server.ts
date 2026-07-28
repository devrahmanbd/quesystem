// Server-only CSRF / origin guard for `/api/public/*` state-changing endpoints.
//
// Mitigates: missing CSRF tokens + wildcard CORS on embed/newsletter/track
// endpoints enabling cross-origin state-changing attacks.
//
// Strategy:
//   1) For browser-initiated POSTs we require the request `Origin` (or
//      `Referer`) host to match an allow-list:
//        - the request host itself (same-origin SPA calls)
//        - any host in CSRF_ALLOWED_ORIGINS (comma-separated env)
//        - "*" only if explicitly opted in via CSRF_ALLOW_ANY=1 (the embed
//          widget, which is rendered cross-origin by design AND is already
//          scoped to non-mutating tenant data).
//   2) For server-to-server / webhook callers we accept missing Origin only
//      when the route opts in via `allowNoOrigin: true` (those routes must
//      verify a signature or shared secret themselves).
//
// Pair with rateLimit() and route-level signature checks. This is defense in
// depth, not a replacement for signature verification on webhooks.

export type CsrfResult = { ok: true } | { ok: false; reason: string };

function hostOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

function envAllowedHosts(): string[] {
  const raw = process.env.CSRF_ALLOWED_ORIGINS ?? "";
  return raw
    .split(",")
    .map((s) => hostOf(s.trim()) ?? s.trim().toLowerCase())
    .filter(Boolean);
}

export function checkOrigin(
  request: Request,
  opts: { allowNoOrigin?: boolean; allowAny?: boolean } = {},
): CsrfResult {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return { ok: true };

  const origin = hostOf(request.headers.get("origin"));
  const referer = hostOf(request.headers.get("referer"));
  const candidate = origin ?? referer;

  if (!candidate) {
    if (opts.allowNoOrigin) return { ok: true };
    return { ok: false, reason: "missing-origin" };
  }

  if (opts.allowAny || process.env.CSRF_ALLOW_ANY === "1") return { ok: true };

  const selfHost = hostOf(`https://${request.headers.get("host") ?? ""}`) ?? "";
  const allowed = new Set<string>([selfHost, ...envAllowedHosts()].filter(Boolean));
  if (allowed.has(candidate)) return { ok: true };

  return { ok: false, reason: `origin-not-allowed:${candidate}` };
}

export function forbidden(reason: string, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify({ error: "Forbidden", reason }), {
    status: 403,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}
