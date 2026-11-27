// Unhandled-error resolution for the global request error middleware
// (src/start.ts). Extracted into a server module so the decision — which
// errors are rethrown untouched and which become a reported 500 — is
// unit-testable with the reporter boundary mocked.
//
// Reporting contract (exactly-once, by construction):
// - Errors carrying a `statusCode` are deliberate HTTP errors. They are
//   rethrown untouched and are NEVER reported here — they were not logged
//   before this change either.
// - Any other error that reaches the middleware has, by definition,
//   propagated uncaught past every handler. It is reported exactly once,
//   here, and answered with the rendered 500 page.
// - Explicit captureServerError call sites (currently only the
//   tenant-domain-verify cron route) report events they then HANDLE: the
//   cron calls it for a non-exception warning condition and catches its own
//   exceptions into a Response without rethrowing. A handled event never
//   reaches this middleware, and an uncaught event was never reported by a
//   call site — the two paths are disjoint, so no error is reported twice.
//
// Correlation contract (Phase 01 observability, 2026-11-27):
// - Each reported error gets one correlation UUID, generated here. It is
//   written into the journal line below AND carried on the reported event
//   (ErrorEvent.correlationId), so the Loki journal line and the stored
//   event (GlitchTip tag / platform_errors context) join on it.
// - The id is generated here rather than inside the adapter because the
//   journal line is written before the report is sent. The adapter
//   honors a supplied id and generates one for callers that supply none.

import { captureServerError } from "@/lib/adapters/errors";
import { renderErrorPage } from "@/lib/error-page";

export type MiddlewareErrorOutcome =
  | { handled: false }
  | { handled: true; response: Response };

export function isStatusCodeError(error: unknown): boolean {
  return error != null && typeof error === "object" && "statusCode" in error;
}

export async function resolveMiddlewareError(
  error: unknown,
  path?: string,
): Promise<MiddlewareErrorOutcome> {
  if (isStatusCodeError(error)) {
    return { handled: false };
  }
  const correlationId = crypto.randomUUID();
  console.error(`[request-error] correlation_id=${correlationId}`, error);
  try {
    await captureServerError({
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      path,
      level: "error",
      correlationId,
      context: { origin: "request-error-middleware" },
    });
  } catch {
    // captureServerError is built to never throw (both of its branches —
    // GlitchTip send and platform_errors fallback — are internally guarded).
    // This catch is belt-and-braces: a reporting failure must never mask or
    // replace the 500 response.
  }
  return {
    handled: true,
    response: new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    }),
  };
}
