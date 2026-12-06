/**
 * Client-error context + hydration classification (Protect round,
 * 2026-11-26). platform_errors rows from the browser path carried
 * context = NULL on every row, and 317/318 staging rows were the React
 * hydration family. These tests pin the server-derived context shape and
 * the classification rules so hydration noise is separable from real
 * client failures at query time.
 */
import { describe, it, expect } from "vitest";
import {
  classifyClientError,
  classifyUserAgent,
  buildClientErrorContext,
} from "@/lib/client-error-context.server";

describe("classifyClientError", () => {
  it("classifies the minified React hydration codes as hydration", () => {
    for (const code of ["418", "419", "422", "520"]) {
      expect(
        classifyClientError(
          `Minified React error #${code}; visit https://react.dev/errors/${code} for the full message`,
        ),
      ).toBe("hydration");
    }
  });

  it("classifies development hydration messages as hydration", () => {
    expect(
      classifyClientError(
        "Hydration failed because the initial UI does not match what was rendered on the server",
      ),
    ).toBe("hydration");
    expect(classifyClientError("Text content does not match server-rendered HTML")).toBe(
      "hydration",
    );
    expect(
      classifyClientError(
        "A tree hydrated but some attributes of the server rendered HTML didn't match the client properties",
      ),
    ).toBe("hydration");
  });

  it("detects hydration from the stack when the message is generic", () => {
    expect(classifyClientError("Error", "Error\n at hydrate (Minified React error #422)")).toBe(
      "hydration",
    );
  });

  it("classifies genuine client errors as other", () => {
    expect(
      classifyClientError("TypeError: Cannot read properties of undefined (reading 'id')"),
    ).toBe("other");
    expect(classifyClientError("Failed to fetch")).toBe("other");
    expect(classifyClientError("ChunkLoadError: Loading chunk 42 failed")).toBe("other");
    // A non-hydration React code must not be swept into the family.
    expect(
      classifyClientError("Minified React error #321; visit https://react.dev/errors/321"),
    ).toBe("other");
  });
});

describe("classifyUserAgent", () => {
  it("classifies the coarse classes", () => {
    expect(
      classifyUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
      ),
    ).toBe("mobile");
    expect(
      classifyUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
      ),
    ).toBe("desktop");
    expect(
      classifyUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"),
    ).toBe("bot");
    expect(classifyUserAgent("curl/8.5.0")).toBe("bot");
    expect(classifyUserAgent(undefined)).toBe("unknown");
    expect(classifyUserAgent("")).toBe("unknown");
  });
});

describe("buildClientErrorContext", () => {
  it("produces kind, route and uaClass when the client sent nothing", () => {
    const ctx = buildClientErrorContext({
      message: "Minified React error #419; visit https://react.dev/errors/419",
      url: "https://que.example/dashboard/today",
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0",
    });
    expect(ctx).toEqual({
      kind: "hydration",
      route: "https://que.example/dashboard/today",
      uaClass: "desktop",
    });
  });

  it("preserves client context keys but derived fields are authoritative", () => {
    const ctx = buildClientErrorContext({
      message: "TypeError: boom",
      url: null,
      clientContext: { release: "abc", kind: "hydration", custom: 1 },
    });
    expect(ctx).toEqual({
      release: "abc",
      custom: 1,
      kind: "other",
      route: null,
      uaClass: "unknown",
    });
  });
});
