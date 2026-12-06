/**
 * Unit tests for the compliance/erasure module.
 *
 * Covers:
 *   - TIER_1_TABLES / TIER_2_TABLES contents
 *   - RETENTION_CONFIG frozen and values
 *   - maskPii() deterministic hashing
 *   - generateConfirmToken() uniqueness and format
 *   - ErasureRequestRow type structure (via type-only assertions)
 *   - Security event names for compliance
 *   - Compliance evidence pack document existence and content
 */
import { describe, it, expect } from "vitest";
import {
  TIER_1_TABLES,
  TIER_2_TABLES,
  RETENTION_CONFIG,
  maskPii,
  generateConfirmToken,
  type ErasureRequestRow,
  type ErasureRequestStatus,
  type ErasureResult,
} from "@/lib/erasure.server";
import { SECURITY_EVENTS, SECURITY_SEVERITY } from "@/lib/security-events.server";
import fs from "node:fs";
import path from "node:path";

// ── Constants ────────────────────────────────────────────────────────────────

describe("TIER_1_TABLES", () => {
  it("contains bookings, customers, staff_members, event_types", () => {
    expect(TIER_1_TABLES).toContain("bookings");
    expect(TIER_1_TABLES).toContain("customers");
    expect(TIER_1_TABLES).toContain("staff_members");
    expect(TIER_1_TABLES).toContain("event_types");
    expect(TIER_1_TABLES.length).toBe(4);
  });
});

describe("TIER_2_TABLES", () => {
  it("contains security_events and webhook_delivery_attempts", () => {
    expect(TIER_2_TABLES).toContain("security_events");
    expect(TIER_2_TABLES).toContain("webhook_delivery_attempts");
    expect(TIER_2_TABLES.length).toBe(2);
  });
});

describe("RETENTION_CONFIG", () => {
  it("has correct retention thresholds", () => {
    expect(RETENTION_CONFIG.bookingRetentionDays).toBe(365);
    expect(RETENTION_CONFIG.customerEligibilityDays).toBe(180);
    expect(RETENTION_CONFIG.gdprProcessingDays).toBe(30);
    expect(RETENTION_CONFIG.requestExpiryDays).toBe(45);
  });

  it("is frozen (immutable)", () => {
    expect(Object.isFrozen(RETENTION_CONFIG)).toBe(true);
  });
});

// ── maskPii ──────────────────────────────────────────────────────────────────

describe("maskPii()", () => {
  it("replaces string fields with deterministic SHA-256 masked values", () => {
    const record = {
      id: "abc-123",
      customer_email: "test@example.com",
      customer_name: "John Doe",
      notes: "Some notes",
    };
    const result = maskPii(record, ["customer_email", "customer_name"]);
    expect(result.customer_email).toMatch(/^\[MASKED:[a-f0-9]{12}\]$/);
    expect(result.customer_name).toMatch(/^\[MASKED:[a-f0-9]{12}\]$/);
    expect(result.id).toBe("abc-123");
    expect(result.notes).toBe("Some notes");
  });

  it("produces the same mask for the same input value", () => {
    const a = maskPii({ email: "same@example.com" }, ["email"]);
    const b = maskPii({ email: "same@example.com" }, ["email"]);
    expect(a.email).toBe(b.email);
  });

  it("does not mask non-string fields", () => {
    const record = { count: 42, active: true };
    const result = maskPii(record, ["count", "active"]);
    expect(result.count).toBe(42);
    expect(result.active).toBe(true);
  });

  it("does not mask null or undefined fields", () => {
    const record = { a: null, b: undefined };
    const result = maskPii(record, ["a", "b"]);
    expect(result.a).toBeNull();
    expect(result.b).toBeUndefined();
  });

  it("returns a new object (does not mutate original)", () => {
    const record = { email: "test@example.com" };
    const result = maskPii(record, ["email"]);
    expect(result.email).not.toBe("test@example.com");
    expect(record.email).toBe("test@example.com");
  });
});

// ── generateConfirmToken ─────────────────────────────────────────────────────

describe("generateConfirmToken()", () => {
  it("returns a 64-character hex string", () => {
    const token = generateConfirmToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it("returns unique tokens on successive calls", () => {
    const a = generateConfirmToken();
    const b = generateConfirmToken();
    expect(a).not.toBe(b);
  });
});

// ── Type structure assertions ────────────────────────────────────────────────

describe("ErasureRequestRow type", () => {
  it("has the expected field keys", () => {
    // Type-only check: we verify the interface shape by constructing a valid row
    const row: ErasureRequestRow = {
      id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      tenant_id: "tenant-uuid",
      request_type: "customer_erasure",
      subject_email: "user@example.com",
      subject_id: null,
      status: "requested",
      confirm_token: "abc123",
      confirm_token_expiry: null,
      requested_at: "2026-08-19T00:00:00Z",
      confirmed_at: null,
      completed_at: null,
      rows_affected: 0,
      tables_touched: "[]",
      notes: null,
    };
    expect(row.id).toBeTruthy();
    expect(row.tenant_id).toBeTruthy();
    expect(["customer_erasure", "tenant_deletion", "retention_prune"]).toContain(row.request_type);
    expect(["requested", "confirmed", "processing", "completed", "failed", "expired"]).toContain(
      row.status,
    );
    expect(typeof row.rows_affected).toBe("number");
  });
});

describe("ErasureResult type", () => {
  it("has the expected field keys", () => {
    const result: ErasureResult = {
      requestId: "req-uuid",
      status: "completed",
      tablesTouched: ["customers", "bookings"],
      rowsAffected: 5,
      piiRemoved: true,
      auditLogged: true,
    };
    expect(result.requestId).toBeTruthy();
    expect(result.status).toBe("completed");
    expect(Array.isArray(result.tablesTouched)).toBe(true);
    expect(typeof result.rowsAffected).toBe("number");
    expect(typeof result.piiRemoved).toBe("boolean");
    expect(typeof result.auditLogged).toBe("boolean");
  });
});

describe("ErasureRequestStatus type", () => {
  it("accepts all valid statuses", () => {
    const statuses: ErasureRequestStatus[] = [
      "requested",
      "confirmed",
      "processing",
      "completed",
      "failed",
      "expired",
    ];
    expect(statuses.length).toBe(6);
  });
});

// ── Security event vocabulary ────────────────────────────────────────────────

describe("SECURITY_EVENTS compliance keys", () => {
  it("has all erasure-related event names", () => {
    expect(SECURITY_EVENTS.COMPLIANCE_ERASURE_REQUESTED).toBe("compliance.erasure_requested");
    expect(SECURITY_EVENTS.COMPLIANCE_ERASURE_CONFIRMED).toBe("compliance.erasure_confirmed");
    expect(SECURITY_EVENTS.COMPLIANCE_ERASURE_COMPLETED).toBe("compliance.erasure_completed");
    expect(SECURITY_EVENTS.COMPLIANCE_ERASURE_FAILED).toBe("compliance.erasure_failed");
    expect(SECURITY_EVENTS.COMPLIANCE_ERASURE_EXPIRED).toBe("compliance.erasure_expired");
  });
});

// ── Compliance evidence pack document ────────────────────────────────────────

describe("Compliance evidence pack", () => {
  const packPath = path.resolve(process.cwd(), "docs/compliance-evidence-pack.md");

  it("exists on disk", () => {
    expect(fs.existsSync(packPath)).toBe(true);
  });

  it("contains all required sections", () => {
    const content = fs.readFileSync(packPath, "utf-8");
    expect(content).toContain("Tenant Isolation");
    expect(content).toContain("Encryption Scopes");
    expect(content).toContain("Secret Rotation");
    expect(content).toContain("Disaster Recovery");
    expect(content).toContain("Tamper-Evident Audit Trail");
    expect(content).toContain("Alert Rules");
    expect(content).toContain("GDPR Data Erasure");
    expect(content).toContain("Incident Response");
    expect(content).toContain("Claim-to-Evidence Mapping");
  });

  it("references all key artifacts", () => {
    const content = fs.readFileSync(packPath, "utf-8");
    expect(content).toContain("docs/rls-policy-inventory.md");
    expect(content).toContain("src/lib/secret-encryption.server.ts");
    expect(content).toContain("docs/disaster-recovery-runbook.md");
    expect(content).toContain("src/lib/security-events.server.ts");
    expect(content).toContain("ops/prometheus/alerts.yml");
    expect(content).toContain("src/lib/erasure.server.ts");
    expect(content).toContain("docs/incident-playbooks.md");
  });
});

// ── SECURITY.md ──────────────────────────────────────────────────────────────

describe("SECURITY.md", () => {
  const secPath = path.resolve(process.cwd(), "SECURITY.md");

  it("exists on disk", () => {
    expect(fs.existsSync(secPath)).toBe(true);
  });

  it("contains vulnerability disclosure process", () => {
    const content = fs.readFileSync(secPath, "utf-8");
    expect(content.toLowerCase()).toContain("disclosure");
    expect(content.toLowerCase()).toContain("scope");
    expect(content.toLowerCase()).toContain("severity");
  });
});
