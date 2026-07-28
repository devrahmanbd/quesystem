// Lightweight Sentry-style error reporting that piggybacks on our existing
// platform_errors logger. If VITE_SENTRY_DSN is set we POST to it directly
// without pulling in the full @sentry/browser bundle.
import { reportLovableError } from "./lovable-error-reporting";

const DSN = (import.meta.env.VITE_SENTRY_DSN as string | undefined) || "";
const RELEASE =
  (import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ||
  (import.meta.env.VITE_APP_VERSION as string | undefined) ||
  "unknown";
const ENVIRONMENT =
  (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ||
  (import.meta.env.MODE as string | undefined) ||
  "production";
const PROJECT_NAME = (import.meta.env.VITE_PROJECT_NAME as string | undefined) || "que";

export function initSentry() {
  if (typeof window === "undefined") return;
  window.addEventListener("error", (e) => captureClientError(e.error || e.message));
  window.addEventListener("unhandledrejection", (e) => captureClientError(e.reason));
}

export function captureClientError(err: unknown, context: Record<string, unknown> = {}) {
  const enriched = {
    ...context,
    project: PROJECT_NAME,
    release: RELEASE,
    environment: ENVIRONMENT,
  };
  try {
    reportLovableError(err instanceof Error ? err : new Error(String(err)), enriched);
  } catch {
    /* noop */
  }
  if (!DSN || typeof fetch === "undefined") return;
  try {
    const payload = {
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
      context: enriched,
      release: RELEASE,
      environment: ENVIRONMENT,
      project: PROJECT_NAME,
      tags: { project: PROJECT_NAME, release: RELEASE, environment: ENVIRONMENT },
      ts: new Date().toISOString(),
      url: typeof location !== "undefined" ? location.href : "",
    };
    fetch(DSN, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* noop */
  }
}
