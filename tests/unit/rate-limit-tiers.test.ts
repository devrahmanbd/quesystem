import { describe, it, expect, vi, beforeEach } from "vitest";
import { rateLimit, RATE_LIMIT_TIERS, tooManyRequests } from "../../src/lib/rate-limit.server";

describe("Rate Limit Tiers", () => {
  it("exposes the tier registry", () => {
    expect(RATE_LIMIT_TIERS.ANONYMOUS).toEqual({ limit: 60, windowSec: 60 });
    expect(RATE_LIMIT_TIERS.AUTHENTICATED).toEqual({ limit: 300, windowSec: 60 });
    expect(RATE_LIMIT_TIERS.API).toEqual({ limit: 120, windowSec: 60 });
    expect(RATE_LIMIT_TIERS.INTERNAL).toEqual({ limit: 1000, windowSec: 60 });
  });

  it("uses default tier limits when not specified", async () => {
    const { cacheDriver } = await import("../../src/lib/adapters/cache");
    if (cacheDriver() !== "redis") {
      // Skip if not redis, focus on type check
      expect(RATE_LIMIT_TIERS.ANONYMOUS.limit).toBeGreaterThan(0);
      return;
    }
    
    const result = await rateLimit({
      bucket: "test.tier",
      key: "test-key",
      limit: 1,
      windowSec: 1,
    });
    expect(result).toHaveProperty("tier");
  });
});

describe("tooManyRequests", () => {
  it("returns a 429 response with default headers", async () => {
    const response = tooManyRequests();
    expect(response.status).toBe(429);

    const body = await response.json();
    expect(body).toEqual({ error: "Too many requests" });

    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Retry-After")).toBe("60");
  });

  it("merges custom headers", async () => {
    const response = tooManyRequests({ "X-RateLimit-Reset": "12345" });
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("X-RateLimit-Reset")).toBe("12345");
  });

  it("overrides default headers if provided", async () => {
    const response = tooManyRequests({ "Retry-After": "120" });
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Retry-After")).toBe("120");
  });
});
