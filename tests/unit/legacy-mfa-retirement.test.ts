import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const MIGRATION = "supabase/migrations/20261218010000_legacy_mfa_retirement.sql";

describe("legacy MFA retirement", () => {
  it("legacy module and generated table types are gone", () => {
    expect(existsSync(join(root, "src/lib/mfa-enrollment.server.ts"))).toBe(false);
    const types = read("src/integrations/supabase/types.ts");
    expect(types).not.toContain("mfa_secrets");
    expect(types).not.toContain("recovery_codes");
  });

  it("migration is guarded: refuses non-empty legacy tables before dropping", () => {
    const sql = read(MIGRATION);
    expect(sql).toContain("legacy_mfa_retirement_blocked: mfa_secrets is not empty");
    expect(sql).toContain("legacy_mfa_retirement_blocked: recovery_codes is not empty");
    const guard = sql.indexOf("legacy_mfa_retirement_blocked");
    expect(sql.indexOf("DROP TABLE IF EXISTS public.mfa_secrets")).toBeGreaterThan(guard);
    expect(sql.indexOf("DROP TABLE IF EXISTS public.recovery_codes")).toBeGreaterThan(guard);
    expect(sql).toContain(
      "DROP FUNCTION IF EXISTS public.apply_account_totp_step(uuid, uuid, bigint, text)",
    );
    expect(sql).toContain(
      "DROP FUNCTION IF EXISTS public.consume_account_recovery_code(uuid, text)",
    );
    expect(sql).toContain(
      "DROP FUNCTION IF EXISTS public.replace_pending_account_mfa(uuid, text, text[])",
    );
  });

  it("native GoTrue MFA is untouched by the migration", () => {
    const sql = read(MIGRATION);
    expect(sql).not.toMatch(/DROP[^;]*auth\.mfa/i);
    expect(sql).not.toMatch(/ALTER TABLE auth\./i);
  });

  it("reminder_sms_enabled defaults false and existing companies are set false", () => {
    const sql = read(MIGRATION);
    expect(sql).toContain("ALTER COLUMN reminder_sms_enabled SET DEFAULT false");
    expect(sql).toMatch(/UPDATE public\.companies[\s\S]*SET reminder_sms_enabled = false/);
  });

  it("security fixtures assert absence instead of exercising legacy RPCs", () => {
    const sql = read("tests/security/account-security-transactions.local.sql");
    expect(sql).toContain("Legacy MFA objects still exist");
    expect(sql).not.toContain("replace_pending_account_mfa(actor");
    const py = read("tests/security/account-security-concurrency.local.py");
    expect(py).toContain("Legacy MFA tables still exist");
    expect(py).not.toContain("consume_account_recovery_code");
  });
});
