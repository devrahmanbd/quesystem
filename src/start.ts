import { webcrypto } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

import { createStart, createMiddleware } from "@tanstack/react-start";

import { resolveMiddlewareError } from "@/lib/unhandled-error.server";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { checkServerFnOrigin, forbidden } from "@/lib/csrf.server";
import { publishCspNonceStorage } from "@/lib/csp-nonce";

// Outermost: HTTP metrics (5xx rate + per-route latency). Records after
// the inner error middleware has converted unhandled errors to the 500
// page, so the recorded status is the status the customer received.
// Recording is in-memory and failure-isolated — telemetry must never
// break a request.
const httpMetricsMiddleware = createMiddleware().server(async ({ next, request }) => {
  const startedAt = Date.now();
  let pathname = "/";
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    /* keep default */
  }
  const record = async (status: number) => {
    try {
      const { recordHttpRequest } = await import("@/lib/http-metrics.server");
      recordHttpRequest({
        method: request.method,
        pathname,
        status,
        durationMs: Date.now() - startedAt,
      });
    } catch {
      /* telemetry is best-effort */
    }
  };
  try {
    const response = await next();
    await record(response.response?.status ?? 200);
    return response;
  } catch (error) {
    await record(500);
    throw error;
  }
});

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  try {
    return await next();
  } catch (error) {
    // Decision + reporting live in resolveMiddlewareError (unit-tested):
    // statusCode errors rethrow untouched; anything else is reported to the
    // server error store exactly once and answered with the 500 page.
    let path: string | undefined;
    try {
      path = new URL(request.url).pathname;
    } catch {
      path = undefined;
    }
    const outcome = await resolveMiddlewareError(error, path);
    if (!outcome.handled) throw error;
    return outcome.response;
  }
});

// OWASP-aligned security headers applied to every response. The script-src CSP
// uses a per-request nonce + 'strict-dynamic' so injected inline scripts are
// blocked even though GTM/Stripe still load (they are pulled in by a
// nonce-bearing script, which strict-dynamic trusts transitively).
//
// Audit fix 2026-12-19 (CSP self-defeat): the policy previously also carried
// `https:` and `'unsafe-inline'` in script-src (contradicting its own
// comment) and the middleware regex-injected the nonce into EVERY
// script/style tag in the HTML, blessing injected markup. Now the nonce is
// propagated only through TanStack Router's native ssr.nonce (see
// src/lib/csp-nonce.ts + src/router.tsx), script-src has no unsafe
// allowances, and connect-src is an allowlist instead of https:/wss: any.
// style-src keeps 'unsafe-inline': React style attributes, BrandStyle, and
// tenant theme <style> tags require it, and a style nonce would disable
// style attributes entirely. Inline style is a defacement risk, not script
// execution; tenant CSS values are validated in brand-style.tsx.
export function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    // Tenant/gallery images are arbitrary https URLs by design.
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    // Inline styles remain for Tailwind/CSS-in-JS; remote stylesheet origins are not permitted.
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    // Supabase (quebase.qubickle.com REST/Realtime), GTM/GA, Stripe.
    "connect-src 'self' https://*.qubickle.com wss://*.qubickle.com https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://js.stripe.com https://api.stripe.com https://*.sentry.io https://*.ingest.sentry.io",
    "frame-src 'self' https://www.googletagmanager.com https://js.stripe.com https://hooks.stripe.com https://www.google.com",
    "form-action 'self'",
    "worker-src 'self' blob:",
  ].join("; ");
}

const STATIC_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(self), payment=(self), interest-cohort=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "X-DNS-Prefetch-Control": "on",
};

// Minimal always-on headers safe for every response type (HTML, JSON, JS, XML, SVG).
// Public API routes get these but skip the full HTML-oriented CSP, which would
// break webhooks / SCIM / OAuth callers that don't render in a browser context.
const BASELINE_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
};

function randomNonce(): string {
  const bytes = new Uint8Array(16);
  (globalThis.crypto ?? webcrypto).getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/=+$/, "");
}

// Per-request nonce storage, read by src/router.tsx via src/lib/csp-nonce.ts
// so the framework stamps the nonce only on tags it emits. This module is
// also in the client bundle (function middleware), where node:async_hooks
// is an externalized shim whose AsyncLocalStorage is not a constructor —
// guard construction and fall back to a no-op store there; the server
// bundle gets the real AsyncLocalStorage.
function createCspNonceStorage(): AsyncLocalStorage<string> {
  try {
    return new AsyncLocalStorage<string>();
  } catch {
    return {
      getStore: () => undefined,
      run: (_nonce: string, fn: () => unknown) => fn(),
    } as unknown as AsyncLocalStorage<string>;
  }
}
const cspNonceStorage = createCspNonceStorage();
publishCspNonceStorage(cspNonceStorage);

const securityHeadersMiddleware = createMiddleware().server(async ({ next, request }) => {
  const nonce = randomNonce();
  const response = await cspNonceStorage.run(nonce, () => next());
  const res = response.response;
  if (!res || typeof res.headers?.set !== "function") return response;
  const url = new URL(request.url);
  const isPublicApi = url.pathname.startsWith("/api/public/");
  const isEmbedJs = url.pathname.startsWith("/api/public/embed/");

  if (isPublicApi) {
    for (const [k, v] of Object.entries(BASELINE_HEADERS)) {
      if (isEmbedJs && k === "X-Frame-Options") continue;
      if (!res.headers.has(k)) res.headers.set(k, v);
    }
    return response;
  }

  for (const [k, v] of Object.entries(STATIC_SECURITY_HEADERS)) {
    if (!res.headers.has(k)) res.headers.set(k, v);
  }

  res.headers.set("Content-Security-Policy", buildCsp(nonce));
  // No HTML rewriting: framework tags already carry the nonce from
  // router.options.ssr.nonce, and anything else in the markup (stored or
  // reflected) must NOT be blessed with it.
  return response;
});

// Origin guard for TanStack Start server functions (/_serverFn/).
//
// The public API routes each call checkOrigin from @/lib/csrf.server, but
// /_serverFn/ POSTs never reached it: the framework applies its built-in
// CSRF middleware to serverFn requests only when NO start instance is
// registered, and this file registers one. This middleware closes that gap
// with QUE's own guard (same host comparison, same CSRF_ALLOWED_ORIGINS
// allowlist, same fail-closed missing-origin / bypass-disabled rejections,
// same 403 JSON shape as the public API). It runs after the security-headers
// middleware so a rejected 403 still leaves with the standard security
// headers. GET/HEAD server functions pass through untouched; the guard only
// gates state-changing RPCs. A same-origin request calls next() unchanged,
// so session handling downstream is exactly as before.
const serverFnOriginGuardMiddleware = createMiddleware().server(async ({ next, request }) => {
  const result = checkServerFnOrigin(request);
  if (!result.ok) return forbidden(result.reason);
  return next();
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [
    httpMetricsMiddleware,
    errorMiddleware,
    securityHeadersMiddleware,
    serverFnOriginGuardMiddleware,
  ],
}));
