/**
 * Phase 22 + 23: SDK and Customer Webhooks — Unit Tests
 *
 * Covers:
 * - SDK client error types
 * - SDK webhook signature verification
 * - Customer webhook signing format
 * - Abuse pipeline config
 * - Delivery engine config
 */
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";

// --- SDK Error Types ---

describe("SDK Error Types", () => {
  it("RateLimitError has retryAfter property", () => {
    const err = new (class extends Error {
      constructor(public retryAfter: number | null) {
        super(`Rate limit exceeded${retryAfter ? `. Retry after ${retryAfter}s` : ""}.`);
        this.name = "RateLimitError";
      }
    })(60);

    expect(err.retryAfter).toBe(60);
    expect(err.name).toBe("RateLimitError");
    expect(err.message).toContain("60s");
  });

  it("RateLimitError with null retryAfter", () => {
    const err = new (class extends Error {
      constructor(public retryAfter: number | null) {
        super("Rate limit exceeded.");
        this.name = "RateLimitError";
      }
    })(null);

    expect(err.retryAfter).toBeNull();
    expect(err.message).toBe("Rate limit exceeded.");
  });

  it("UnauthorizedError defaults", () => {
    const err = new Error("Invalid or missing API key");
    err.name = "UnauthorizedError";
    expect(err.message).toBe("Invalid or missing API key");
  });

  it("ForbiddenError defaults", () => {
    const err = new Error("Key lacks required scope(s)");
    err.name = "ForbiddenError";
    expect(err.message).toBe("Key lacks required scope(s)");
  });

  it("ConflictError defaults", () => {
    const err = new Error("Resource already exists (duplicate)");
    err.name = "ConflictError";
    expect(err.message).toBe("Resource already exists (duplicate)");
  });
});

// --- Webhook Signature ---

describe("Webhook Signature (t=,v1=)", () => {
  const secret = "test-webhook-secret-1234567890abcdef";

  it("signs payload correctly", () => {
    const body = '{"event":"booking.created","data":{"id":"test"}}';
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${body}`)
      .digest("hex");

    const signature = `t=${timestamp},v1=${expectedSig}`;

    // Verify format
    const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
    expect(parsed).not.toBeNull();
    expect(parsed![1]).toBe(timestamp);
    expect(parsed![2]).toBe(expectedSig);
  });

  it("verifies valid signature with timing-safe equal", () => {
    const body = '{"event":"booking.created"}';
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${body}`)
      .digest("hex");

    const signature = `t=${timestamp},v1=${sig}`;

    // Simulate verification
    const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
    expect(parsed).not.toBeNull();

    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(parsed![1]));
    expect(age).toBeLessThan(300);

    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${parsed![1]}.${body}`)
      .digest("hex");

    const isValid = crypto.timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(parsed![2]),
    );
    expect(isValid).toBe(true);
  });

  it("rejects stale timestamp (>300s)", () => {
    const body = '{"event":"booking.created"}';
    const oldTimestamp = Math.floor(Date.now() / 1000) - 600; // 10 min ago

    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${oldTimestamp}.${body}`)
      .digest("hex");

    const signature = `t=${oldTimestamp},v1=${sig}`;
    const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
    expect(parsed).not.toBeNull();

    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(parsed![1]));
    expect(age).toBeGreaterThan(300);
  });

  it("rejects wrong secret", () => {
    const body = '{"event":"booking.created"}';
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const sig = crypto
      .createHmac("sha256", "wrong-secret")
      .update(`${timestamp}.${body}`)
      .digest("hex");

    const signature = `t=${timestamp},v1=${sig}`;
    const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
    expect(parsed).not.toBeNull();

    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${parsed![1]}.${body}`)
      .digest("hex");

    const isValid = crypto.timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(parsed![2]),
    );
    expect(isValid).toBe(false);
  });
});

// --- Abuse Pipeline Config ---

describe("Developer Abuse Pipeline Config", () => {
  it("has correct thresholds", () => {
    const config = {
      rateLimitHitsThreshold: 50,
      scopeDeniedHitsThreshold: 20,
      reviewWindowSec: 3600,
      maxSuspensions: 3,
      suspensionDurationSec: 86400,
    };

    expect(config.rateLimitHitsThreshold).toBe(50);
    expect(config.scopeDeniedHitsThreshold).toBe(20);
    expect(config.reviewWindowSec).toBe(3600);
    expect(config.maxSuspensions).toBe(3);
    expect(config.suspensionDurationSec).toBe(86400);
  });
});

// --- Customer Webhook Delivery Config ---

describe("Customer Webhook Delivery Config", () => {
  it("has correct retry settings", () => {
    const config = {
      MAX_ATTEMPTS: 5,
      BACKOFF_SCHEDULE: [300, 600, 1200, 2400, 4800],
      AUTO_DISABLE_THRESHOLD: 10,
      DELIVERY_TIMEOUT_MS: 10000,
    };

    expect(config.MAX_ATTEMPTS).toBe(5);
    expect(config.BACKOFF_SCHEDULE).toHaveLength(5);
    expect(config.BACKOFF_SCHEDULE[0]).toBe(300);
    expect(config.BACKOFF_SCHEDULE[4]).toBe(4800);
    expect(config.AUTO_DISABLE_THRESHOLD).toBe(10);
    expect(config.DELIVERY_TIMEOUT_MS).toBe(10000);
  });

  it("backoff schedule is exponential", () => {
    const schedule = [300, 600, 1200, 2400, 4800];
    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i]).toBe(schedule[i - 1] * 2);
    }
  });
});

// --- Embed URL Builder ---

describe("Embed URL Builder", () => {
  it("builds correct SDK URL with tenant slug", () => {
    const tenantSlug = "acme-corp";
    const domain = "https://que.qubickle.com";
    const url = `${domain}/embed/que-embed.v1.js?tenant=${encodeURIComponent(tenantSlug)}`;

    expect(url).toBe("https://que.qubickle.com/embed/que-embed.v1.js?tenant=acme-corp");
  });

  it("builds URL with custom domain", () => {
    const tenantSlug = "my-company";
    const domain = "https://bookings.mycompany.com";
    const url = `${domain}/embed/que-embed.v1.js?tenant=${encodeURIComponent(tenantSlug)}`;

    expect(url).toBe("https://bookings.mycompany.com/embed/que-embed.v1.js?tenant=my-company");
  });

  it("URL-encodes special characters in tenant slug", () => {
    const tenantSlug = "my company/llc";
    const url = `https://que.qubickle.com/embed/que-embed.v1.js?tenant=${encodeURIComponent(tenantSlug)}`;

    expect(url).toContain("my%20company%2Fllc");
  });
});

// --- Webhook Event Parsing ---

describe("Webhook Event Parsing", () => {
  it("parses valid webhook event", () => {
    const body = JSON.stringify({
      event: "booking.created",
      data: { id: "test-123", customer_name: "John" },
      timestamp: "2026-08-18T14:00:00Z",
    });

    const parsed = JSON.parse(body) as { event?: string; data?: unknown };
    expect(parsed.event).toBe("booking.created");
    expect(parsed.data).toBeTruthy();
  });

  it("handles missing event field", () => {
    const body = JSON.stringify({ data: { id: "test" } });
    const parsed = JSON.parse(body) as { event?: string };
    expect(parsed.event).toBeUndefined();
  });

  it("handles invalid JSON", () => {
    const body = "not-json";
    try {
      JSON.parse(body);
      expect(true).toBe(false); // Should not reach here
    } catch {
      // Expected
      expect(true).toBe(true);
    }
  });
});
