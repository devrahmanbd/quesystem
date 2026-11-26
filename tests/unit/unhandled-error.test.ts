/**
 * Middleware error reporting (Protect round, 2026-11-26).
 *
 * The global request error middleware in src/start.ts delegates its catch
 * branch to resolveMiddlewareError. These tests pin the exactly-once
 * contract at the reporter boundary:
 * - an unhandled error is reported exactly once and answered with a 500;
 * - a deliberate HTTP error (statusCode) is rethrown untouched and never
 *   reported;
 * - a failing reporter can never break the 500 response.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/adapters/errors", () => ({
  captureServerError: vi.fn(async () => {}),
}));
vi.mock("@/lib/error-page", () => ({
  renderErrorPage: () => "<html>err-page</html>",
}));

import { resolveMiddlewareError, isStatusCodeError } from "@/lib/unhandled-error.server";
import { captureServerError } from "@/lib/adapters/errors";

const reporter = vi.mocked(captureServerError);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resolveMiddlewareError", () => {
  it("reports an unhandled error exactly once and returns the 500 page", async () => {
    const err = new Error("boom");
    const outcome = await resolveMiddlewareError(err, "/dashboard/today");
    expect(outcome.handled).toBe(true);
    if (!outcome.handled) throw new Error("unreachable");
    expect(outcome.response.status).toBe(500);
    expect(await outcome.response.text()).toContain("err-page");
    expect(reporter).toHaveBeenCalledTimes(1);
    expect(reporter).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "boom",
        path: "/dashboard/today",
        level: "error",
        context: { origin: "request-error-middleware" },
      }),
    );
    const arg = reporter.mock.calls[0][0];
    expect(typeof arg.stack).toBe("string");
  });

  it("rethrows statusCode errors untouched and never reports them", async () => {
    const err = Object.assign(new Error("deliberate"), { statusCode: 404 });
    const outcome = await resolveMiddlewareError(err, "/missing");
    expect(outcome.handled).toBe(false);
    expect(reporter).not.toHaveBeenCalled();
  });

  it("reports non-Error throws with their string form and no stack", async () => {
    const outcome = await resolveMiddlewareError("string failure", "/x");
    expect(outcome.handled).toBe(true);
    expect(reporter).toHaveBeenCalledTimes(1);
    expect(reporter).toHaveBeenCalledWith(
      expect.objectContaining({ message: "string failure", stack: undefined }),
    );
  });

  it("still returns the 500 page when the reporter itself fails", async () => {
    reporter.mockRejectedValueOnce(new Error("reporter down"));
    const outcome = await resolveMiddlewareError(new Error("boom"), "/x");
    expect(outcome.handled).toBe(true);
    if (!outcome.handled) throw new Error("unreachable");
    expect(outcome.response.status).toBe(500);
  });
});

describe("isStatusCodeError", () => {
  it("matches only objects carrying statusCode", () => {
    expect(isStatusCodeError({ statusCode: 500 })).toBe(true);
    expect(isStatusCodeError(new Error("x"))).toBe(false);
    expect(isStatusCodeError(null)).toBe(false);
    expect(isStatusCodeError("statusCode")).toBe(false);
  });
});
