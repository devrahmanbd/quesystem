/**
 * Admission hardening (2026-11-25) — implements the audit's fix list.
 *
 * Layers, in order of strength:
 *   1. Source-contract assertions on the new migration
 *      (20261125050000_admission_hardening.sql) — each fix's markers.
 *   2. TS wiring assertions (series call, dead quota check removed, slug
 *      binding, version passing, wave re-plan, party-size threading).
 *   3. TTL sync between the SQL rule and the TS constant.
 *
 * The SQL behaviour itself is proven in the disposable DB
 * (tests/security/admission-hardening.local.sql + the runner script
 * scripts/run-admission-hardening-disposable.sh). The waitlist
 * party-size behaviour is proven against the fake store in
 * confirm-release-waitlist.test.ts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { IDEMPOTENCY_KEY_TTL_HOURS } from "../../src/lib/confirm-release-config";
import { replanReminderWaves } from "../../src/lib/reminder-orchestration";

const root = resolve(import.meta.dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const migration = read("supabase/migrations/20261125050000_admission_hardening.sql");
const bookingFns = read("src/lib/booking.functions.ts");
const assignmentAdmission = read(
  "supabase/migrations/20261215170000_booking_assignment_admission.sql",
);
const sweep = read("src/lib/confirm-release.server.ts");
const quotas = read("src/lib/tenant-quotas.server.ts");
const orchestrator = read("src/lib/reminder-orchestration.ts");
const types = read("src/integrations/supabase/types.ts");

describe("admission hardening migration (A1–A16)", () => {
  it("A1: direct INSERT is revoked and both insert policies are dropped", () => {
    expect(migration).toContain("REVOKE INSERT ON public.bookings FROM anon, authenticated");
    expect(migration).toContain(
      'DROP POLICY IF EXISTS "bookings public create" ON public.bookings',
    );
    expect(migration).toContain('DROP POLICY IF EXISTS "bookings anon create" ON public.bookings');
    // The policy helper dies with the policy it served.
    expect(migration).toContain("DROP FUNCTION IF EXISTS public.booking_parent_matches");
    // No grant re-opens the bypass in this migration.
    expect(migration).not.toContain("GRANT INSERT ON public.bookings");
  });

  it("A4: quota lock is keyed on the created month and the count excludes terminal outcomes", () => {
    expect(migration).toContain("to_char(now(), 'YYYY-MM')");
    expect(migration).not.toContain("to_char(_scheduled_at, 'YYYY-MM')");
    expect(migration).toContain("AND b.status NOT IN ('cancelled', 'no_show')");
  });

  it("A6: blocklist + DB-side rate cap run inside the RPC, once per call", () => {
    expect(migration).toContain("que_check_booking_abuse");
    expect(migration).toContain("is_email_blocklisted");
    expect(migration).toContain("check_rate_limit");
    // The helper itself is not callable by anon/authenticated callers.
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.que_check_booking_abuse(uuid, text) FROM PUBLIC",
    );
    // The wrapper runs the check, then delegates to the internal function.
    expect(migration).toContain(
      "PERFORM public.que_check_booking_abuse(_company_id, _customer_email);",
    );
    expect(migration).toContain("RETURN public.create_public_booking_serialized_internal(");
  });

  it("A7/A16: slot locks cover every target staff id and both occupied dates", () => {
    expect(migration).toContain("FOREACH staff_id_item IN ARRAY target_staff LOOP");
    expect(migration).toContain("occupied_start::date");
    expect(migration).toContain("occupied_end::date");
    expect(migration).toContain("'que:slot:' || _company_id::text || ':' || staff_id_item::text");
  });

  it("A8: evaluator overlap is per target member and covers assigned staff", () => {
    expect(migration).toContain(
      "staff_id_item = ANY(COALESCE(b.assigned_staff_ids, ARRAY[]::uuid[]))",
    );
    expect(migration).toContain("COALESCE(b.assigned_staff_ids, ARRAY[]::uuid[]) && target_staff");
    // The old single-member read is gone.
    expect(migration).not.toContain("b.staff_id = target_staff[1]");
  });

  it("A9: series admission is one RPC with atomic linkage and per-sibling outcomes", () => {
    expect(migration).toContain("create_public_booking_series");
    expect(migration).toContain("_repeat_count integer DEFAULT 0");
    expect(migration).toContain("_repeat_interval_days integer DEFAULT 7");
    expect(migration).toContain("EXCEPTION WHEN OTHERS THEN");
    expect(migration).toContain("'status', 'rejected'");
    expect(migration).toContain("'status', 'admitted'");
    // Siblings are linked at insert, never by a later UPDATE.
    expect(migration).toContain("recurrence_parent_id,");
    expect(migration).toContain("_recurrence_parent_id uuid DEFAULT NULL");
    // The internal function itself is not publicly executable.
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.create_public_booking_serialized_internal",
    );
    expect(migration).not.toContain(
      "GRANT EXECUTE ON FUNCTION public.create_public_booking_serialized_internal",
    );
  });

  it("A10: replay compares the full fingerprint, excludes no_show, and expires", () => {
    expect(migration).toContain("Idempotency key expired.");
    expect(migration).toContain("interval '24 hours'");
    // A no_show/cancelled original is not replayed: the retry walks the
    // ':retry' chain and books anew under a derived key (the unique
    // (company_id, idempotency_key) forbids re-inserting the same key).
    expect(migration).toContain("existing.status IN ('cancelled', 'no_show')");
    expect(migration).toContain("retry_key := retry_key || ':retry'");
    expect(migration).toContain("existing.party_size <> _party_size");
    expect(migration).toContain("existing.customer_name IS DISTINCT FROM _customer_name");
  });

  it("A11: a different-key duplicate collapses to the original booking", () => {
    expect(migration).toContain("lower(b.customer_email) = lower(_customer_email)");
    expect(migration).toContain("b.customer_name IS NOT DISTINCT FROM _customer_name");
  });

  it("A2: reschedule recomputes the confirm deadline from the new time", () => {
    expect(migration).toContain("confirm_deadline = new_deadline");
    expect(migration).toContain("new_start - make_interval(hours => deadline_hours)");
    expect(migration).toContain("now() + interval '60 minutes'");
  });

  it("A3: reschedule + confirm take an expected version and confirm locks the row", () => {
    expect(migration).toContain("_expected_version integer DEFAULT NULL");
    expect(migration).toContain("booking_reschedule_conflict");
    expect(migration).toContain("booking_confirm_conflict");
    expect(migration).toContain("WHERE id = b.id AND status = 'pending'");
    expect(migration).toContain("booking_by_management_token");
    expect(migration).toContain("'operation_version', b.operation_version");
  });

  it("A12: cap counts exclude no_show, like the evaluator", () => {
    expect(migration).toContain("count_service_bookings");
    expect(migration).toContain(
      "AND status NOT IN ('cancelled'::public.booking_status, 'no_show'::public.booking_status)",
    );
  });

  it("A13: waitlist carries party_size", () => {
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS party_size integer NOT NULL DEFAULT 1");
    expect(types).toContain("party_size: number;");
  });
});

describe("admission hardening TS wiring", () => {
  it("A5: the no-op quota check is gone; the RPC is documented as the enforcement", () => {
    expect(bookingFns).not.toContain('from "@/lib/tenant-quotas.server"');
    expect(bookingFns).not.toContain("await checkBookingQuota");
    expect(quotas).not.toContain("export async function checkBookingQuota");
    expect(quotas).not.toContain("export async function getTenantQuotaStatus");
    expect(quotas).toContain("single monthly booking");
    expect(quotas).toContain("UNLIMITED");
    expect(bookingFns).toContain(
      "single monthly enforcement is the plan check inside the admission",
    );
  });

  it("A9: booking creation uses the series RPC and the old sibling loop is gone", () => {
    expect(bookingFns).toContain("create_public_booking_series");
    expect(bookingFns).toContain("_repeat_count: repeatCount");
    expect(bookingFns).toContain("_repeat_interval_days: repeatInterval");
    expect(bookingFns).not.toContain("siblingPromises");
    expect(bookingFns).not.toContain("Promise.all(siblingPromises)");
    expect(bookingFns).not.toContain("recurrence_parent_id: created.id");
    expect(bookingFns).not.toContain("supabaseAdmin");
  });

  it("A10/A15: idempotency fingerprint + TTL and slug binding in the booking path", () => {
    expect(bookingFns).toContain("IDEMPOTENCY_KEY_TTL_HOURS");
    // CORRECTION (gate-3 fix, 2026-11-25): the fingerprint comparison
    // moved from inline `sameParty`/`sameCustomer` locals into the pure
    // `isSameBookingFingerprint` (which also normalizes "" vs NULL
    // phones); behaviour is pinned by gate3-fix.test.ts, which exercises
    // the function directly. The handler still calls it on every replay.
    expect(bookingFns).toContain("isSameBookingFingerprint(replay, {");
    expect(bookingFns).toContain("normalizeFingerprintPhone");
    expect(bookingFns).toContain("company.slug !== data.slug");
    expect(IDEMPOTENCY_KEY_TTL_HOURS).toBe(24);
    // The SQL TTL and the TS TTL agree.
    expect(migration).toContain("interval '24 hours'");
  });

  it("A12: round-robin resolves an offered professional before serialized slot recheck", () => {
    const start = assignmentAdmission.indexOf(
      "CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal",
    );
    const end = assignmentAdmission.indexOf(
      "CREATE OR REPLACE FUNCTION public.create_public_booking_serialized(",
      start + 1,
    );
    const admission = assignmentAdmission.slice(start, end < 0 ? undefined : end);
    const rr = admission.indexOf("SELECT public.booking_round_robin_staff");
    const offered = admission.indexOf("public.is_offered_slot_authoritative(", rr);
    const assigned = admission.indexOf("_assigned_staff_ids := ARRAY[_staff_id]", offered);
    const slotLock = admission.indexOf("pg_advisory_xact_lock", assigned);
    const finalCheck = admission.indexOf(
      "IF NOT public.is_booking_slot_available_authoritative(",
      slotLock,
    );

    expect(start).toBeGreaterThan(-1);
    expect(rr).toBeGreaterThan(-1);
    expect(offered).toBeGreaterThan(rr);
    expect(assigned).toBeGreaterThan(offered);
    expect(slotLock).toBeGreaterThan(assigned);
    expect(finalCheck).toBeGreaterThan(slotLock);
    expect(admission).toContain("automatic_staff boolean := _staff_id IS NULL");
  });

  it("A3: confirm + reschedule pass the server-side version and map the conflict codes (PT409 domain, 40001 legacy)", () => {
    expect(bookingFns).toContain("_expected_version: expectedVersion");
    expect(bookingFns).toContain(
      'if (error.code === "40001" || error.code === "PT409")\n        throw new Error("BOOKING_VERSION_CONFLICT")',
    );
    expect(bookingFns).toContain("booking_by_management_token");
  });

  it("A14: reschedule re-plans waves; the re-plan drops pending rows first", () => {
    expect(bookingFns).toContain("replanReminderWaves(rescheduleData.booking_id)");
    expect(typeof replanReminderWaves).toBe("function");
    expect(orchestrator).toContain("export async function replanReminderWaves");
    expect(orchestrator).toContain(".delete()");
    expect(orchestrator).toContain('.eq("status", "pending")');
    expect(orchestrator).toContain("return planReminderWaves(bookingId);");
  });

  it("A13: waitlist refill books the waiter's party size, not 1", () => {
    expect(sweep).toContain("partySize: entry.party_size ?? 1");
    expect(sweep).toContain("partySize: match.party_size ?? 1");
    expect(sweep).toContain("_party_size: args.partySize");
    expect(sweep).not.toContain("_party_size: 1,");
    expect(sweep).not.toContain("partySize: 1,");
  });
});
