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

  test("marketing_leads: missing form_id is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("marketing_leads").insert({
      email: "lead@example.com",
    } as any);
    expect(error).not.toBeNull();
  });

  test("form_submissions: invalid form_id is rejected", async () => {
    const sb = anon();
    const { error } = await sb.from("form_submissions").insert({
      form_id: "00000000-0000-0000-0000-000000000000",
      payload: {},
    } as any);
    expect(error).not.toBeNull();
  });

  test("platform_errors: anonymous cannot inject arbitrary error rows", async () => {
    const sb = anon();
    const { error } = await sb.from("platform_errors").insert({
      message: "fake",
      level: "error",
    } as any);
    expect(error).not.toBeNull();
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
