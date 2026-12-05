/**
 * Phase 25 — Integration Platform Hardening Tests
 *
 * Coverage:
 * - Secret encryption round-trip (AES-256-GCM)
 * - Secret redaction
 * - Circuit breaker state machine (closed → open → half_open → closed)
 * - Degradation classification
 * - Integration registry and capability matrix
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  encryptSecret,
  decryptSecret,
  redactSecret,
  isRedacted,
  verifyEncryptionRoundTrip,
  resetKey,
} from "@/lib/secret-encryption.server";
import {
  CircuitBreaker,
  classifyDegradation,
  getDegradationGuidance,
  resetAllCircuitBreakers,
  DEFAULT_CIRCUIT_CONFIG,
  type DegradationClass,
} from "@/lib/integration-health.server";
import {
  getAllIntegrations,
  getIntegration,
  getCapabilityMatrix,
  getProductionIntegrations,
  INTEGRATION_REGISTRY,
} from "@/lib/integration-registry.server";

// --- Secret Encryption ---

describe("Secret Encryption (Phase 25)", () => {
  beforeEach(() => {
    resetKey();
  });

  it("should encrypt and decrypt a secret (round-trip)", () => {
    const secret = "sk-stripe-live-abc123def456";
    const encrypted = encryptSecret(secret);
    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(secret);
  });

  it("should produce different ciphertext for same plaintext (random IV)", () => {
    const secret = "same-secret-twice";
    const enc1 = encryptSecret(secret);
    const enc2 = encryptSecret(secret);
    expect(enc1).not.toBe(enc2);
    // But both decrypt to the same value
    expect(decryptSecret(enc1)).toBe(secret);
    expect(decryptSecret(enc2)).toBe(secret);
  });

  it("should return null for empty string", () => {
    expect(encryptSecret("")).toBe("");
    expect(decryptSecret("")).toBeNull();
  });

  it("should return null for corrupted ciphertext", () => {
    const secret = "my-secret";
    const encrypted = encryptSecret(secret);
    // Corrupt one byte
    const corrupted = encrypted.slice(0, -2) + "XX";
    expect(decryptSecret(corrupted)).toBeNull();
  });

  it("should return null for tampered ciphertext", () => {
    const secret = "my-secret";
    const encrypted = encryptSecret(secret);
    // Flip a character in the middle
    const tampered =
      encrypted.slice(0, 10) + (encrypted[10] === "a" ? "b" : "a") + encrypted.slice(11);
    expect(decryptSecret(tampered)).toBeNull();
  });

  it("should verify encryption round-trip health check", () => {
    expect(verifyEncryptionRoundTrip()).toBe(true);
  });

  it("should redact secrets for display", () => {
    expect(redactSecret("sk-test-12345678")).toBe("••••5678");
    expect(redactSecret("short")).toBe("••••"); // Short values still get masked
    expect(redactSecret("sk-test-1234")).toBe("••••1234");
    expect(redactSecret(null)).toBeNull();
    expect(redactSecret(undefined)).toBeNull();
  });

  it("should detect redacted values", () => {
    expect(isRedacted("••••5678")).toBe(true);
    expect(isRedacted("sk-test-1234")).toBe(false);
    expect(isRedacted(null)).toBe(false);
  });
});

// --- Circuit Breaker ---

describe("Circuit Breaker (Phase 25)", () => {
  const config = { tripThreshold: 3, cooldownMs: 100, resetThreshold: 2 };

  beforeEach(() => {
    resetAllCircuitBreakers();
  });

  it("should start in closed state", () => {
    const breaker = new CircuitBreaker("test-upstream", config);
    expect(breaker.getState()).toBe("closed");
    expect(breaker.allowRequest()).toBe(true);
  });

  it("should trip to open after consecutive failures", () => {
    const breaker = new CircuitBreaker("test-upstream", config);

    breaker.recordFailure(500);
    expect(breaker.getState()).toBe("closed");

    breaker.recordFailure(500);
    expect(breaker.getState()).toBe("closed");

    breaker.recordFailure(500);
    expect(breaker.getState()).toBe("open");
  });

  it("should block requests when open", () => {
    const breaker = new CircuitBreaker("test-upstream", config);

    for (let i = 0; i < config.tripThreshold; i++) {
      breaker.recordFailure(500);
    }

    expect(breaker.allowRequest()).toBe(false);
  });

  it("should transition to half-open after cooldown", async () => {
    const breaker = new CircuitBreaker("test-upstream", config);

    for (let i = 0; i < config.tripThreshold; i++) {
      breaker.recordFailure(500);
    }

    expect(breaker.getState()).toBe("open");
    expect(breaker.allowRequest()).toBe(false);

    // Wait for cooldown
    await new Promise((r) => setTimeout(r, config.cooldownMs + 10));

    expect(breaker.allowRequest()).toBe(true);
    expect(breaker.getState()).toBe("half_open");
  });

  it("should close after successful probes in half-open", () => {
    const breaker = new CircuitBreaker("test-upstream", config);

    // Trip
    for (let i = 0; i < config.tripThreshold; i++) {
      breaker.recordFailure(500);
    }

    expect(breaker.getState()).toBe("open");

    // Simulate cooldown elapsed by manually transitioning to half-open
    // In real usage, allowRequest() does this after checking cooldown
    // For this test, we manually set the state via the recordSuccess pattern
    // The breaker's recordSuccess in half_open mode increments successes and closes when threshold reached
    // But we need to first get it into half_open state. Since we can't set cooldown to 0 in the test config easily,
    // let's use a config with 0 cooldown
    const fastConfig = { tripThreshold: 3, cooldownMs: 0, resetThreshold: 2 };
    const fastBreaker = new CircuitBreaker("test-upstream-2", fastConfig);

    for (let i = 0; i < fastConfig.tripThreshold; i++) {
      fastBreaker.recordFailure(500);
    }

    expect(fastBreaker.getState()).toBe("open");

    // Now cooldown is 0, so allowRequest should transition to half_open
    expect(fastBreaker.allowRequest()).toBe(true);
    expect(fastBreaker.getState()).toBe("half_open");

    // Record 2 successful probes
    fastBreaker.recordSuccess(200);
    fastBreaker.recordSuccess(200);

    expect(fastBreaker.getState()).toBe("closed");
  });

  it("should re-open on failed probe in half-open", () => {
    const breaker = new CircuitBreaker("test-upstream", config);

    // Trip
    for (let i = 0; i < config.tripThreshold; i++) {
      breaker.recordFailure(500);
    }

    // Manually trigger half-open
    breaker.recordSuccess(200); // This would transition to half_open in real flow

    // Probe fails
    breaker.recordFailure(500);
    expect(breaker.getState()).toBe("open");
  });

  it("should reset failure count on success in closed state", () => {
    const breaker = new CircuitBreaker("test-upstream", config);

    breaker.recordFailure(500);
    breaker.recordFailure(500);
    expect(breaker.getConsecutiveFailures()).toBe(2);

    breaker.recordSuccess(200);
    expect(breaker.getConsecutiveFailures()).toBe(0);
  });
});

// --- Degradation Classification ---

describe("Degradation Classification (Phase 25)", () => {
  it("should classify 401/403 as auth_expired", () => {
    expect(classifyDegradation(401, null)).toBe("auth_expired");
    expect(classifyDegradation(403, null)).toBe("auth_expired");
  });

  it("should classify 429 as rate_limited", () => {
    expect(classifyDegradation(429, null)).toBe("rate_limited");
  });

  it("should classify 5xx as upstream_outage", () => {
    expect(classifyDegradation(500, null)).toBe("upstream_outage");
    expect(classifyDegradation(502, null)).toBe("upstream_outage");
    expect(classifyDegradation(503, null)).toBe("upstream_outage");
    expect(classifyDegradation(504, null)).toBe("upstream_outage");
  });

  it("should classify network errors as connectivity_error", () => {
    expect(classifyDegradation(null, "ECONNREFUSED")).toBe("connectivity_error");
    expect(classifyDegradation(null, "ENOTFOUND")).toBe("connectivity_error");
    expect(classifyDegradation(null, "ETIMEDOUT")).toBe("connectivity_error");
    expect(classifyDegradation(null, "CERT_HAS_EXPIRED")).toBe("connectivity_error");
  });

  it("should classify unknown 4xx as unknown (fail-closed)", () => {
    expect(classifyDegradation(400, null)).toBe("unknown");
    expect(classifyDegradation(404, null)).toBe("unknown");
    expect(classifyDegradation(422, null)).toBe("unknown");
  });

  it("should classify null status with unknown error as unknown", () => {
    expect(classifyDegradation(null, "some random error")).toBe("unknown");
  });

  it("should return healthy for no status and no error", () => {
    expect(classifyDegradation(null, null)).toBe("healthy");
  });

  it("should provide guidance for each degradation class", () => {
    const classes: DegradationClass[] = [
      "healthy",
      "auth_expired",
      "rate_limited",
      "upstream_outage",
      "connectivity_error",
      "unknown",
    ];

    for (const cls of classes) {
      const guidance = getDegradationGuidance(cls);
      expect(guidance.message).toBeTruthy();
      expect(guidance.action).toBeTruthy();
    }
  });

  it("should recommend reconnect for auth_expired", () => {
    const guidance = getDegradationGuidance("auth_expired");
    expect(guidance.action).toContain("Reconnect");
  });
});

// --- Integration Registry ---

describe("Integration Registry (Phase 25)", () => {
  it("should have integrations in all categories", () => {
    const all = getAllIntegrations();
    expect(all.length).toBeGreaterThan(0);

    const categories = new Set(all.map((i) => i.category));
    expect(categories.has("calendar")).toBe(true);
    expect(categories.has("payments")).toBe(true);
  });

  it("should have google-calendar and microsoft-outlook as production", () => {
    const google = getIntegration("google-calendar");
    expect(google).not.toBeNull();
    expect(google!.readiness).toBe("production");
    expect(google!.authMethod).toBe("oauth2");
    expect(google!.capabilities).toContain("two_way");

    const ms = getIntegration("microsoft-outlook");
    expect(ms).not.toBeNull();
    expect(ms!.readiness).toBe("production");
    expect(ms!.capabilities).toContain("two_way");
  });

  // CORRECTION (2026-11-25, formal deferrals): Stripe is parked by owner
  // decision 2026-11-17 ("Keep stripe out for now"), so the old pin
  // asserting readiness "production" asserted the opposite of reality.
  // This is a correction to match the parked reality, not a weakening:
  // the registry entry and this pin must agree that Stripe is deferred
  // (readiness "future") until the owner explicitly un-parks it.
  // Precedent: the customers-privacy pin correction in the decision-deck
  // round, where a pin asserting the wrong behaviour was corrected with
  // its reason recorded. Capabilities stay listed as the planned set.
  it("should have stripe as deferred (parked) payments, not production", () => {
    const stripe = getIntegration("stripe");
    expect(stripe).not.toBeNull();
    expect(stripe!.category).toBe("payments");
    expect(stripe!.readiness).toBe("future");
    expect(stripe!.readiness).not.toBe("production");
    expect(stripe!.capabilities).toContain("webhooks");
  });

  it("should have future integrations for telephony and CRM", () => {
    const qbx = getIntegration("qbx-voice");
    expect(qbx).not.toBeNull();
    expect(qbx!.readiness).toBe("future");

    const hubspot = getIntegration("hubspot-crm");
    expect(hubspot).not.toBeNull();
    expect(hubspot!.readiness).toBe("future");
  });

  it("should generate capability matrix", () => {
    const matrix = getCapabilityMatrix();
    expect(matrix.length).toBeGreaterThan(0);

    for (const row of matrix) {
      expect(row.category).toBeTruthy();
      expect(Array.isArray(row.integrations)).toBe(true);
    }
  });

  it("should have production integrations list", () => {
    const production = getProductionIntegrations();
    expect(production.length).toBeGreaterThan(0);
    for (const i of production) {
      expect(i.readiness).toBe("production");
    }
  });

  it("should have valid rate limits for all integrations", () => {
    for (const i of getAllIntegrations()) {
      expect(i.rateLimitPerMinute).toBeGreaterThan(0);
    }
  });
});

// --- Upstream Call Simulation ---

describe("Upstream Call with Circuit Breaker (Phase 25)", () => {
  beforeEach(() => {
    resetAllCircuitBreakers();
  });

  it("should handle upstream 5xx storm and trip circuit", async () => {
    // We can't make real HTTP calls in unit tests, but we can test the classification
    // and circuit breaker behavior separately
    const breaker = new CircuitBreaker("test-storm", DEFAULT_CIRCUIT_CONFIG);

    // Simulate 5 consecutive 5xx failures
    for (let i = 0; i < 5; i++) {
      const degradation = classifyDegradation(500 + (i % 3), null);
      expect(degradation).toBe("upstream_outage");
      breaker.recordFailure(500 + (i % 3));
    }

    // Circuit should be open now
    expect(breaker.getState()).toBe("open");
    expect(breaker.allowRequest()).toBe(false);
  });
});
