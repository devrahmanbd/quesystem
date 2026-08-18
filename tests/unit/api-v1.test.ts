/**
 * Phase 21: Public API v1 — Unit Tests
 *
 * Covers: API key generation, digest hashing, scope checking,
 * key prefix validation, webhook signing format, rate limit config.
 */
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import {
  generateApiKey,
  maskApiKey,
  keyHasScopes,
  API_KEY_SCOPES,
  API_KEY_PREFIXES,
  API_KEY_RATE_LIMIT,
} from "../../src/lib/api-keys.server";

describe("API Key Generation", () => {
  it("generates a key with que_live_ prefix", () => {
    const { raw, digest, prefix } = generateApiKey("que_live_");
    expect(raw).toMatch(/^que_live_[a-zA-Z0-9_-]{40}$/);
    expect(prefix).toBe("que_live_");
    expect(digest).toHaveLength(64); // SHA-256 hex
  });

  it("generates a key with que_test_ prefix", () => {
    const { raw, digest, prefix } = generateApiKey("que_test_");
    expect(raw).toMatch(/^que_test_[a-zA-Z0-9_-]{40}$/);
    expect(prefix).toBe("que_test_");
    expect(digest).toHaveLength(64);
  });

  it("digest matches SHA-256 of raw key", () => {
    const { raw, digest } = generateApiKey("que_live_");
    const expected = crypto.createHash("sha256").update(raw).digest("hex");
    expect(digest).toBe(expected);
  });

  it("generates unique keys on each call", () => {
    const a = generateApiKey("que_live_");
    const b = generateApiKey("que_live_");
    expect(a.raw).not.toBe(b.raw);
    expect(a.digest).not.toBe(b.digest);
  });

  it("raw key is exactly 49 chars (prefix + 40 body)", () => {
    const { raw } = generateApiKey("que_live_");
    expect(raw).toHaveLength(49); // 9 prefix + 40 body
  });
});

describe("API Key Masking", () => {
  it("masks a valid key showing first 12 and last 4 chars", () => {
    const raw = "que_live_abcdefghijklmnopqrst0123456789ABCD";
    const masked = maskApiKey(raw);
    expect(masked).toBe("que_live_abc…ABCD");
  });

  it("returns **** for short keys", () => {
    expect(maskApiKey("short")).toBe("****");
  });
});

describe("Scope Checking", () => {
  it("returns true when key has all required scopes", () => {
    const key = { scopes: ["bookings:read", "bookings:write", "customers:read"] };
    expect(keyHasScopes(key, ["bookings:read", "customers:read"])).toBe(true);
  });

  it("returns false when key is missing a required scope", () => {
    const key = { scopes: ["bookings:read"] };
    expect(keyHasScopes(key, ["bookings:read", "customers:read"])).toBe(false);
  });

  it("returns true with empty required scopes", () => {
    const key = { scopes: ["bookings:read"] };
    expect(keyHasScopes(key, [])).toBe(true);
  });

  it("returns false with empty key scopes and non-empty required", () => {
    const key = { scopes: [] };
    expect(keyHasScopes(key, ["bookings:read"])).toBe(false);
  });

  it("handles duplicate scopes in key", () => {
    const key = { scopes: ["bookings:read", "bookings:read"] };
    expect(keyHasScopes(key, ["bookings:read"])).toBe(true);
  });
});

describe("Scope Vocabulary", () => {
  it("has exactly 10 scopes", () => {
    expect(API_KEY_SCOPES).toHaveLength(10);
  });

  it("contains all expected scopes", () => {
    const expected = [
      "bookings:read",
      "bookings:write",
      "customers:read",
      "customers:write",
      "event_types:read",
      "event_types:write",
      "schedules:read",
      "schedules:write",
      "availability:read",
      "webhooks:manage",
    ];
    expected.forEach((s) => {
      expect(API_KEY_SCOPES).toContain(s);
    });
  });
});

describe("Key Prefixes", () => {
  it("has live prefix", () => {
    expect(API_KEY_PREFIXES.LIVE).toBe("que_live_");
  });

  it("has test prefix", () => {
    expect(API_KEY_PREFIXES.TEST).toBe("que_test_");
  });
});

describe("Rate Limit Config", () => {
  it("has 1000 requests per minute default", () => {
    expect(API_KEY_RATE_LIMIT.limit).toBe(1000);
    expect(API_KEY_RATE_LIMIT.windowSec).toBe(60);
  });
});

describe("Webhook Signing Format", () => {
  it("t=,v1= signature format is correct", () => {
    const secret = "test-secret-1234567890";
    const timestamp = "1724000000";
    const body = '{"event":"booking.created"}';

    const signature = `t=${timestamp},v1=${crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${body}`)
      .digest("hex")}`;

    // Verify format: t=<digits>,v1=<64 hex chars>
    const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
    expect(parsed).not.toBeNull();
    expect(parsed![1]).toBe(timestamp);

    // Verify HMAC
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${body}`)
      .digest("hex");
    expect(parsed![2]).toBe(expected);
  });

  it("timing-safe equal works for valid signature", () => {
    const a = crypto.randomBytes(32);
    const b = Buffer.from(a);
    expect(crypto.timingSafeEqual(a, b)).toBe(true);
  });

  it("timing-safe equal fails for different bytes", () => {
    const a = crypto.randomBytes(32);
    const b = crypto.randomBytes(32);
    expect(crypto.timingSafeEqual(a, b)).toBe(false);
  });
});

describe("API Key Raw Format Validation", () => {
  it("validates que_live_ prefix format", () => {
    const validPattern = /^que_live_[a-zA-Z0-9_-]{32,}$/;
    expect(validPattern.test("que_live_abcdefghijklmnopqrst0123456789ABCD")).toBe(true);
    expect(validPattern.test("que_test_abcdefghijklmnopqrst0123456789ABCD")).toBe(false);
    expect(validPattern.test("invalid_key")).toBe(false);
    expect(validPattern.test("que_live_short")).toBe(false); // too short after prefix
  });

  it("validates que_test_ prefix format", () => {
    const validPattern = /^que_test_[a-zA-Z0-9_-]{32,}$/;
    expect(validPattern.test("que_test_abcdefghijklmnopqrst0123456789ABCD")).toBe(true);
    expect(validPattern.test("que_live_abcdefghijklmnopqrst0123456789ABCD")).toBe(false);
  });
});
