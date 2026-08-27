import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isOperatorTransition, operatorNextStatuses } from "../../src/lib/booking-lifecycle";

const root = resolve(import.meta.dirname, "../..");
const serverSource = readFileSync(resolve(root, "src/lib/bookings.functions.ts"), "utf8");
const migrationSource = readFileSync(
  resolve(root, "supabase/migrations/20260827093000_booking_lifecycle_authority.sql"),
  "utf8",
);
const phase4MigrationSource = readFileSync(
  resolve(root, "supabase/migrations/20260827110000_authorized_operator_booking_cancellation.sql"),
  "utf8",
);
const localAuthoritySource = readFileSync(
  resolve(root, "tests/security/booking-lifecycle-authority.local.sql"),
  "utf8",
);
const localRunnerSource = readFileSync(
  resolve(root, "scripts/run-p2-booking-lifecycle-authority-local.sh"),
  "utf8",
);

describe("Phase 2 operator booking lifecycle", () => {
  it("allows only the narrow, explicit operator transition graph", () => {
    expect(operatorNextStatuses("pending")).toEqual(["confirmed"]);
    expect(operatorNextStatuses("confirmed")).toEqual(["completed", "no_show"]);
    expect(operatorNextStatuses("completed")).toEqual([]);
    expect(operatorNextStatuses("cancelled")).toEqual([]);
    expect(operatorNextStatuses("no_show")).toEqual([]);

    expect(isOperatorTransition("pending", "confirmed")).toBe(true);
    expect(isOperatorTransition("pending", "cancelled")).toBe(false);
    expect(isOperatorTransition("pending", "completed")).toBe(false);
    expect(isOperatorTransition("confirmed", "no_show")).toBe(true);
    expect(isOperatorTransition("confirmed", "cancelled")).toBe(false);
    expect(isOperatorTransition("cancelled", "confirmed")).toBe(false);
  });

  it("uses the versioned database command rather than direct application table updates", () => {
    expect(serverSource).toContain('rpc(\n      "transition_booking_for_operator"');
    expect(serverSource).toContain("expectedVersion");
    expect(serverSource).toContain("operationId");
    expect(serverSource).not.toContain('.from("bookings")\n      .update');
    expect(serverSource).not.toContain("generateFollowUpsForBooking");
  });

  it("locks, authorizes, version-checks, audits, and blocks direct operator table mutation", () => {
    expect(migrationSource).toContain("pg_advisory_xact_lock");
    expect(migrationSource).toContain(
      "public.has_permission(auth.uid(), required_permission, booking_row.company_id)",
    );
    expect(migrationSource).toContain("booking_transition_conflict");
    expect(migrationSource).toContain("INSERT INTO public.booking_lifecycle_events");
    expect(migrationSource).toContain(
      "REVOKE UPDATE, DELETE ON public.bookings FROM authenticated",
    );
    expect(migrationSource).toContain("customer-email self-view policy");
    expect(migrationSource).toContain("existing_event.actor_id <> auth.uid()");
    expect(migrationSource.indexOf("booking_transition_forbidden")).toBeLessThan(
      migrationSource.indexOf("existing_event.actor_id <> auth.uid()"),
    );
  });

  it("keeps outbound and automated side effects outside this command", () => {
    expect(migrationSource).toContain("no outbound provider, notification");
    expect(migrationSource).not.toContain("http");
    expect(migrationSource).not.toContain("pg_net");
  });

  it("routes cancellation through the dedicated Phase 4 command rather than the generic transition", () => {
    expect(phase4MigrationSource).toContain("booking_transition_cancellation_required");
    expect(phase4MigrationSource).toContain("cancel_booking_for_authorized_operator");
  });

  it("ships a guarded, rollback-only disposable authority suite", () => {
    expect(localRunnerSource).toContain('SECURITY_TEST_TARGET:-}" != "local"');
    expect(localRunnerSource).toContain("P2_LOCAL_DOCKER_HOST");
    expect(localRunnerSource).toContain("supabase_db_qubickle");
    expect(localAuthoritySource).toContain("BEGIN;");
    expect(localAuthoritySource).toContain("ROLLBACK;");
    expect(localAuthoritySource).toContain("direct booking update unexpectedly succeeded");
    expect(localAuthoritySource).toContain(
      "cross-tenant lifecycle transition unexpectedly succeeded",
    );
    expect(localAuthoritySource).toContain("foreign operation identifier unexpectedly succeeded");
    expect(localAuthoritySource).toContain("same operation was not safely idempotent");
  });
});
