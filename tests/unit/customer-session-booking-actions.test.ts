import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const migrationSource = readFileSync(
  resolve(root, "supabase/migrations/20261203210000_customer_session_booking_actions.sql"),
  "utf8",
);

const SESSION_FUNCTIONS = [
  "confirm_booking_for_session_customer",
  "cancel_booking_for_session_customer",
  "reschedule_booking_for_session_customer",
  "reschedule_offered_slots_for_session_customer",
] as const;

describe("Customer session booking actions (Phase Q1 migration)", () => {
  it("adds the Q1 session actor; the follow-up restores the parallel account actor", () => {
    expect(migrationSource).toContain(
      "CHECK (actor_kind IN ('operator', 'customer_token', 'customer_email', 'customer_account', 'system', 'customer_session'))",
    );
    expect(migrationSource).toContain("DROP CONSTRAINT booking_lifecycle_events_actor_kind_check");
  });

  it("defines exactly the four session functions, all SECURITY DEFINER with a pinned search_path", () => {
    for (const fn of SESSION_FUNCTIONS) {
      expect(migrationSource).toContain(`CREATE OR REPLACE FUNCTION public.${fn}(`);
    }
    const definerCount = (
      migrationSource.match(/SECURITY DEFINER\nSET search_path TO 'public'/g) ?? []
    ).length;
    expect(definerCount).toBe(SESSION_FUNCTIONS.length);
    const searchPathCount = (migrationSource.match(/SET search_path TO 'public'/g) ?? []).length;
    expect(searchPathCount).toBe(SESSION_FUNCTIONS.length);
  });

  it("derives ownership server-side from auth.uid() through customer_accounts in every function", () => {
    const joins = migrationSource.match(/JOIN public\.customer_accounts ca/g) ?? [];
    expect(joins.length).toBe(SESSION_FUNCTIONS.length);
    const uidChecks = migrationSource.match(/ca\.user_id = auth\.uid\(\)/g) ?? [];
    expect(uidChecks.length).toBe(SESSION_FUNCTIONS.length);
    // The no-oracle refusal is shared by the three mutations.
    const notFound = migrationSource.match(/RAISE EXCEPTION 'Booking not found\.'/g) ?? [];
    expect(notFound.length).toBe(3);
  });

  it("requires an expected version and raises PT409 conflicts on the mutations", () => {
    const required = migrationSource.match(/RAISE EXCEPTION 'expected_version_required'/g) ?? [];
    expect(required.length).toBe(3);
    for (const conflict of [
      "booking_confirm_conflict",
      "booking_cancel_conflict",
      "booking_reschedule_conflict",
    ]) {
      expect(migrationSource).toContain(`RAISE EXCEPTION '${conflict}' USING ERRCODE = 'PT409'`);
    }
  });

  it("serializes the mutations on the shared per-booking transition lock", () => {
    const locks =
      migrationSource.match(
        /pg_advisory_xact_lock\(hashtextextended\('que:booking-transition:'/g,
      ) ?? [];
    expect(locks.length).toBe(3);
    const rereads = migrationSource.match(/FOR UPDATE OF bk;/g) ?? [];
    expect(rereads.length).toBe(3);
  });

  it("writes customer_session events attributed to the acting user with the deterministic operation id", () => {
    const inserts = migrationSource.match(/auth\.uid\(\), 'customer_session'/g) ?? [];
    expect(inserts.length).toBe(3);
    expect(migrationSource).toContain(
      "public.booking_lifecycle_event_operation_id(updated_row.id, updated_row.operation_version)",
    );
    expect(migrationSource).toContain("ON CONFLICT (operation_id) DO NOTHING");
  });

  it("mirrors the token contracts' policy gates instead of inventing new ones", () => {
    // Confirm deadline.
    expect(migrationSource).toContain("Confirmation deadline has passed.");
    // Cancel: self-cancel flag + window/fee rule.
    expect(migrationSource).toContain("Self-cancellation is disabled for this service.");
    expect(migrationSource).toContain("Cancellations must be made at least %h in advance.");
    // Reschedule: self-reschedule flag, authoritative evaluator, strict
    // offered-slot admission, confirm-deadline recompute, F-H1 guard.
    expect(migrationSource).toContain("Self-reschedule is disabled for this service.");
    expect(migrationSource).toContain("public.is_booking_slot_available_authoritative(");
    expect(migrationSource).toContain("public.is_offered_slot_authoritative(");
    expect(migrationSource).toContain(
      "IF updated_row.operation_version > b.operation_version THEN",
    );
    // Offered-slots read: resolve-then-limit ordering, own bucket.
    expect(migrationSource).toContain("'reschedule.session.read'");
    expect(migrationSource).toContain("public.reschedule_offered_slots_authoritative(");
  });

  it("restricts cancel to pending/confirmed (the token RPC's looseness is not inherited)", () => {
    expect(migrationSource).toContain("IF b.status NOT IN ('pending', 'confirmed') THEN");
    expect(migrationSource).toContain("Booking cannot be cancelled.");
  });

  it("grants EXECUTE to authenticated + service_role only, never anon", () => {
    for (const fn of SESSION_FUNCTIONS) {
      expect(migrationSource).toContain(`REVOKE ALL ON FUNCTION public.${fn}`);
      expect(migrationSource).toContain(`GRANT EXECUTE ON FUNCTION public.${fn}`);
    }
    expect(migrationSource).not.toMatch(/GRANT EXECUTE ON FUNCTION public\.\w+ TO [^;]*anon/);
    expect(migrationSource).not.toContain("TO PUBLIC");
  });

  it("touches no existing function, policy, or table grant", () => {
    expect(migrationSource).not.toContain(
      "CREATE OR REPLACE FUNCTION public.confirm_booking_by_management_token",
    );
    expect(migrationSource).not.toContain(
      "CREATE OR REPLACE FUNCTION public.cancel_booking_by_management_token",
    );
    expect(migrationSource).not.toContain(
      "CREATE OR REPLACE FUNCTION public.reschedule_booking_by_management_token",
    );
    expect(migrationSource).not.toContain(
      "CREATE OR REPLACE FUNCTION public.transition_booking_for_operator",
    );
    expect(migrationSource).not.toMatch(/CREATE POLICY|ALTER POLICY|DROP POLICY/);
    expect(migrationSource).not.toMatch(/GRANT (SELECT|INSERT|UPDATE|DELETE)/);
  });
});
