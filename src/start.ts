import { webcrypto } from "node:crypto";

import { createStart, createMiddleware } from "@tanstack/react-start";

import { resolveMiddlewareError } from "@/lib/unhandled-error.server";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { checkServerFnOrigin, forbidden } from "@/lib/csrf.server";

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
// uses a per-request nonce + 'strict-dynamic' so DOM-based XSS via injected
// inline scripts is blocked even though GTM/Stripe/Sentry still load.
// 9.14: removed 'unsafe-inline' and 'unsafe-eval' from script-src.
function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    // Inline styles remain for Tailwind/CSS-in-JS; remote stylesheet origins are not permitted.
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-inline'`,
    "connect-src 'self' https: wss:",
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

const securityHeadersMiddleware = createMiddleware().server(async ({ next, request }) => {
  const response = await next();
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

  const nonce = randomNonce();
  res.headers.set("Content-Security-Policy", buildCsp(nonce));

  // Rewrite HTML responses so React/GTM/Stripe script tags carry the nonce.
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("text/html")) {
    try {
      const body = await res.text();
      const rewritten = body
        .replace(/<script(?![^>]*\bnonce=)/g, `<script nonce="${nonce}"`)
        .replace(/<style(?![^>]*\bnonce=)/g, `<style nonce="${nonce}"`);
      const newHeaders = new Headers(res.headers);
      newHeaders.delete("content-length");
      response.response = new Response(rewritten, {
        status: res.status,
        statusText: res.statusText,
        headers: newHeaders,
      });
    } catch {
      // streaming/binary body — leave CSP header as-is.
    }
  }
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
