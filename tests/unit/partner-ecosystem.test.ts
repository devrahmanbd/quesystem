/**
 * Phase 32 — Partner Ecosystem Unit Tests
 *
 * Tests: partner registration, app creation, scope validation,
 * redirect URI validation, anomaly detection, webhook catalog,
 * and quota management.
 */

import { describe, it, expect } from "vitest";
import {
  registerPartner,
  createPartnerApp,
  isValidPartnerScope,
  validatePartnerScopes,
  validateRedirectUris,
  generateSlug,
  generateClientId,
  generateClientSecret,
  hashValue,
  PARTNER_SCOPES,
  PARTNER_TIER_QUOTAS,
  PARTNER_ANOMALY_THRESHOLDS,
} from "@/lib/partners.server";
import {
  detectRateAnomaly,
  detectErrorAnomaly,
  detectSpikeAnomaly,
  detectGeoDiversityAnomaly,
  runAnomalyDetection,
} from "@/lib/partner-abuse.server";
import {
  getWebhookEventCatalog,
  getWebhookEvent,
  getWebhookEventsByScope,
  getWebhookEventNames,
  isValidWebhookEvent,
  getWebhookCatalogResponse,
  WEBHOOK_EVENTS,
} from "@/lib/webhook-catalog.server";
import fs from "fs";
import path from "path";

// ── Partner Registration ───────────────────────────────────────────────────

describe("Partner Registration", () => {
  it("generateSlug produces valid slugs", () => {
    expect(generateSlug("Acme Integrations")).toBe("acme-integrations");
    expect(generateSlug("My App! @#$")).toBe("my-app");
    expect(generateSlug("  Spaces  ")).toBe("spaces");
    expect(generateSlug("CamelCase App")).toBe("camelcase-app");
  });

  it("generateClientId returns correct format", () => {
    const clientId = generateClientId();
    expect(clientId).toMatch(/^que_partner_[a-f0-9]{32}$/);
  });

  it("generateClientSecret returns correct format", () => {
    const secret = generateClientSecret();
    expect(secret).toMatch(/^que_secret_[a-f0-9]{64}$/);
  });

  it("hashValue produces consistent SHA-256 hashes", () => {
    const hash1 = hashValue("test-secret");
    const hash2 = hashValue("test-secret");
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
    expect(hashValue("different")).not.toBe(hash1);
  });

  it("registerPartner creates partner with correct shape", async () => {
    const mockSupabase = {
      from: (_table: string) => ({
        insert: async (_payload: unknown) => ({ error: null }),
      }),
    };

    const result = await registerPartner(mockSupabase as any, {
      name: "Test Partner",
      description: "Test description",
      website: "https://test.com",
      contactEmail: "dev@test.com",
      tier: "standard",
    });

    expect(result.partnerId).toBeDefined();
    expect(result.partner.name).toBe("Test Partner");
    expect(result.partner.slug).toBe("test-partner");
    expect(result.partner.tier).toBe("standard");
    expect(result.partner.status).toBe("pending");
  });
});

// ── Scope Validation ───────────────────────────────────────────────────────

describe("Scope Validation", () => {
  it("has 17 available scopes", () => {
    expect(PARTNER_SCOPES.length).toBe(17);
  });

  it("isValidPartnerScope validates known scopes", () => {
    expect(isValidPartnerScope("bookings:read")).toBe(true);
    expect(isValidPartnerScope("customers:write")).toBe(true);
    expect(isValidPartnerScope("webhook_catalog:read")).toBe(true);
    expect(isValidPartnerScope("invalid:scope")).toBe(false);
    expect(isValidPartnerScope("")).toBe(false);
  });

  it("validatePartnerScopes rejects invalid scopes", () => {
    const result1 = validatePartnerScopes(["bookings:read", "customers:read"]);
    expect(result1.valid).toBe(true);
    expect(result1.invalid).toHaveLength(0);

    const result2 = validatePartnerScopes(["bookings:read", "invalid:scope"]);
    expect(result2.valid).toBe(false);
    expect(result2.invalid).toEqual(["invalid:scope"]);
  });
});

// ── Redirect URI Validation ────────────────────────────────────────────────

describe("Redirect URI Validation", () => {
  it("accepts HTTPS URIs", () => {
    const result = validateRedirectUris(["https://app.example.com/callback"]);
    expect(result.valid).toBe(true);
  });

  it("accepts localhost URIs", () => {
    const result = validateRedirectUris(["http://localhost:3000/callback"]);
    expect(result.valid).toBe(true);
  });

  it("rejects HTTP URIs (non-localhost)", () => {
    const result = validateRedirectUris(["http://app.example.com/callback"]);
    expect(result.valid).toBe(false);
    expect(result.invalid).toEqual(["http://app.example.com/callback"]);
  });

  it("rejects invalid URIs", () => {
    const result = validateRedirectUris(["not-a-url"]);
    expect(result.valid).toBe(false);
  });
});

// ── Partner App Creation ───────────────────────────────────────────────────

describe("Partner App Creation", () => {
  it("createPartnerApp creates app with correct shape", async () => {
    const mockSupabase = {
      from: (_table: string) => ({
        insert: async (_payload: unknown) => ({ error: null }),
      }),
    };

    const result = await createPartnerApp(mockSupabase as any, {
      partnerId: "partner-uuid",
      name: "Test App",
      scopes: ["bookings:read", "customers:read"],
      redirectUris: ["https://app.example.com/callback"],
    });

    expect(result.appId).toBeDefined();
    expect(result.clientId).toMatch(/^que_partner_/);
    expect(result.clientSecret).toMatch(/^que_secret_/);
    expect(result.app.name).toBe("Test App");
    expect(result.app.scopes).toEqual(["bookings:read", "customers:read"]);
    expect(result.app.status).toBe("draft");
    expect(result.app.daily_quota).toBe(PARTNER_TIER_QUOTAS.standard);
  });

  it("createPartnerApp rejects invalid scopes", async () => {
    const mockSupabase = {
      from: (_table: string) => ({
        insert: async (_payload: unknown) => ({ error: null }),
      }),
    };

    await expect(
      createPartnerApp(mockSupabase as any, {
        partnerId: "partner-uuid",
        name: "Test App",
        scopes: ["invalid:scope"],
        redirectUris: ["https://app.example.com/callback"],
      }),
    ).rejects.toThrow("Invalid scopes");
  });

  it("createPartnerApp rejects invalid redirect URIs", async () => {
    const mockSupabase = {
      from: (_table: string) => ({
        insert: async (_payload: unknown) => ({ error: null }),
      }),
    };

    await expect(
      createPartnerApp(mockSupabase as any, {
        partnerId: "partner-uuid",
        name: "Test App",
        scopes: ["bookings:read"],
        redirectUris: ["http://insecure.example.com/callback"],
      }),
    ).rejects.toThrow("Invalid redirect URIs");
  });
});

// ── Anomaly Detection ──────────────────────────────────────────────────────

describe("Partner Abuse Detection", () => {
  it("detectRateAnomaly triggers above threshold", () => {
    expect(detectRateAnomaly(100)).toBeNull();
    expect(detectRateAnomaly(500)).not.toBeNull();
    expect(detectRateAnomaly(1000)?.severity).toBe("critical");
  });

  it("detectErrorAnomaly triggers above threshold", () => {
    expect(detectErrorAnomaly(30, 5)).toBeNull();
    expect(detectErrorAnomaly(60, 15)).not.toBeNull();
    expect(detectErrorAnomaly(95, 20)?.severity).toBe("critical");
  });

  it("detectSpikeAnomaly triggers on quota spike", () => {
    expect(detectSpikeAnomaly(50, 10000)).toBeNull();
    expect(detectSpikeAnomaly(8500, 10000)).not.toBeNull();
    expect(detectSpikeAnomaly(9600, 10000)?.severity).toBe("critical");
  });

  it("detectGeoDiversityAnomaly triggers on high IP diversity", () => {
    expect(detectGeoDiversityAnomaly(50, 1000)).toBeNull();
    expect(detectGeoDiversityAnomaly(95, 99)).toBeNull(); // below minimum sample of 100
    expect(detectGeoDiversityAnomaly(950, 1000)).not.toBeNull();
  });

  it("runAnomalyDetection returns all triggered anomalies", () => {
    const anomalies = runAnomalyDetection({
      requestsPerMinute: 600,
      errorRate: 70,
      consecutiveErrors: 15,
      quotaUsedInHour: 9000,
      totalDailyQuota: 10000,
      uniqueIps: 950,
      totalRequests: 1000,
    });

    expect(anomalies.length).toBeGreaterThan(0);
    expect(anomalies.some((a) => a.type === "rate")).toBe(true);
    expect(anomalies.some((a) => a.type === "error")).toBe(true);
    expect(anomalies.some((a) => a.type === "spike")).toBe(true);
    expect(anomalies.some((a) => a.type === "geo")).toBe(true);
  });
});

// ── Webhook Event Catalog ──────────────────────────────────────────────────

describe("Webhook Event Catalog", () => {
  it("catalog has 19 events", () => {
    expect(WEBHOOK_EVENTS.length).toBe(19);
  });

  it("getWebhookEventCatalog returns all events", () => {
    const catalog = getWebhookEventCatalog();
    expect(catalog.length).toBe(19);
  });

  it("getWebhookEvent finds specific events", () => {
    expect(getWebhookEvent("booking.created")?.event).toBe("booking.created");
    expect(getWebhookEvent("payment.completed")?.event).toBe("payment.completed");
    expect(getWebhookEvent("nonexistent")).toBeUndefined();
  });

  it("getWebhookEventsByScope filters by scope", () => {
    const bookingEvents = getWebhookEventsByScope("bookings:read");
    expect(bookingEvents.length).toBeGreaterThan(0);
    expect(bookingEvents.every((e) => e.requiredScope === "bookings:read")).toBe(true);
  });

  it("getWebhookEventNames returns all event names", () => {
    const names = getWebhookEventNames();
    expect(names).toContain("booking.created");
    expect(names).toContain("payment.failed");
    expect(names).toContain("webhook.delivery_failed");
    expect(names.length).toBe(19);
  });

  it("isValidWebhookEvent validates event names", () => {
    expect(isValidWebhookEvent("booking.created")).toBe(true);
    expect(isValidWebhookEvent("invalid.event")).toBe(false);
  });

  it("getWebhookCatalogResponse returns categorized catalog", () => {
    const response = getWebhookCatalogResponse();
    expect(response.version).toBe("1.0.0");
    expect(response.total_events).toBe(19);
    expect(Object.keys(response.categories).length).toBeGreaterThan(0);
    expect(response.categories.booking).toBeDefined();
    expect(response.categories.customer).toBeDefined();
    expect(response.categories.payment).toBeDefined();
  });

  it("all events have required fields", () => {
    for (const event of WEBHOOK_EVENTS) {
      expect(event.event).toBeTruthy();
      expect(event.description).toBeTruthy();
      expect(event.trigger).toBeTruthy();
      expect(event.payload).toBeDefined();
      expect(event.requiredScope).toBeTruthy();
      expect(["standard", "high-priority", "best-effort"]).toContain(event.retryPolicy);
    }
  });
});

// ── Tier Quotas ────────────────────────────────────────────────────────────

describe("Partner Tier Quotas", () => {
  it("has 3 tiers with correct quotas", () => {
    expect(PARTNER_TIER_QUOTAS.standard).toBe(10_000);
    expect(PARTNER_TIER_QUOTAS.premium).toBe(100_000);
    expect(PARTNER_TIER_QUOTAS.enterprise).toBe(1_000_000);
  });
});

// ── Anomaly Thresholds ─────────────────────────────────────────────────────

describe("Anomaly Thresholds", () => {
  it("has reasonable threshold values", () => {
    expect(PARTNER_ANOMALY_THRESHOLDS.rpmAnomaly).toBe(500);
    expect(PARTNER_ANOMALY_THRESHOLDS.errorRateAnomaly).toBe(50);
    expect(PARTNER_ANOMALY_THRESHOLDS.spikeAnomaly).toBe(80);
    expect(PARTNER_ANOMALY_THRESHOLDS.geoDiversityAnomaly).toBe(0.9);
  });
});

// ── Documentation Files ────────────────────────────────────────────────────

describe("Partner Documentation", () => {
  it("partners.md exists and has content", () => {
    const filePath = path.join(process.cwd(), "docs/partners.md");
    expect(fs.existsSync(filePath)).toBe(true);
    const content = fs.readFileSync(filePath, "utf-8");
    expect(content.length).toBeGreaterThan(1000);
    expect(content).toContain("Partner Program");
    expect(content).toContain("client_id");
    expect(content).toContain("webhook");
  });

  it("webhook-event-catalog.md exists and has content", () => {
    const filePath = path.join(process.cwd(), "docs/webhook-event-catalog.md");
    expect(fs.existsSync(filePath)).toBe(true);
    const content = fs.readFileSync(filePath, "utf-8");
    expect(content.length).toBeGreaterThan(1000);
    expect(content).toContain("booking.created");
    expect(content).toContain("payment.completed");
    expect(content).toContain("X-QUE-Signature");
  });

  it("mcp-ecosystem.md exists and has content", () => {
    const filePath = path.join(process.cwd(), "docs/mcp-ecosystem.md");
    expect(fs.existsSync(filePath)).toBe(true);
    const content = fs.readFileSync(filePath, "utf-8");
    expect(content.length).toBeGreaterThan(1000);
    expect(content).toContain("MCP");
    expect(content).toContain("tool");
    expect(content).toContain("stdio");
  });

  it("Phase 32 migration file exists", () => {
    const migrationPath = path.join(
      process.cwd(),
      "supabase/migrations/20260819000002_phase32_partners.sql",
    );
    expect(fs.existsSync(migrationPath)).toBe(true);
    const content = fs.readFileSync(migrationPath, "utf-8");
    expect(content).toContain("CREATE TABLE IF NOT EXISTS partners");
    expect(content).toContain("CREATE TABLE IF NOT EXISTS partner_apps");
    expect(content).toContain("CREATE TABLE IF NOT EXISTS partner_abuse_queue");
    expect(content).toContain("CREATE TABLE IF NOT EXISTS oauth_tokens");
  });
});
