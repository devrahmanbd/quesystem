/**
 * Expand-and-Contract Migration Framework Contract Tests (Track 3: Phase 13)
 *
 * Verifies:
 * 1. Migration safety linter detection of destructive immediate operations (DROP COLUMN, direct type alters, lock-prone indices).
 * 2. Allowance of DROP COLUMN exclusively in verified Phase 4 Contract migrations.
 * 3. Application-layer Dual-Write compatibility adapter behavior across all 4 phases.
 * 4. Coalesced read resolution between legacy and evolutionary columns.
 * 5. Presence and structure of the Phase 4 Contract template checklist.
 */

import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { lintMigrationSql } from "../../scripts/ops/verify-migration-safety.mjs";
import { applyDualWrite, readCoalescedField } from "../../src/lib/dual-write-adapter";

describe("Phase 13.1 — Migration Safety Linter Rules", () => {
  it("rejects immediate DROP COLUMN without Phase 4 contract header", () => {
    const unsafeSql = `
      ALTER TABLE bookings DROP COLUMN legacy_notes;
    `;
    const violations = lintMigrationSql("20260910000001_unsafe.sql", unsafeSql);
    expect(violations.length).toBe(1);
    expect(violations[0].rule).toContain("Disallowed immediate DROP COLUMN");
  });

  it("permits DROP COLUMN when explicitly designated as Phase 4 Contract migration", () => {
    const contractSql = `
      -- PHASE 4: CONTRACT
      BEGIN;
      ALTER TABLE bookings DROP COLUMN legacy_notes;
      COMMIT;
    `;
    const violations = lintMigrationSql("20260910000002_contract.sql", contractSql);
    expect(violations.length).toBe(0);
  });

  it("rejects direct ALTER COLUMN TYPE operations", () => {
    const unsafeSql = `
      ALTER TABLE services ALTER COLUMN duration_minutes TYPE bigint;
    `;
    const violations = lintMigrationSql("20260910000003_unsafe.sql", unsafeSql);
    expect(violations.length).toBe(1);
    expect(violations[0].rule).toContain("Disallowed direct ALTER COLUMN TYPE");
  });

  it("rejects CREATE INDEX without CONCURRENTLY", () => {
    const unsafeSql = `
      CREATE INDEX idx_bookings_customer_id ON bookings (customer_id);
    `;
    const violations = lintMigrationSql("20260910000004_unsafe.sql", unsafeSql);
    expect(violations.length).toBe(1);
    expect(violations[0].rule).toContain("CREATE INDEX must specify CONCURRENTLY");
  });

  it("accepts CREATE INDEX CONCURRENTLY", () => {
    const safeSql = `
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_bookings_customer_id ON bookings (customer_id);
    `;
    const violations = lintMigrationSql("20260910000005_safe.sql", safeSql);
    expect(violations.length).toBe(0);
  });

  it("rejects adding NOT NULL column without DEFAULT", () => {
    const unsafeSql = `
      ALTER TABLE visitor_personas ADD COLUMN platform_os text NOT NULL;
    `;
    const violations = lintMigrationSql("20260910000006_unsafe.sql", unsafeSql);
    expect(violations.length).toBe(1);
    expect(violations[0].rule).toContain("Adding NOT NULL column without DEFAULT");
  });

  it("accepts adding NOT NULL column with DEFAULT", () => {
    const safeSql = `
      ALTER TABLE visitor_personas ADD COLUMN platform_os text NOT NULL DEFAULT 'unknown';
    `;
    const violations = lintMigrationSql("20260910000007_safe.sql", safeSql);
    expect(violations.length).toBe(0);
  });
});

describe("Phase 13.2 — Dual-Write Compatibility Adapters", () => {
  const mapping = {
    legacyField: "customer_phone",
    evolutionaryField: "customer_phone_e164",
    serializeToEvolutionary: (phone: string) => phone.replace(/[^0-9+]/g, ""),
  };

  it("dual-writes to evolutionary column during Phase 2 (Dual-Write)", () => {
    const payload = {
      name: "Alice",
      customer_phone: "(555) 123-4567",
    };

    const result = applyDualWrite(payload, mapping, "phase_2_dual_write");
    expect(result.customer_phone).toBe("(555) 123-4567");
    expect(result.customer_phone_e164).toBe("5551234567");
  });

  it("dual-writes to legacy column if evolutionary column is provided during Phase 2", () => {
    const payload = {
      name: "Bob",
      customer_phone_e164: "+15559876543",
    };

    const result = applyDualWrite(payload, mapping, "phase_2_dual_write");
    expect(result.customer_phone_e164).toBe("+15559876543");
    expect(result.customer_phone).toBe("+15559876543");
  });

  it("strips legacy column during Phase 4 (Contract)", () => {
    const payload = {
      name: "Charlie",
      customer_phone: "555-0000",
      customer_phone_e164: "+15550000000",
    };

    const result = applyDualWrite(payload, mapping, "phase_4_contract");
    expect(result.customer_phone).toBeUndefined();
    expect(result.customer_phone_e164).toBe("+15550000000");
  });

  it("resolves coalesced reads seamlessly across transition phases", () => {
    // Record having both fields
    const recordBoth = {
      customer_phone: "(555) 111-2222",
      customer_phone_e164: "+15551112222",
    };
    // In Phase 3 (Switch Read), prefer evolutionary
    expect(readCoalescedField(recordBoth, mapping, "phase_3_switch_read")).toBe("+15551112222");

    // Record having only legacy field (pre-backfill)
    const recordLegacy = {
      customer_phone: "(555) 333-4444",
      customer_phone_e164: null,
    };
    // Falls back to legacy safely
    expect(readCoalescedField(recordLegacy, mapping, "phase_3_switch_read")).toBe("(555) 333-4444");

    // Record having only evolutionary field
    const recordEvo = {
      customer_phone: null,
      customer_phone_e164: "+15555556666",
    };
    expect(readCoalescedField(recordEvo, mapping, "phase_3_switch_read")).toBe("+15555556666");
  });
});

describe("Phase 13.3 — Contract Migration Template & Checklist", () => {
  const templatePath = resolve(
    __dirname,
    "../../supabase/migrations/templates/contract_template.sql",
  );

  it("exists on disk and contains all pre-flight verification steps", () => {
    expect(existsSync(templatePath)).toBe(true);
    const content = readFileSync(templatePath, "utf8");

    expect(content).toContain("PHASE 4: CONTRACT TEMPLATE");
    expect(content).toContain("Phase 1 (Expand) applied");
    expect(content).toContain("Phase 2 (Dual-Write) verified");
    expect(content).toContain("Phase 3 (Switch Read) deployed");
    expect(content).toContain("ALTER TABLE target_table DROP COLUMN IF EXISTS legacy_column_name;");
    expect(content).toContain("SCHEMA_CONTRACT_APPLIED");
  });
});
