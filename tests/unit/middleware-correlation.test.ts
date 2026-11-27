/**
 * Middleware correlation join (Phase 01 observability, 2026-11-27).
 *
 * The request-error middleware writes one journal line per unhandled
 * error and reports the same error to the server error store. These
 * tests pin the join: the correlation id printed in the journal line is
 * the SAME id carried on the reported event — so a Loki line and a
 * GlitchTip / platform_errors record of one failure can be matched
 * without guessing. Deliberate (statusCode) errors stay silent: no
 * journal line, no report, exactly as before.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/adapters/errors", () => ({
  captureServerError: vi.fn(async () => {}),
}));
vi.mock("@/lib/error-page", () => ({
  renderErrorPage: () => "<html>err-page</html>",
}));

import { resolveMiddlewareError } from "@/lib/unhandled-error.server";
import { captureServerError } from "@/lib/adapters/errors";

const reporter = vi.mocked(captureServerError);
const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function loggedCorrelationId(): string {
  const firstArg = errorSpy.mock.calls[0][0];
  expect(typeof firstArg).toBe("string");
  const match = (firstArg as string).match(/correlation_id=([0-9a-f-]{36})/i);
  expect(match).not.toBeNull();
  return match![1];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("resolveMiddlewareError correlation", () => {
  it("logs and reports the same correlation id for one error", async () => {
    const err = new Error("boom");
    const outcome = await resolveMiddlewareError(err, "/dashboard/today");
    expect(outcome.handled).toBe(true);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    // The original error object still reaches the journal (stack intact).
    expect(errorSpy.mock.calls[0][1]).toBe(err);
    const logged = loggedCorrelationId();
    expect(logged).toMatch(UUID_RE);
    expect(reporter).toHaveBeenCalledTimes(1);
    const event = reporter.mock.calls[0][0] as any;
    expect(event.correlationId).toBe(logged);
    // The pinned context shape from the Protect round is unchanged.
    expect(event.context).toEqual({ origin: "request-error-middleware" });
  });

  it("gives consecutive errors different correlation ids", async () => {
    await resolveMiddlewareError(new Error("one"), "/a");
    const first = loggedCorrelationId();
    errorSpy.mockClear();
    reporter.mockClear();
    await resolveMiddlewareError(new Error("two"), "/b");
    const second = loggedCorrelationId();
    expect(second).not.toBe(first);
    expect((reporter.mock.calls[0][0] as any).correlationId).toBe(second);
  });

  it("statusCode errors produce no journal line and no report", async () => {
    const err = Object.assign(new Error("deliberate"), { statusCode: 404 });
    const outcome = await resolveMiddlewareError(err, "/missing");
    expect(outcome.handled).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(reporter).not.toHaveBeenCalled();
  });
});
