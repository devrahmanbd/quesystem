import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { classifyBookingCancellationFailure } from "../../src/lib/booking-cancellation";

const root = resolve(import.meta.dirname, "../..");
const migrationSource = readFileSync(
  resolve(root, "supabase/migrations/20261125052000_booking_lifecycle_transitions.sql"),
  "utf8",
);
const serverSource = readFileSync(resolve(root, "src/lib/bookings.functions.ts"), "utf8");
const tokenServerSource = readFileSync(resolve(root, "src/lib/booking.functions.ts"), "utf8");
const staffPortalSource = readFileSync(resolve(root, "src/lib/staff-portal.functions.ts"), "utf8");
const sweepSource = readFileSync(resolve(root, "src/lib/confirm-release.server.ts"), "utf8");

const transitionLockCalls = (
  migrationSource.match(/pg_advisory_xact_lock\(hashtextextended\('que:booking-transition:'/g) ?? []
).length;

describe("Booking lifecycle transitions (findings 8, 12, 13, 14, 5)", () => {
  it("records token/system transitions with a nullable actor and a kind marker (Finding 12)", () => {
    expect(migrationSource).toContain("ALTER COLUMN actor_id DROP NOT NULL");
    expect(migrationSource).toContain("actor_kind text NOT NULL DEFAULT 'operator'");
    expect(migrationSource).toContain(
      "CHECK (actor_kind IN ('operator', 'customer_token', 'customer_email', 'system'))",
    );
    // The actor_id ON DELETE RESTRICT rule is not weakened: no DROP of the
    // foreign key and no new ON DELETE action appears in this migration.
    expect(migrationSource).not.toContain("ON DELETE SET NULL");
    expect(migrationSource).not.toContain("DROP CONSTRAINT");
    expect(migrationSource).toContain("record_booking_lifecycle_event");
    expect(migrationSource).toContain("booking_lifecycle_event_operation_id");
    expect(migrationSource).toContain("ON CONFLICT (operation_id) DO NOTHING");
    // One audit row per transition kind.
    for (const kind of ["'customer_token'", "'customer_email'", "'system'"]) {
      expect(migrationSource).toContain(kind);
    }
  });

  it("serializes every lifecycle transition on the same per-booking lock (Finding 13)", () => {
    // Nine transition entry points share one lock key: token confirm,
    // token cancel, email cancel, token reschedule, release, operator
    // reschedule, system no-show, operator transition, operator cancel.
    expect(transitionLockCalls).toBe(9);
    // The old per-path keys are gone from every lock call (they survive
    // only in prose comments describing what changed).
    expect(migrationSource).not.toContain(
      "pg_advisory_xact_lock(hashtextextended('que:booking-confirm:",
    );
    expect(migrationSource).not.toContain(
      "pg_advisory_xact_lock(hashtextextended('que:booking-release:",
    );
    expect(migrationSource).not.toContain(
      "pg_advisory_xact_lock(hashtextextended('que:booking-cancellation:",
    );
    // Token paths re-read the row under the lock; the old bare confirm
    // read is gone.
    expect(migrationSource).toContain("FOR UPDATE;");
    // The re-reads that join services use FOR UPDATE OF bk: a bare
    // FOR UPDATE cannot lock the nullable side of an outer join.
    expect((migrationSource.match(/FOR UPDATE OF bk;/g) ?? []).length).toBe(6);
    // No client-supplied version is added to any token RPC: the lock +
    // re-read is the fix, not an _expected_version parameter.
    expect(migrationSource).not.toContain("confirm_booking_by_management_token(_token uuid,");
    // NULL actors can no longer slip through the operator replay checks.
    expect(migrationSource).toContain("existing_event.actor_id IS DISTINCT FROM auth.uid()");
  });

  it("adds operator reschedule on the established RPC pattern (Finding 8)", () => {
    expect(migrationSource).toContain("reschedule_booking_for_operator");
    expect(migrationSource).toContain("booking_reschedule_conflict");
    expect(migrationSource).toContain("booking_reschedule_forbidden");
    expect(migrationSource).toContain("booking_reschedule_invalid");
    expect(migrationSource).toContain(
      "public.has_permission(auth.uid(), 'bookings.edit', booking_row.company_id)",
    );
    expect(migrationSource).toContain("is_booking_slot_available_authoritative(");
    // Demotion is preserved: a rescheduled confirmed booking goes back
    // to pending and gets a fresh deadline from the new time.
    expect(migrationSource).toContain("status = 'pending'::public.booking_status,");
    expect(migrationSource).toContain("confirm_deadline = new_deadline,");
    expect(migrationSource).toContain(
      "GRANT EXECUTE ON FUNCTION public.reschedule_booking_for_operator(uuid, integer, timestamptz, uuid) TO authenticated, service_role;",
    );
    // Only pending/confirmed bookings can be rescheduled.
    expect(migrationSource).toContain(
      "booking_row.status NOT IN ('pending'::public.booking_status, 'confirmed'::public.booking_status)",
    );
  });

  it("re-validates token reschedule and recomputes the deadline (Finding 14)", () => {
    expect(migrationSource).toContain("reschedule_booking_by_management_token");
    // Evaluator (hours/overrides, time-off, holidays, busy blocks, caps,
    // capacity) with the booking itself excluded.
    expect(migrationSource).toContain(
      "b.company_id, b.service_id, target_staff, new_start, b.party_size, b.id",
    );
    // Plan quota, excluding this booking (a move consumes no new unit).
    expect(migrationSource).toContain("Plan limit reached for bookings this month.");
    expect(migrationSource).toContain("AND bk.id <> b.id");
    // Deadline recompute: scheduled_at minus the company rule, floored
    // at now + 60 minutes.
    expect(migrationSource).toContain("GREATEST(");
    expect(migrationSource).toContain("interval '60 minutes'");
    expect(migrationSource).toContain("confirm_deadline = new_deadline, updated_at = now()");
  });

  it("adds automatic no-show to the sweep path only, never automatic completion (Finding 5)", () => {
    expect(migrationSource).toContain("mark_booking_no_show_system");
    expect(migrationSource).toContain("Only confirmed bookings can be marked no-show.");
    expect(migrationSource).toContain("Booking has not ended yet.");
    expect(migrationSource).toContain(
      "GRANT EXECUTE ON FUNCTION public.mark_booking_no_show_system(uuid) TO service_role;",
    );
    expect(sweepSource).toContain("NO_SHOW_GRACE_MINUTES = 60");
    expect(sweepSource).toContain("listNoShowCandidates");
    expect(sweepSource).toContain("markNoShow");
    expect(sweepSource).toContain("noShow: 0");
  });

  it("adds no decline status or decline transition (Finding 10, deferred)", () => {
    expect(migrationSource).not.toContain("ADD VALUE");
    expect(migrationSource).not.toContain("ALTER TYPE");
    expect(migrationSource).not.toContain("CREATE TYPE");
  });

  it("exposes operator reschedule as a versioned server function", () => {
    expect(serverSource).toContain("rescheduleBookingForOperator");
    expect(serverSource).toContain('rpc(\n      "reschedule_booking_for_operator"');
    expect(serverSource).toContain("_expected_version: data.expectedVersion");
    expect(serverSource).toContain("_operation_id: data.operationId");
    expect(serverSource).toContain(
      'if (error.code === "40001" || error.code === "PT409")\n        throw new Error("BOOKING_VERSION_CONFLICT")',
    );
  });

  it("returns the recomputed deadline from token reschedule", () => {
    expect(tokenServerSource).toContain("confirmDeadline");
    expect(tokenServerSource).toContain("scheduledAt");
  });

  it("keeps staff cancel grant-gated with a clean forbidden path and a recorded reason (Finding 6)", () => {
    // The portal routes 'cancelled' through the dedicated cancel RPC,
    // which requires a reason; the select has no prompt, so an explicit
    // default reason is supplied and recorded.
    expect(staffPortalSource).toContain('"cancel_booking_for_authorized_operator"');
    expect(staffPortalSource).toContain(
      "_reason: data.reason ?? STAFF_PORTAL_DEFAULT_CANCEL_REASON",
    );
    expect(staffPortalSource).toContain("STAFF_PORTAL_DEFAULT_CANCEL_REASON =");
    // A staff member without bookings.cancel gets the forbidden error,
    // not a silent success: the RPC's 42501 maps to the named error.
    expect(staffPortalSource).toContain(
      'if (kind === "forbidden") throw new Error("BOOKING_CANCELLATION_FORBIDDEN")',
    );
    expect(classifyBookingCancellationFailure("booking_cancellation_forbidden")).toBe("forbidden");
    expect(classifyBookingCancellationFailure("42501")).toBe("forbidden");
  });

  it("logs waitlist accept confirm failures without changing the safe fallback (Finding 16)", () => {
    expect(sweepSource).toContain(
      'console.error("[2.2] waitlist accept post-admission confirm failed"',
    );
    // The fallback is preserved: the booking still exists and the
    // confirm wave still applies.
    expect(sweepSource).toContain("leaves a pending booking whose confirm wave still applies");
  });
});
