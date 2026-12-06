import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { bindGateForSuppression, suppressedCompanyFilter } from "../../src/lib/customer.functions";

const root = resolve(import.meta.dirname, "../..");
const migrationSource = readFileSync(
  resolve(root, "supabase/migrations/20261204120000_customer_link_suppressions.sql"),
  "utf8",
);
const functionsSource = readFileSync(resolve(root, "src/lib/customer.functions.ts"), "utf8");

// WS1d / F-Q1-1: a customer's self-unlink must be durable — the login
// page's automatic bind must not silently recreate the link, and the
// persisted-link reads must not re-surface
// detached history. Only an explicit re-link clears the suppression.
describe("Customer link suppression (WS1d, F-Q1-1)", () => {
  it("migration creates the tombstone table with a unique (company, user) pair", () => {
    expect(migrationSource).toContain("CREATE TABLE public.customer_link_suppressions");
    expect(migrationSource).toContain("UNIQUE (company_id, user_id)");
  });

  it("migration exposes no anon/authenticated surface", () => {
    expect(migrationSource).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migrationSource).toContain(
      "REVOKE ALL ON public.customer_link_suppressions FROM PUBLIC, anon, authenticated",
    );
    expect(migrationSource).toContain(
      "GRANT ALL ON public.customer_link_suppressions TO service_role",
    );
    // No policies are created for API roles at all.
    expect(migrationSource).not.toContain("CREATE POLICY");
  });

  it("gate: suppressed + no relink flag blocks the automatic bind", () => {
    expect(bindGateForSuppression(true, undefined)).toBe("blocked_unlinked");
    expect(bindGateForSuppression(true, false)).toBe("blocked_unlinked");
  });

  it("gate: explicit re-link proceeds past a suppression", () => {
    expect(bindGateForSuppression(true, true)).toBe("proceed");
  });

  it("gate: no suppression proceeds (first-time binding preserved)", () => {
    expect(bindGateForSuppression(false, undefined)).toBe("proceed");
    expect(bindGateForSuppression(false, true)).toBe("proceed");
  });

  it("suppressed filter: empty set means no exclusion clause", () => {
    expect(suppressedCompanyFilter(new Set())).toBeNull();
  });

  it("suppressed filter: ids render as a PostgREST in-list", () => {
    const filter = suppressedCompanyFilter(
      new Set(["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"]),
    );
    expect(filter).toBe(
      "(11111111-1111-1111-1111-111111111111,22222222-2222-2222-2222-222222222222)",
    );
  });

  it("bind consults the suppression before upserting and clears it only after a re-link", () => {
    const gateAt = functionsSource.indexOf("bindGateForSuppression(suppressed, data.relink)");
    const upsertAt = functionsSource.indexOf('.from("customer_accounts")\n      .upsert(');
    expect(gateAt).toBeGreaterThan(-1);
    expect(upsertAt).toBeGreaterThan(gateAt);
    expect(functionsSource).toContain('reason: "unlinked"');
    expect(functionsSource).toContain(
      "await clearLinkSuppression(bindAdmin, company.id, context.userId)",
    );
  });

  it("both unbind paths record the suppression", () => {
    const occurrences = functionsSource.split("recordLinkSuppression(").length - 1;
    // One helper definition + self path + owner path.
    expect(occurrences).toBe(3);
  });

  it("both persisted-link read handlers explicitly exclude suppressed companies", () => {
    const occurrences =
      functionsSource.split("loadSuppressedCompanyIds(supabaseAdmin, context.userId)").length - 1;
    expect(occurrences).toBe(2);
    expect(functionsSource).not.toContain('.ilike("customer_email"');
    expect(functionsSource).toContain('.not("company_id", "in", suppressedFilter)');
  });
});
