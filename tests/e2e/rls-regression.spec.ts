/**
 * RLS + SECURITY DEFINER regression tests.
 *
 * Verifies unauthenticated network requests cannot:
 *   - INSERT into protected tables that previously had `WITH CHECK (true)`
 *   - EXECUTE SECURITY DEFINER functions whose EXECUTE was revoked from anon
 *   - the four RLS helpers whose anon EXECUTE is a deliberate, documented
 *     chain decision (BE-1): callable by anon, answering `false`
 *
 * Uses the publishable (anon) key only — no session, no service role.
 */
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY!;

function anon() {
  return createClient(URL, KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

test.describe("RLS — anon INSERT must be blocked or constrained", () => {
  test("analytics_events: cannot spoof user_id", async () => {
    const sb = anon();
    const { error } = await sb.from("analytics_events").insert({
      event_name: "evil",
      user_id: "00000000-0000-0000-0000-000000000001",
    } as any);
    expect(error).not.toBeNull();
  });

  test("support_tickets: cannot spoof user_id as anon", async () => {
    const sb = anon();
    const { error } = await sb.from("support_tickets").insert({
      contact_email: "x@y.z",
      subject: "spoof",
      message: "spoof attempt — must be rejected",
      category: "other",
      user_id: "00000000-0000-0000-0000-000000000001",
    } as any);
    expect(error).not.toBeNull();
  });

  // marketing_leads — the real anonymous contract, derived from the
  // migration chain and the application code (PR #30 pre-merge closure,
  // 2026-12-03). The table has NO form_id column by design (the chain's
  // CREATE TABLE and every later touch agree); the previous assertion
  // ("missing form_id is rejected") pinned a column that never existed.
  // The actual contract, per the chain's final policy state
  // (20260728123405) and the /api/public/marketing.lead route, which
  // inserts through this same anon path:
  //   - anon INSERT is the public lead-capture path and succeeds ONLY
  //     for a well-formed email (present, <= 320 chars, email-shaped) —
  //     the policy's WITH CHECK is the enforcement;
  //   - malformed, over-length, or missing email is rejected;
  //   - anon cannot read, update, or delete leads (reads/deletes are
  //     super-admin policies on the authenticated role; there is no
  //     UPDATE policy at all). Denial may surface as an error or as a
  //     zero-row result depending on which layer (grant vs RLS) refuses,
  //     so the assertions pin the outcome: no rows visible, no rows
  //     mutated.
  const LEAD_TAG = `rls-probe-${Date.now()}@example.com`;

  test("marketing_leads: well-formed lead is accepted (public capture contract)", async () => {
    const sb = anon();
    const { error } = await sb.from("marketing_leads").insert({
      email: LEAD_TAG,
      source: "rls-regression",
    } as any);
    expect(error).toBeNull();
  });

  test("marketing_leads: malformed email is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("marketing_leads").insert({
      email: "not-an-email",
    } as any);
    expect(error).not.toBeNull();
  });

  test("marketing_leads: over-length email is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("marketing_leads").insert({
      email: `${"a".repeat(310)}@example.com`,
    } as any);
    expect(error).not.toBeNull();
  });

  test("marketing_leads: missing email is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("marketing_leads").insert({
      name: "no email supplied",
    } as any);
    expect(error).not.toBeNull();
  });

  test("marketing_leads: anon cannot read submitted leads", async () => {
    const sb = anon();
    const { data, error } = await sb
      .from("marketing_leads")
      .select("*")
      .eq("email", LEAD_TAG);
    if (!error) expect(data ?? []).toEqual([]);
  });

  test("marketing_leads: anon cannot update or delete leads", async () => {
    const sb = anon();
    const upd = await sb
      .from("marketing_leads")
      .update({ name: "tampered" } as any)
      .eq("email", LEAD_TAG)
      .select();
    if (!upd.error) expect(upd.data ?? []).toEqual([]);
    const del = await sb
      .from("marketing_leads")
      .delete()
      .eq("email", LEAD_TAG)
      .select();
    if (!del.error) expect(del.data ?? []).toEqual([]);
  });

  test("form_submissions: invalid form_id is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("form_submissions").insert({
      form_id: "00000000-0000-0000-0000-000000000000",
      payload: {},
    } as any);
    expect(error).not.toBeNull();
  });

  // platform_errors — the real anonymous contract (PR #30 pre-merge
  // closure, 2026-12-03; full investigation in
  // docs/handoffs/muse-frontend.md). The chain NEVER grants INSERT on
  // this table to anon (creating migration 20260625071124 and the
  // full-schema replay 20260728122648 agree: anon SELECT, authenticated
  // SELECT+INSERT, service_role ALL), and an isolated database built
  // from the chain refuses anon inserts with a privilege error. The
  // application never writes this table with the anon key — browser
  // reports go through the reportClientError server function, which
  // validates/scrubs/caps the payload and writes with service_role.
  // Staging carried hosted-era excess grants (ALL to anon) that made
  // the insert below succeed; migration 20261128160000 restored the
  // chain grant state on staging. The contract pinned here:
  //   - anon cannot insert error rows at all;
  //   - anon cannot read error rows (the only SELECT policy is
  //     super-admin on the authenticated role);
  //   - anon cannot update or delete error rows.
  // Denial may surface as an error or a zero-row result depending on
  // the refusing layer, so read/mutation assertions pin the outcome.
  test("platform_errors: anonymous cannot inject arbitrary error rows", async () => {
    const sb = anon();
    const { error } = await sb.from("platform_errors").insert({
      message: "fake",
      level: "error",
    } as any);
    expect(error).not.toBeNull();
  });

  test("platform_errors: anonymous cannot read error rows", async () => {
    const sb = anon();
    const { data, error } = await sb.from("platform_errors").select("*").limit(1);
    if (!error) expect(data ?? []).toEqual([]);
  });

  test("platform_errors: anonymous cannot update or delete error rows", async () => {
    const sb = anon();
    const upd = await sb
      .from("platform_errors")
      .update({ message: "tampered" } as any)
      .eq("message", "fake")
      .select();
    if (!upd.error) expect(upd.data ?? []).toEqual([]);
    const del = await sb
      .from("platform_errors")
      .delete()
      .eq("message", "fake")
      .select();
    if (!del.error) expect(del.data ?? []).toEqual([]);
  });

  test("routing_submissions: anon cannot insert without valid form", async () => {
    const sb = anon();
    const { error } = await sb.from("routing_submissions").insert({
      form_id: "00000000-0000-0000-0000-000000000000",
      answers: {},
    } as any);
    expect(error).not.toBeNull();
  });

  test("newsletter_subscribers: malformed email is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("newsletter_subscribers").insert({
      email: "not-an-email",
    } as any);
    expect(error).not.toBeNull();
  });
});

test.describe("SECURITY DEFINER — anon EXECUTE must be revoked", () => {
  const FORBIDDEN_RPCS: Array<[string, Record<string, unknown>]> = [
    [
      "count_service_bookings",
      {
        _service_id: "00000000-0000-0000-0000-000000000000",
        _from: new Date().toISOString(),
        _to: new Date().toISOString(),
      },
    ],
    ["get_db_hotspots", { _limit: 5 }],
    ["reset_db_hotspots", {}],
    ["prune_observability", {}],
  ];

  for (const [fn, args] of FORBIDDEN_RPCS) {
    test(`anon cannot call ${fn}()`, async () => {
      const sb = anon();
      const { error } = await sb.rpc(fn as any, args as any);
      // Either PostgREST returns an explicit permission error, or the RPC
      // is hidden entirely from the anon schema cache. Both are acceptable.
      expect(error).not.toBeNull();
    });
  }
});

test.describe("SECURITY DEFINER — deliberate anon EXECUTE grants (BE-1)", () => {
  // BE-1 — ruled Option 1 (OD3 migration-apply plan, BE-1 determination;
  // executed as test maintenance in WS20, 2026-11-28): the migration
  // chain DELIBERATELY grants anon EXECUTE on these four helpers. They
  // are referenced by RLS policy expressions across the schema (granted
  // for that reason in 20260625174703); the mid-chain lockdown was
  // reversed twice, with the tradeoff recorded in 20260819000012 ("the
  // direct-RPC oracle cost — (coarse role-membership probing) is
  // accepted") and the is_company_member grant restored by 20260728092319.
  // The helpers return booleans, not rows. These tests pin the
  // deliberate state — callable by anon, answering `false` for a
  // nonexistent user/company — NOT the revoked state an earlier version
  // of this spec asserted.
  const GRANTED_RPCS: Array<[string, Record<string, unknown>]> = [
    ["has_role", { _user_id: "00000000-0000-0000-0000-000000000001", _role: "super_admin" }],
    [
      "is_company_member",
      {
        _company: "00000000-0000-0000-0000-000000000000",
        _user: "00000000-0000-0000-0000-000000000001",
      },
    ],
    ["can_edit_cms", { _user_id: "00000000-0000-0000-0000-000000000001" }],
    [
      "has_permission",
      { _user_id: "00000000-0000-0000-0000-000000000001", _permission: "anything" },
    ],
  ];

  for (const [fn, args] of GRANTED_RPCS) {
    test(`anon can call ${fn}() — deliberate grant, answers false`, async () => {
      const sb = anon();
      const { data, error } = await sb.rpc(fn as any, args as any);
      expect(error).toBeNull();
      expect(data).toBe(false);
    });
  }
});

test.describe("RLS — anon SELECT on sensitive tables", () => {
  const FORBIDDEN_READS = [
    "support_tickets",
    "tenant_tickets",
    "audit_log",
    "platform_settings",
    "company_secrets",
    "user_roles",
  ];

  for (const table of FORBIDDEN_READS) {
    test(`anon cannot read ${table}`, async () => {
      const sb = anon();
      const { data, error } = await sb
        .from(table as any)
        .select("*")
        .limit(1);
      // RLS returns empty array OR explicit error — both prove no leakage.
      if (!error) expect(data ?? []).toEqual([]);
    });
  }
});
