import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AUTHORIZED_OPERATOR_CANCELLABLE_STATUSES,
  BOOKING_CANCELLATION_REASON_MAX_LENGTH,
  authorizedOperatorBookingCancellationInput,
  canAuthorizedOperatorCancelBooking,
} from "@/lib/booking-cancellation";
import { isOperatorTransition, operatorNextStatuses } from "@/lib/booking-lifecycle";

const root = resolve(__dirname, "../..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20260827110000_authorized_operator_booking_cancellation.sql"),
  "utf8",
);
const serverFn = readFileSync(resolve(root, "src/lib/booking-cancellations.functions.ts"), "utf8");
const workbench = readFileSync(
  resolve(root, "src/routes/_authenticated/dashboard.bookings.tsx"),
  "utf8",
);
const customerCancellationSource = readFileSync(
  resolve(root, "src/lib/booking.functions.ts"),
  "utf8",
);
const authorityFixture = readFileSync(
  resolve(root, "tests/security/booking-cancellation-authority.local.sql"),
  "utf8",
);
const authorityRunner = readFileSync(
  resolve(root, "scripts/run-p4-booking-cancellation-authority-local.sh"),
  "utf8",
);
const packageJson = readFileSync(resolve(root, "package.json"), "utf8");

describe("Phase 4 authorized-operator booking cancellation contract", () => {
  it("limits dedicated cancellation to live booking states", () => {
    expect(AUTHORIZED_OPERATOR_CANCELLABLE_STATUSES).toEqual(["pending", "confirmed"]);
    expect(canAuthorizedOperatorCancelBooking("pending")).toBe(true);
    expect(canAuthorizedOperatorCancelBooking("confirmed")).toBe(true);
    expect(canAuthorizedOperatorCancelBooking("completed")).toBe(false);
    expect(canAuthorizedOperatorCancelBooking("cancelled")).toBe(false);
    expect(canAuthorizedOperatorCancelBooking("no_show")).toBe(false);
  });

  it("requires an expected version, unique operation ID, and bounded reason", () => {
    const valid = {
      id: "d39a51e1-5498-48cb-8b19-e12a9e6de4a3",
      expectedVersion: 2,
      operationId: "78b74e2f-198b-4c5e-b667-a8f5bc4c2eb1",
      reason: "Customer asked to cancel.",
    };
    expect(authorizedOperatorBookingCancellationInput.parse(valid).reason).toBe(valid.reason);
    expect(() =>
      authorizedOperatorBookingCancellationInput.parse({ ...valid, expectedVersion: 0 }),
    ).toThrow();
    expect(() =>
      authorizedOperatorBookingCancellationInput.parse({ ...valid, reason: " " }),
    ).toThrow();
    expect(() =>
      authorizedOperatorBookingCancellationInput.parse({
        ...valid,
        reason: "x".repeat(BOOKING_CANCELLATION_REASON_MAX_LENGTH + 1),
      }),
    ).toThrow();
  });

  it("removes cancellation from generic operator transitions and routes it to a dedicated command", () => {
    expect(operatorNextStatuses("pending")).toEqual(["confirmed"]);
    expect(operatorNextStatuses("confirmed")).toEqual(["completed", "no_show"]);
    expect(isOperatorTransition("pending", "cancelled")).toBe(false);
    expect(isOperatorTransition("confirmed", "cancelled")).toBe(false);
    expect(migration).toContain("booking_transition_cancellation_required");
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.cancel_booking_for_authorized_operator",
    );
  });

  it("uses the repository's real permission columns and least-privilege authorized-operator grants", () => {
    expect(migration).toContain("public.permissions (key, category, description)");
    expect(migration).toContain("VALUES ('bookings.cancel', 'bookings'");
    expect(migration).toContain("public.role_permissions (role, permission_key)");
    expect(migration).toContain("VALUES ('owner'::public.app_role, 'bookings.cancel')");
    expect(migration).toContain("DELETE FROM public.role_permissions");
    expect(migration).toContain("role = 'staff'::public.app_role");
    expect(migration).not.toContain("permission_id");
    expect(migration).not.toContain("p.id");
    expect(migration).toContain(
      "public.has_permission(auth.uid(), 'bookings.cancel', booking_row.company_id)",
    );
    expect(serverFn).toContain('"cancel_booking_for_authorized_operator"');
    expect(serverFn).toContain("resolveCallerCompanyId");
    expect(serverFn).toContain("BOOKING_CANCELLATION_FORBIDDEN");
  });

  it("commits audit and durable provider-free work atomically, replays fail-closed, and locks delivery control", () => {
    expect(migration).toContain("public.booking_lifecycle_events");
    expect(migration).toContain("public.booking_cancellation_work");
    expect(migration).toContain("lifecycle_event_id uuid NOT NULL UNIQUE");
    expect(migration).toContain("operation_id uuid NOT NULL UNIQUE");
    expect(migration).toContain("booking_cancellation_work_integrity");
    expect(migration).toContain("booking_cancellation_work_inconsistent");
    expect(migration).toContain("delivery_enabled boolean NOT NULL DEFAULT false");
    expect(migration).toContain("CASE WHEN delivery_is_enabled THEN 'pending' ELSE 'skipped' END");
    expect(migration).toContain("'delivery_disabled'");
    expect(migration).toContain(
      "ALTER TABLE public.booking_cancellation_delivery_controls ENABLE ROW LEVEL SECURITY",
    );
    expect(migration).toContain(
      "REVOKE ALL ON public.booking_cancellation_delivery_controls FROM PUBLIC, anon, authenticated",
    );
    expect(migration).toContain(
      "GRANT ALL ON public.booking_cancellation_delivery_controls TO service_role",
    );
    expect(migration).toContain("public.has_permission(auth.uid(), 'bookings.view', company_id)");
    expect(migration).not.toContain("net.http_post");
    expect(migration).not.toContain("pg_net");
  });

  it("uses the dedicated confirmation flow with a stable retry identity and truthful work-status disclosure", () => {
    expect(workbench).toContain("cancelBookingForAuthorizedOperator");
    expect(workbench).toContain("canAuthorizedOperatorCancelBooking");
    expect(workbench).toContain("Cancel this appointment?");
    expect(workbench).toContain(
      "It does not notify the customer, change a calendar, or trigger a provider action.",
    );
    expect(workbench).toContain("cancellationOperationIdRef");
    expect(workbench).toContain('cancellation_work_status === "skipped"');
    expect(workbench).toContain("No external provider action was sent by this command.");
    expect(workbench).toContain("classifyBookingCancellationFailure");
    expect(workbench).toContain("requestCancellation");
  });

  it("preserves customer-token cancellation as a distinct legacy path", () => {
    expect(customerCancellationSource).toContain("cancel_booking_by_customer");
    expect(customerCancellationSource).toContain("cancel_booking_by_management_token");
    expect(customerCancellationSource).not.toContain("cancel_booking_for_authorized_operator");
  });

  it("ships an executable guarded local authority harness rather than treating source as security proof", () => {
    expect(authorityFixture).toContain("p4-disposable");
    expect(authorityFixture).toContain("BEGIN;");
    expect(authorityFixture).toContain("ROLLBACK;");
    expect(authorityFixture).toContain("cancel_booking_for_authorized_operator");
    expect(authorityFixture).toContain("same cancellation operation was not safely idempotent");
    expect(authorityFixture).toContain("stale cancellation version unexpectedly succeeded");
    expect(authorityFixture).toContain("direct booking update unexpectedly succeeded");
    expect(authorityFixture).toContain(
      "staff without bookings.cancel unexpectedly cancelled a booking",
    );
    expect(authorityFixture).toContain("cross-tenant cancellation unexpectedly succeeded");
    expect(authorityFixture).toContain(
      "foreign cancellation operation identifier unexpectedly succeeded",
    );
    expect(authorityFixture).toContain("P4_LOCAL_BOOKING_CANCELLATION_AUTHORITY_OK");
    expect(authorityRunner).toContain("SECURITY_TEST_TARGET=p4-local-disposable");
    expect(authorityRunner).toContain("P4_LOCAL_DATABASE_URL");
    expect(authorityRunner).toContain("localhost, 127.0.0.1, or ::1 PostgreSQL host");
    expect(authorityRunner).toContain(
      "cancel_booking_for_authorized_operator(uuid,integer,uuid,text)",
    );
    expect(authorityRunner).toContain("booking_cancellation_work");
    expect(packageJson).toContain('"test:security:booking-cancellation-local"');
  });
});
