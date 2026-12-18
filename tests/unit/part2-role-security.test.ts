import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COMPANY_ROW_COLUMNS } from "@/lib/companies.functions";

/**
 * Part 2 role/security audit pins (2026-12-18, migration 20261218160000).
 * Production role simulation proved anon could select legacy credential
 * columns on published companies, staff could read bookings'
 * management_token, and any company member could read company-wide
 * customer PII through member-readable tables. These pins keep the
 * migration, the explicit company projection, and the server-function
 * gates from regressing. Behavioural proof lives in the disposable-stack
 * run recorded in the part-2 audit report.
 */
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const migration = read("supabase/migrations/20261218160000_part2_role_security_hardening.sql");

const SECRET_COMPANY_COLUMNS = [
  "resend_api_key",
  "twilio_account_sid",
  "twilio_auth_token",
  "twilio_from_number",
  "ultramsg_instance_id",
  "ultramsg_token",
  "custom_domain_verify_token",
];

describe("part2 role security hardening", () => {
  it("company projection never carries credential columns", () => {
    for (const column of SECRET_COMPANY_COLUMNS) {
      expect(COMPANY_ROW_COLUMNS).not.toContain(column);
    }
    expect(COMPANY_ROW_COLUMNS).toContain("id");
    expect(COMPANY_ROW_COLUMNS).toContain("slug");
  });

  it("migration revokes credential columns from Data API roles", () => {
    for (const column of SECRET_COMPANY_COLUMNS) {
      expect(migration).toContain(column);
    }
    expect(migration).toContain(
      "REVOKE SELECT, INSERT, UPDATE ON public.companies FROM anon, authenticated",
    );
    expect(migration).toContain("REVOKE SELECT ON public.bookings FROM anon, authenticated");
    expect(migration).toContain("'management_token', 'idempotency_key'");
  });

  it("oauth_tokens is service-role only and invite cleanup is not public", () => {
    expect(migration).toContain('DROP POLICY IF EXISTS "oauth_tokens_system"');
    expect(migration).toContain(
      "REVOKE ALL ON public.oauth_tokens FROM anon, authenticated, PUBLIC",
    );
    expect(migration).toMatch(
      /REVOKE EXECUTE ON FUNCTION public\.cleanup_expired_invite_tokens\(\)/,
    );
  });

  it("member-readable PII policies are replaced with owner-scoped ones", () => {
    for (const policy of [
      "Members view their company reminders",
      "members manage waitlist",
      "members manage coupons",
      "feature_flags member manage",
      "subscriptions member read",
      "members read domain audit",
    ]) {
      expect(migration).toContain(`DROP POLICY IF EXISTS "${policy}"`);
    }
    expect(migration).toContain("waitlist owner manage");
    expect(migration).toContain("reminders owner or communications manager read");
  });

  it("public catalogue reads require a published company", () => {
    expect(migration).toContain('CREATE POLICY "services public read"');
    expect(migration).toContain('CREATE POLICY "staff public read"');
    expect(migration.match(/c\.is_published/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("privileged-column guards exist for companies, staff, customer accounts", () => {
    expect(migration).toContain("guard_companies_privileged_columns");
    expect(migration).toContain("guard_staff_members_self_update");
    expect(migration).toContain("guard_customer_accounts_binding");
    expect(migration).toContain("is_suspended IS DISTINCT FROM OLD.is_suspended");
  });

  it("domain audit never records the verify token", () => {
    const src = read("src/lib/domain.functions.ts");
    expect(src).not.toMatch(/logAudit\([^)]*\{ token \}\)/);
    expect(migration).toContain("details = details - 'token'");
  });

  it("dispute evidence is owner/super/assigned-staff only, not any member", () => {
    const src = read("src/lib/dispute-evidence.functions.ts");
    expect(src).not.toContain("requireCompanyAccess");
    expect(src).toContain("isAssignedStaff");
  });

  it("no wildcard companies select remains on user-client paths", () => {
    for (const file of ["src/lib/companies.functions.ts", "src/lib/tickets.functions.ts"]) {
      const src = read(file);
      expect(src).not.toMatch(/from\("companies"\)\s*\.select\("\*"\)/);
      expect(src).not.toContain("companies(*)");
    }
  });
});
