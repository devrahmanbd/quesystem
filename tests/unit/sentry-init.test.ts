import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { reportLovableError } from "../../src/lib/lovable-error-reporting";

vi.mock("../../src/lib/lovable-error-reporting", () => ({
  reportLovableError: vi.fn(),
}));

describe("sentry-init", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve({})),
    );
    vi.stubGlobal("window", {
      addEventListener: vi.fn(),
      location: { href: "http://localhost/" },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe("initSentry", () => {
    it("should register error and unhandledrejection event listeners on window", async () => {
      const { initSentry } = await import("../../src/lib/sentry-init");
      initSentry();

      expect(window.addEventListener).toHaveBeenCalledWith("error", expect.any(Function));
      expect(window.addEventListener).toHaveBeenCalledWith(
        "unhandledrejection",
        expect.any(Function),
      );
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

    it("should not call fetch if VITE_SENTRY_DSN is empty", async () => {
      const { captureClientError } = await import("../../src/lib/sentry-init");
      captureClientError(new Error("test error"));
      expect(fetch).not.toHaveBeenCalled();
    });

    it("should call fetch with correct payload if VITE_SENTRY_DSN is set", async () => {
      vi.stubEnv("VITE_SENTRY_DSN", "https://sentry.io/123");
      vi.stubEnv("VITE_SENTRY_RELEASE", "v1.0.0");
      vi.stubEnv("VITE_SENTRY_ENVIRONMENT", "test-env");
      vi.stubEnv("VITE_PROJECT_NAME", "test-project");

      // We must reset modules so the module-level constants pick up the new env vars
      vi.resetModules();

      const { captureClientError } = await import("../../src/lib/sentry-init");
      const err = new Error("fetch error");
      captureClientError(err, { extra: "data" });

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(
        "https://sentry.io/123",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: expect.any(String),
        }),
      );

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      const payload = JSON.parse(fetchCall[1]!.body as string);

      expect(payload).toMatchObject({
        message: "fetch error",
        stack: expect.any(String),
        context: {
          extra: "data",
          project: "test-project",
          release: "v1.0.0",
          environment: "test-env",
        },
        release: "v1.0.0",
        environment: "test-env",
        project: "test-project",
        tags: {
          project: "test-project",
          release: "v1.0.0",
          environment: "test-env",
        },
        ts: expect.any(String),
        url: typeof location !== "undefined" ? location.href : "",
      });
    });

    it("should swallow errors thrown during fetch", async () => {
      vi.stubEnv("VITE_SENTRY_DSN", "https://sentry.io/123");
      vi.resetModules();
      vi.mocked(fetch).mockImplementationOnce(() => {
        throw new Error("network error");
      });

      const { captureClientError } = await import("../../src/lib/sentry-init");
      expect(() => captureClientError(new Error("test error"))).not.toThrow();
    });
  });
});
