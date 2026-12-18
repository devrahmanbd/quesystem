// Client-side error capture.
//
// History: this module only forwarded to Lovable's in-page event bus
// (absent in the self-hosted production build) and, if VITE_SENTRY_DSN
// was set at build time (it is not), POSTed a non-Sentry payload to it.
// Real browser errors therefore never reached GlitchTip or
// platform_errors through this path — only ErrorTracker's window
// listeners did, and handled errors (error boundaries, workspace
// verification screens, manual captureClientError call sites) went
// nowhere. The 2026-12-17 owner walkthrough produced zero client error
// rows despite visible failures.
//
// Now captureClientError beacons to the reportClientError server
// function, which persists to platform_errors (source="client", the
// metric/alert source) and forwards non-hydration errors to GlitchTip
// project "que". Context is privacy-safe by construction: route
// pathname only (no query string), persona scope enum, release and
// environment. No user id, email, tenant name or form data is sent;
// the server additionally scrubs context through sanitizeErrorContext.
import { reportLovableError } from "./lovable-error-reporting";

const RELEASE =
  (import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ||
  (import.meta.env.VITE_APP_VERSION as string | undefined) ||
  "unknown";
const ENVIRONMENT =
  (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ||
  (import.meta.env.MODE as string | undefined) ||
  "production";
const PROJECT_NAME = (import.meta.env.VITE_PROJECT_NAME as string | undefined) || "que";

const REPORT_WINDOW_MS = 60_000;
const MAX_REPORTS_PER_WINDOW = 6;
const seen = new Set<string>();
let reportTimestamps: number[] = [];

function safeRoute(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.location.pathname;
  } catch {
    return undefined;
  }
}

function safePersona(): string | undefined {
  try {
    const raw = window.localStorage.getItem("que-persona-scope");
    return raw === "manage" || raw === "customer" ? raw : undefined;
  } catch {
    return undefined;
  }
}

function redactText(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(
      /\b(?:bearer\s+)?(?:eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9._-]+|[a-zA-Z0-9_-]{32,})\b/gi,
      "[secret]",
    );
}

// Window-level error/unhandledrejection listeners are owned by
// ErrorTracker (mounted in the root route), which reports through the
// same server function with its own dedupe. Registering a second pair
// here would double-report every unhandled error, so initSentry is now
// intentionally a no-op kept for the existing root-route call site.
export function initSentry() {
  return;
}

export function captureClientError(err: unknown, context: Record<string, unknown> = {}) {
  const error = err instanceof Error ? err : new Error(String(err));
  const enriched = {
    ...context,
    project: PROJECT_NAME,
    release: RELEASE,
    environment: ENVIRONMENT,
    route: safeRoute(),
    persona: safePersona(),
  };
  try {
    reportLovableError(error, enriched);
  } catch {
    /* noop */
  }
  if (typeof window === "undefined") return;

  const message = redactText(error.message || "Unknown error").slice(0, 2000);
  const key = `${message}:${enriched.route ?? ""}`;
  if (seen.has(key)) return;
  const now = Date.now();
  reportTimestamps = reportTimestamps.filter((t) => now - t < REPORT_WINDOW_MS);
  if (reportTimestamps.length >= MAX_REPORTS_PER_WINDOW) return;
  seen.add(key);
  reportTimestamps.push(now);

  // Dynamic import keeps the server-function client out of the initial
  // bundle path for this module and avoids an import cycle.
  void import("./observability.functions")
    .then(({ reportClientError }) =>
      reportClientError({
        data: {
          level: "error",
          message,
          stack: error.stack ? redactText(error.stack).slice(0, 8000) : undefined,
          url: enriched.route,
          context: enriched,
        },
      }),
    )
    .catch(() => {
      // Best-effort telemetry: a failed report must never surface as a
      // second error in the customer's session.
    });
}
