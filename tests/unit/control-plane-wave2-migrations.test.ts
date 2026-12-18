import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Wave 2 migrations (authored, NOT applied to production): additive
 * only, RLS + no anon grants on new tables, append-only history,
 * WS12 RPC discipline (authorization inside the boundary, no client
 * EXECUTE on the assert helper, no anon EXECUTE anywhere).
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const MIG = {
  indexes: "supabase/migrations/20261219010000_control_plane_admin_search_indexes.sql",
  subscriptions:
    "supabase/migrations/20261219020000_control_plane_subscription_events_plan_versions.sql",
  promotions: "supabase/migrations/20261219030000_control_plane_platform_promotions.sql",
  ledger: "supabase/migrations/20261219040000_control_plane_financial_ledger.sql",
  rpcs: "supabase/migrations/20261219050000_control_plane_admin_mutation_rpcs.sql",
  support: "supabase/migrations/20261219060000_control_plane_support_ticket_notes.sql",
};
const ALL = Object.values(MIG).map(read).join("\n");

const NEW_TABLES = [
  "plan_versions",
  "subscription_events",
  "platform_promotions",
  "platform_promotion_redemptions",
  "platform_financial_ledger",
  "support_ticket_notes",
];

describe("wave 2 migrations", () => {
  it("are additive: no DROP TABLE/COLUMN, no destructive alters", () => {
    expect(ALL).not.toMatch(/DROP TABLE/i);
    expect(ALL).not.toMatch(/DROP COLUMN/i);
    expect(ALL).not.toMatch(/TRUNCATE/i);
    for (const sql of Object.values(MIG).map(read)) {
      expect(sql).toMatch(/IF NOT EXISTS|CREATE OR REPLACE/);
    }
  });

  it("every new table enables RLS and revokes anon/authenticated broad grants", () => {
    for (const table of NEW_TABLES) {
      expect(ALL, table).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      expect(ALL, table).toContain(
        `REVOKE ALL ON public.${table} FROM PUBLIC, anon, authenticated`,
      );
      expect(ALL, table).not.toMatch(new RegExp(`GRANT [^;]*ON public\\.${table} TO anon`));
    }
  });

  it("history tables are append-only via trigger", () => {
    for (const table of [
      "subscription_events",
      "platform_promotion_redemptions",
      "support_ticket_notes",
    ]) {
      expect(ALL, table).toContain(`BEFORE UPDATE OR DELETE ON public.${table}`);
    }
    expect(ALL).toContain("platform_financial_ledger_immutable");
    expect(ALL).toContain("reconciliation_state");
  });

  it("RPCs check authorization inside the boundary; helper has no client EXECUTE", () => {
    expect(ALL).toContain("control_plane_assert_super_admin()");
    expect(ALL).toMatch(
      /REVOKE ALL ON FUNCTION public\.control_plane_assert_super_admin\(\)\s*\n?\s*FROM PUBLIC, anon, authenticated/,
    );
    expect(ALL).toContain("auth.jwt() ->> 'aal'");
    expect(ALL).toContain("current_session_active()");
    // No anon EXECUTE grants on any new function.
    expect(ALL).not.toMatch(/GRANT EXECUTE[^;]*TO [^;]*\banon\b/);
    for (const fn of [
      "admin_set_tenant_suspension",
      "admin_set_tenant_plan",
      "admin_set_subscription_status",
      "redeem_platform_promotion",
      "record_platform_ledger_entry",
    ]) {
      expect(ALL, fn).toContain(`CREATE OR REPLACE FUNCTION public.${fn}(`);
      expect(ALL, fn).toContain("SECURITY DEFINER");
    }
  });

  it("promotions are platform-scoped (not tenant coupons) and redemption is idempotent", () => {
    const sql = read(MIG.promotions);
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.platform_promotions");
    expect(sql).not.toMatch(/REFERENCES public\.coupons|CREATE TABLE[^;]*coupons/);
    expect(sql).toContain("UNIQUE (idempotency_key)");
    expect(sql).toContain("idempotent_replay");
    expect(sql).toContain("FOR UPDATE");
  });

  it("ledger is separate from wallet_ledger and snapshots exist on subscriptions", () => {
    expect(read(MIG.ledger)).toContain("separate from public.wallet_ledger");
    const subs = read(MIG.subscriptions);
    for (const col of [
      "plan_version_id",
      "price_cents_snapshot",
      "currency_snapshot",
      "billing_interval_snapshot",
    ]) {
      expect(subs, col).toContain(`ADD COLUMN IF NOT EXISTS ${col}`);
    }
  });

  it("generated types were hand-extended for the new schema", () => {
    const types = read("src/integrations/supabase/types.ts");
    for (const table of NEW_TABLES) expect(types, table).toContain(`      ${table}: {`);
    expect(types).toContain("price_cents_snapshot");
    expect(types).toContain("redeem_platform_promotion");
    expect(types).toContain("Hand-extended");
  });
});
