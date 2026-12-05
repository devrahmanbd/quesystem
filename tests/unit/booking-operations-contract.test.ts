import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("P1 booking operations facade contract", () => {
  it("requires authenticated owner authority instead of generic booking visibility", () => {
    const source = read("src/lib/booking-operations.functions.ts");

    expect(source).toContain("requireSupabaseAuth");
    expect(source).toContain("resolveBookingOperationsCompanyId");
    expect(source).toContain('.in("role", ["owner"])');
    expect(source).toContain("has no manager/admin value today");
    expect(source).toContain('klass: "permission"');
    expect(source).toContain("httpStatus: 403");
    expect(source).not.toContain('"bookings.view"');
  });

  it("uses bounded, tenant-scoped source reads; lifecycle names customer and service (owner-only), the rest stays aggregate", () => {
    const source = read("src/lib/booking-operations.functions.ts");
    const selectPayloads = Array.from(source.matchAll(/\.select\("([^"]+)"\)/g)).map(
      (match) => match[1],
    );

    // Phase C: the lifecycle signal names the customer and service so
    // identical-looking events stay distinguishable. The surface is
    // owner-only and the same owner already sees these names in the
    // bookings table on the same page. Reminder/follow-up reads stay
    // aggregate-only; no contact details are ever selected.
    //
    // Phase C follow-up: the lifecycle signal reads the event ledger
    // (booking_lifecycle_events) so each row carries its own event time.
    // It used to read bookings.updated_at — one batch touch stamps every
    // booking with the same instant, so all rows shared one timestamp.
    expect(source).toContain(
      'select("created_at, next_status, booking:bookings(customer_name, service:services(name))")',
    );
    expect(source).toContain('select("status, scheduled_at, booking_id")');
    expect(source).toContain('rpc(\n        "booking_operations_followup_summary" as never,');
    expect(source).not.toContain('.from("followup_tasks")');
    expect(source).toContain("BOOKING_OPERATIONS_LIFECYCLE_LIMIT = 12");
    expect(source).toContain("BOOKING_OPERATIONS_FOLLOW_UP_LIMIT = 100");
    expect(source).toContain("BOOKING_OPERATIONS_REMINDER_LIMIT = 250");
    expect(source).toContain('.eq("company_id", companyId)');
    for (const forbiddenField of [
      "customer_email",
      "recipient_email",
      "recipient_phone_e164",
      "provider",
      "idempotency_key",
      "ref_booking_id",
      "assignee_staff_id",
      "title",
      "description",
    ]) {
      expect(selectPayloads.join(",")).not.toContain(forbiddenField);
    }
  });

  it("the lifecycle signal reads the event ledger so each row carries its own event time", () => {
    const source = read("src/lib/booking-operations.functions.ts");

    // Regression: the timeline read bookings.updated_at — one batch touch
    // stamps every booking with the same instant, so all 11 rows shared
    // one timestamp. The event ledger's created_at is the transition's own
    // time; a booking with no recorded event has no row, and no timestamp
    // is ever fabricated.
    expect(source).toContain('from("booking_lifecycle_events")');
    expect(source).toContain("occurredAt");
    expect(source).not.toContain('select("status, updated_at, customer_name');
  });

  it("preserves per-section partial degradation and disallows operational writes", () => {
    const source = read("src/lib/booking-operations.functions.ts");

    expect(source).toContain('status = "unavailable"');
    expect(source).toContain("snapshot.partial = true");
    expect(source).toContain("unavailableReason");
    expect(source).not.toContain(".insert(");
    expect(source).not.toContain(".update(");
    expect(source).not.toContain(".delete(");
    expect(source).not.toContain("supabaseAdmin");
  });

  it("registers an isolated, bounded, aggregate-read rate-limit bucket", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");

    expect(buckets).toContain('"workspace.booking-operations"');
    expect(buckets).toContain('bucket: "workspace.booking-operations"');
    expect(buckets).toContain("limit: 10");
    expect(buckets).toContain("sensitive: false");
  });

  it("keeps the dashboard integration free of raw reminder or task service imports", () => {
    const route = read("src/routes/_authenticated/dashboard.bookings.tsx");

    expect(route).toContain("getBookingOperationsSnapshot");
    expect(route).not.toContain("reminder-orchestration");
    expect(route).not.toContain("followup-tasks");
  });
});
