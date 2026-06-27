import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// OWASP-aligned security headers applied to every response.
// CSP intentionally permissive for inline scripts (GTM, Sentry init) — tighten
// further with nonces if/when those are removed.
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(self), payment=(self), interest-cohort=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "X-DNS-Prefetch-Control": "on",
  "Content-Security-Policy": [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://*.sentry.io https://js.stripe.com https://maps.googleapis.com",
    "connect-src 'self' https: wss:",
    "frame-src 'self' https://www.googletagmanager.com https://js.stripe.com https://hooks.stripe.com https://www.google.com",
    "form-action 'self'",
    "worker-src 'self' blob:",
  ].join("; "),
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

const securityHeadersMiddleware = createMiddleware().server(async ({ next, request }) => {
  const response = await next();
  const res = (response as any)?.response as Response | undefined;
  if (!res || typeof res.headers?.set !== "function") return response;
  const url = new URL(request.url);
  const isPublicApi = url.pathname.startsWith("/api/public/");
  const headers = isPublicApi ? BASELINE_HEADERS : SECURITY_HEADERS;
  // Embeddable widget JS must be loadable cross-origin — relax XFO for that single route.
  const isEmbedJs = url.pathname.startsWith("/api/public/embed/");
  for (const [k, v] of Object.entries(headers)) {
    if (isEmbedJs && k === "X-Frame-Options") continue;
    if (!res.headers.has(k)) res.headers.set(k, v);
  }
  return response;
});


export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, securityHeadersMiddleware],
}));
