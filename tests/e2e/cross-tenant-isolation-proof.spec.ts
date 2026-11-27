import { test, expect } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PASSWORD, TENANT_A, TENANT_B } from "./fixtures/tenants";
// TM-1: shared chooser-aware sign-in (tests/e2e/fixtures/auth.ts).
import { signIn } from "./fixtures/auth";

/**
 * Phase 13 (TODO-HARDENING.md §13): Tenant Isolation Proof.
 *
 * Verifies that the isolation boundaries (RLS + requireCompanyAccess middleware)
 * hold against authenticated cross-tenant probing.
 *
 * TM-4 repair (Phase 01 continuation, 2026-11-27): the two transport tests in
 * this file previously posted to `/_tanstack`, a retired transport that
 * returns 404 for every request. The cancel test asserted only "status >=
 * 400", so the 404 made it pass without ever reaching the code under test —
 * a vacuous pass. Both tests now exercise the real enforcement layer the
 * product actually exposes (the public PostgREST RPCs, anon-executable by
 * design), and a separate, deliberately named test asserts the retired
 * transport's absence so a 404 can never again be mistaken for proof.
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
const SUPABASE_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY!;

function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

async function signedInClient(email: string): Promise<SupabaseClient> {
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  return c;
}

async function companyIdBySlug(email: string, slug: string): Promise<string> {
  const c = await signedInClient(email);
  const { data, error } = await c.from("companies").select("id").eq("slug", slug).single();
  if (error || !data) throw new Error(`resolve company ${slug} as ${email}: ${error?.message}`);
  return data.id as string;
}

test.describe("Cross-Tenant Isolation Proof", () => {
  test("Owner A cannot read Owner B's dashboard data via cross-companyId probing", async ({
    page,
  }) => {
    // 1. Sign in as Owner A
    await signIn(page, TENANT_A.ownerEmail);
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Resolve Owner B's companyId from the seed (as Owner B — RLS hides
    // it from Owner A). The previous hardcoded all-zeros-style UUID named
    // no real company, so the probe tested a nonexistent tenant.
    const beamCoId = await companyIdBySlug(TENANT_B.ownerEmail, TENANT_B.slug);

    // 3. Attempt to view Beam Co's settings while logged in as Owner A.
    // requireCompanyAccess throws ForbiddenError (403).
    await page.goto(`/dashboard/settings?companyId=${beamCoId}`);

    // Wait for the app to settle past its SSR shell ("QUE loading…")
    // before reading the body — an immediate read races hydration and
    // asserts against the shell, not the rendered outcome.
    await page.waitForFunction(
      () => {
        const t = document.body?.innerText ?? "";
        return t.length > 20 && !/loading…/i.test(t);
      },
      undefined,
      { timeout: 15_000 },
    );
    // Primary isolation assertion: no Beam Co data is present.
    const body = await page.textContent("body");
    expect(body?.toLowerCase()).not.toContain("beam co");
    // The denial is the product's 403 access page. Its actual copy —
    // measured live — is "403 / you don't have access / ask your account
    // owner to grant you the registered capability permission"; it does
    // not use the word "forbidden" (the previous assertion's vocabulary,
    // which failed even when the denial rendered correctly).
    const settled = (body?.toLowerCase() ?? "").replace(/\s+/g, " ");
    expect(settled).toContain("403");
    expect(settled).toContain("don't have access");
  });

  test("cancel_booking_by_customer rejects an email mismatch and leaves the booking untouched", async () => {
    // Resolve a real, non-cancelled Acme booking carrying a customer email,
    // read as Owner A under RLS. (The previous hardcoded booking UUID does
    // not exist in the seed.)
    const ownerA = await signedInClient(TENANT_A.ownerEmail);
    const { data: booking, error: readError } = await ownerA
      .from("bookings")
      .select("id, customer_email, status")
      .not("customer_email", "is", null)
      .neq("status", "cancelled")
      .order("created_at", { ascending: true })
      .limit(1)
      .single();
    expect(readError).toBeNull();
    expect(booking).toBeTruthy();

    // Attempt the PUBLIC (anon) cancel path with Owner B's email — an
    // address that does not match the booking's customer email. The RPC
    // raises 'Email does not match booking.' before any state change.
    const anon = anonClient();
    const { error: rpcError } = await anon.rpc("cancel_booking_by_customer", {
      _booking_id: booking!.id,
      _customer_email: TENANT_B.ownerEmail,
      _reason: "Security Probe",
    });
    expect(rpcError, "mismatched-email cancel must be rejected").not.toBeNull();
    expect(rpcError!.message).toMatch(/email does not match/i);

    // The booking must be exactly as it was — rejection is not a cancel.
    const { data: after, error: afterError } = await ownerA
      .from("bookings")
      .select("status")
      .eq("id", booking!.id)
      .single();
    expect(afterError).toBeNull();
    expect(after!.status).toBe(booking!.status);
  });

  test("booking_by_management_token returns nothing for an unguessable token", async () => {
    const anon = anonClient();
    const randomToken = "00000000-0000-0000-0000-ffffffffffff";
    const { data, error } = await anon.rpc("booking_by_management_token", {
      _token: randomToken,
    });
    expect(error).toBeNull();
    // The RPC returns jsonb: null when no booking carries the token. Any
    // booking-shaped object here would mean the token resolved — a leak.
    expect(data).toBeNull();
  });

  test("the retired /_tanstack transport is absent (404) and proves nothing about server functions", async ({
    request,
  }) => {
    // Deliberate absence assertion (TM-4): /_tanstack is NOT a live
    // server-function endpoint. These 404s are the expected, correct
    // behavior for a retired transport — they are recorded here so no
    // future test mistakes them for a working route or a working guard.
    const post = await request.post("/_tanstack", {
      data: { action: "cancelPublicBooking", data: {} },
    });
    expect(post.status()).toBe(404);
    const get = await request.get(`/_tanstack?action=getBookingByToken&data={}`);
    expect(get.status()).toBe(404);
  });
});
