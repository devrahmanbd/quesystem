import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { reportLovableError } from "@/lib/lovable-error-reporting";

describe("reportLovableError", () => {
  let originalWindow: typeof globalThis.window;

  beforeEach(() => {
    // Save original window object to restore it later
    originalWindow = global.window;

    // Setup clean window mock for each test
    global.window = {
      location: { pathname: "/test-route" },
    } as unknown as Window & typeof globalThis;
  });

  afterEach(() => {
    // Restore original window object
    global.window = originalWindow;
    vi.restoreAllMocks();
  });

  it("should do nothing if window is undefined", () => {
    // @ts-expect-error - simulating non-browser environment
    global.window = undefined;

    expect(() => {
      reportLovableError(new Error("Test error"));
    }).not.toThrow();
  });

  it("should not throw if __lovableEvents is not defined on window", () => {
    expect(() => {
      reportLovableError(new Error("Test error"));
    }).not.toThrow();
  });

  it("should not throw if captureException is not defined on __lovableEvents", () => {
    global.window.__lovableEvents = {};

    expect(() => {
      reportLovableError(new Error("Test error"));
    }).not.toThrow();
  });

  it("should call captureException with correct parameters when available", () => {
    const captureExceptionMock = vi.fn();
    global.window.__lovableEvents = {
      captureException: captureExceptionMock,
    };

    const testError = new Error("Test error");
    reportLovableError(testError);

    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock).toHaveBeenCalledWith(
      testError,
      {
        source: "react_error_boundary",
        route: "/test-route",
      },
      {
        mechanism: "react_error_boundary",
        handled: false,
        severity: "error",
      },
    );
  });

  it("should merge custom context with default context", () => {
    const captureExceptionMock = vi.fn();
    global.window.__lovableEvents = {
      captureException: captureExceptionMock,
    };

    const testError = new Error("Test error");
    const customContext = { boundary: "custom_boundary", additionalData: 123 };

    reportLovableError(testError, customContext);

    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock).toHaveBeenCalledWith(
      testError,
      {
        source: "react_error_boundary",
        route: "/test-route",
        boundary: "custom_boundary",
        additionalData: 123,
      },
      {
        mechanism: "react_error_boundary",
        handled: false,
        severity: "error",
      },
    );
  });

  it("should allow custom context to override default context properties", () => {
    const captureExceptionMock = vi.fn();
    global.window.__lovableEvents = {
      captureException: captureExceptionMock,
    };

    const testError = new Error("Test error");
    const customContext = { source: "custom_source", route: "/custom-route" };

    reportLovableError(testError, customContext);

    expect(captureExceptionMock).toHaveBeenCalledTimes(1);
    expect(captureExceptionMock).toHaveBeenCalledWith(
      testError,
      {
        source: "custom_source",
        route: "/custom-route",
      },
      {
        mechanism: "react_error_boundary",
        handled: false,
        severity: "error",
      },
    );
  });
});
