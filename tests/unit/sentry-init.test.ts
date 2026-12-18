import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { reportLovableError } from "../../src/lib/lovable-error-reporting";

vi.mock("../../src/lib/lovable-error-reporting", () => ({
  reportLovableError: vi.fn(),
}));

const reportClientError = vi.fn(() => Promise.resolve({ ok: true }));
vi.mock("../../src/lib/observability.functions", () => ({
  reportClientError: (...args: unknown[]) => reportClientError(...(args as [])),
}));

describe("sentry-init", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve({})),
    );
    reportClientError.mockClear();
    vi.stubGlobal("window", {
      addEventListener: vi.fn(),
      location: { href: "http://localhost/dashboard", pathname: "/dashboard" },
      localStorage: { getItem: () => "manage" },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe("initSentry", () => {
    it("registers no window listeners (ErrorTracker owns them; a second pair double-reports)", async () => {
      const { initSentry } = await import("../../src/lib/sentry-init");
      initSentry();
      expect(window.addEventListener).not.toHaveBeenCalled();
    });

    it("should do nothing if window is undefined", async () => {
      vi.stubGlobal("window", undefined);
      const { initSentry } = await import("../../src/lib/sentry-init");
      expect(() => initSentry()).not.toThrow();
    });
  });

  describe("captureClientError", () => {
    it("should call reportLovableError with enriched context", async () => {
      const { captureClientError } = await import("../../src/lib/sentry-init");
      const err = new Error("test error");
      captureClientError(err, { extra: "data" });

      expect(reportLovableError).toHaveBeenCalledWith(
        err,
        expect.objectContaining({
          extra: "data",
          project: expect.any(String),
          release: expect.any(String),
          environment: expect.any(String),
        }),
      );
    });

    it("should handle string errors by wrapping them in an Error object", async () => {
      const { captureClientError } = await import("../../src/lib/sentry-init");
      captureClientError("string error");

      expect(reportLovableError).toHaveBeenCalledWith(
        expect.objectContaining({ message: "string error" }),
        expect.any(Object),
      );
    });

    it("should swallow errors thrown by reportLovableError", async () => {
      vi.mocked(reportLovableError).mockImplementationOnce(() => {
        throw new Error("fail");
      });
      const { captureClientError } = await import("../../src/lib/sentry-init");
      expect(() => captureClientError("test error")).not.toThrow();
    });

    it("beacons to reportClientError with route/persona context and no query string", async () => {
      const { captureClientError } = await import("../../src/lib/sentry-init");
      captureClientError(new Error("workspace exploded for a@b.com"), { boundary: "test" });
      await vi.waitFor(() => expect(reportClientError).toHaveBeenCalledTimes(1));
      const arg = reportClientError.mock.calls[0][0] as {
        data: { message: string; url?: string; context: Record<string, unknown> };
      };
      expect(arg.data.message).toBe("workspace exploded for [email]");
      expect(arg.data.url).toBe("/dashboard");
      expect(arg.data.context).toMatchObject({
        boundary: "test",
        route: "/dashboard",
        persona: "manage",
        project: expect.any(String),
      });
      expect(fetch).not.toHaveBeenCalled();
    });

    it("dedupes repeat reports of the same error on the same route", async () => {
      const { captureClientError } = await import("../../src/lib/sentry-init");
      captureClientError(new Error("same failure"));
      captureClientError(new Error("same failure"));
      await vi.waitFor(() => expect(reportClientError).toHaveBeenCalledTimes(1));
    });
  });
});
