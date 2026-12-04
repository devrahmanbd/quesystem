/**
 * QUE Phase 01 — Tenant Privacy & Data Access (2026-11-24, Muse scope).
 *
 * The real fix: `listWorkspaceCustomers` routes its bookings read through
 * the service-role D7 projection (supabaseAdmin + maskBookingRowsForViewer),
 * mirroring `listMyBookings`, instead of reading full-PII rows through the
 * user client with only a query-level staff_id filter.
 *
 * The flow-view / staff-schedule paths were verified already-governed in
 * the same round (service-role reads + per-row masking) and are pinned
 * here so a later reroute fails loudly. Pure-function tests where
 * possible; the handler itself is exercised live on staging (the
 * createServerFn handler needs the request context and is not unit
 * runnable), with source probes pinning the exact client, select, and
 * mask order. They never touch a live database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { maskBookingRowsForViewer } from "@/lib/bookings.functions";
import {
  aggregateWorkspaceCustomers,
  type CustomerSourceRow,
} from "@/lib/customers";
import { sanitizeQueueRow } from "@/lib/flow-view.functions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** The same field picks `toSourceRow` makes in customers.functions.ts. */
function toSourceRow(row: Record<string, unknown>): CustomerSourceRow | null {
  if (typeof row.id !== "string" || typeof row.scheduled_at !== "string") return null;
  const service = row.service as { name?: unknown } | null;
  const staff = row.staff as { display_name?: unknown } | null;
  return {
    id: row.id,
    customer_name: typeof row.customer_name === "string" ? row.customer_name : null,
    customer_email: typeof row.customer_email === "string" ? row.customer_email : null,
    customer_phone: typeof row.customer_phone === "string" ? row.customer_phone : null,
    customer_account_id:
      typeof row.customer_account_id === "string" ? row.customer_account_id : null,
    scheduled_at: row.scheduled_at,
    status: typeof row.status === "string" ? row.status : "unknown",
    serviceName: typeof service?.name === "string" ? service.name : null,
    staffName: typeof staff?.display_name === "string" ? staff.display_name : null,
  };
}

const NOW = new Date("2026-11-24T12:00:00.000Z");

const ownBooking = {
  id: "b-own",
  staff_id: "staff-a",
  customer_name: "Mara Haddad",
  customer_email: "mara@example.com",
  customer_phone: "+1 555 0100",
  customer_account_id: null,
  scheduled_at: "2026-11-23T14:00:00.000Z",
  status: "confirmed",
  service: { name: "Consultation" },
  staff: { display_name: "Staff A" },
};
const otherBooking = {
  id: "b-other",
  staff_id: "staff-b",
  customer_name: "Ruth Alvarez",
  customer_email: "ruth@example.com",
  customer_phone: "+1 555 0200",
  customer_account_id: null,
  scheduled_at: "2026-11-23T15:00:00.000Z",
  status: "confirmed",
  service: { name: "Consultation" },
  staff: { display_name: "Staff B" },
};

/** Mask, then shape, then aggregate — the exact pipeline the handler runs. */
function customersFor(
  rows: Record<string, unknown>[],
  scope: "company" | "own" | "none",
  viewerStaffId: string | null,
) {
  const masked = maskBookingRowsForViewer(
    rows as {
      staff_id?: string | null;
      customer_name?: string | null;
      customer_email?: string | null;
      customer_phone?: string | null;
      question_answers?: unknown;
    }[],
    scope,
    viewerStaffId,
  );
  const sourceRows = masked
    .map((row) => toSourceRow(row as Record<string, unknown>))
    .filter((row): row is CustomerSourceRow => row !== null);
  return {
    customers: aggregateWorkspaceCustomers(sourceRows, NOW),
    totalBookings: sourceRows.length,
  };
}

describe("Phase 01 — Customers bookings read through the service-role D7 projection", () => {
  const customersSource = () => read("src/lib/customers.functions.ts");

  it("reads bookings through supabaseAdmin and masks before aggregating", () => {
    const source = customersSource();
    expect(source).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(source).toContain("maskBookingRowsForViewer");
    expect(source).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
    // Mask order: the mask call sits before the toSourceRow mapping.
    const maskCall = source.indexOf("const maskedRows = maskBookingRowsForViewer(");
    const aggregateMap = source.indexOf(".map((row) => toSourceRow(");
    expect(maskCall).toBeGreaterThan(-1);
    expect(aggregateMap).toBeGreaterThan(-1);
    expect(maskCall).toBeLessThan(aggregateMap);
  });

  it("scopes own reads by the complete assignment model, matching the mask", () => {
    // muse-frontend (2026-12-02): the own-scope filter was widened from
    // the primary-only .eq("staff_id", staffId) to the assignment-model
    // or-filter (primary OR assigned_staff_ids membership), so the read
    // set and the WS33 mask predicate cover exactly the same bookings.
    const source = customersSource();
    expect(source).toContain("staffAssignmentOrFilter(staffId)");
    expect(source).toContain('if (scope === "own" && staffId)');
  });

  it("the select carries staff_id (the mask predicate) and no token/payment/answer fields", () => {
    const source = customersSource();
    const start = source.indexOf("const BOOKING_SELECT");
    const select = source.slice(start, source.indexOf(";", start));
    expect(select).toContain("staff_id");
    expect(select).toContain("customer_account_id");
    for (const forbidden of [
      "management_token",
      "stripe_session_id",
      "stripe_payment_intent",
      "question_answers",
      "idempotency_key",
    ]) {
      expect(select).not.toContain(forbidden);
    }
  });

  it("keeps the tenant pin and the governed unlinked envelope", () => {
    const source = customersSource();
    expect(source).toContain('.eq("company_id", companyId)');
    expect(source).toContain('scope: "unlinked"');
    expect(source).toContain("can_view_booking_queue");
  });

  it("staff caller (own scope) gets only their own customers — masked rows never surface", () => {
    const { customers, totalBookings } = customersFor(
      [ownBooking, otherBooking],
      "own",
      "staff-a",
    );
    expect(customers).toHaveLength(1);
    expect(customers[0].displayName).toBe("Mara Haddad");
    expect(customers[0].email).toBe("mara@example.com");
    // The masked other-staff row is identity-less, so the aggregator
    // skips it entirely: no phantom customer, no leaked name or email.
    expect(customers.map((c) => c.displayName)).not.toContain("Ruth Alvarez");
    expect(totalBookings).toBe(2);
  });

  it("owner caller (company scope) gets every customer, unmasked", () => {
    const { customers } = customersFor([ownBooking, otherBooking], "company", null);
    expect(customers).toHaveLength(2);
    expect(customers.map((c) => c.displayName).sort()).toEqual([
      "Mara Haddad",
      "Ruth Alvarez",
    ]);
  });

  it("unresolvable identity (none scope) yields no customers at all — fail closed", () => {
    const { customers } = customersFor([ownBooking, otherBooking], "none", null);
    expect(customers).toHaveLength(0);
  });

  it("own scope with no staff id masks every row, so nothing leaks", () => {
    const { customers } = customersFor([ownBooking], "own", null);
    expect(customers).toHaveLength(0);
  });
});

describe("Phase 01 — flow-view queue sanitizer (already-governed path, now unit-tested)", () => {
  it("keeps the own customer's name as the label, with service/version intact", () => {
    const row = sanitizeQueueRow({
      id: "q-1",
      customer_name: "Mara Haddad",
      customer_email: "mara@example.com",
      customer_phone: "+1 555 0100",
      question_answers: { notes: "prefers mornings" },
      scheduled_at: "2026-11-24T09:00:00.000Z",
      status: "pending",
      operation_version: 3,
      service: { name: "Consultation", duration_minutes: 60 },
    });
    expect(row).not.toBeNull();
    expect(row!.customerLabel).toBe("Mara Haddad");
    expect(row!.serviceName).toBe("Consultation");
    expect(row!.durationMinutes).toBe(60);
    expect(row!.operationVersion).toBe(3);
    expect(row!.status).toBe("pending");
  });

  it("carries no email, phone, or form answers on the wire — the keys do not exist", () => {
    const row = sanitizeQueueRow({
      id: "q-1",
      customer_name: "Mara Haddad",
      customer_email: "mara@example.com",
      customer_phone: "+1 555 0100",
      question_answers: { notes: "x" },
      scheduled_at: "2026-11-24T09:00:00.000Z",
      status: "confirmed",
      operation_version: 1,
      service: { name: "Cut", duration_minutes: 30 },
    });
    expect(row).not.toBeNull();
    expect(Object.keys(row!).sort()).toEqual([
      "customerLabel",
      "durationMinutes",
      "id",
      "operationVersion",
      "scheduledAt",
      "serviceName",
      "status",
    ]);
  });

  it("falls back to the neutral label when the name is missing — never a guess", () => {
    const row = sanitizeQueueRow({
      id: "q-2",
      customer_name: "",
      scheduled_at: "2026-11-24T10:00:00.000Z",
      status: "confirmed",
      operation_version: null,
      service: null,
    });
    expect(row!.customerLabel).toBe("Customer booking");
    const nameless = sanitizeQueueRow({
      id: "q-3",
      scheduled_at: "2026-11-24T10:00:00.000Z",
      status: "pending",
      operation_version: null,
      service: null,
    });
    expect(nameless!.customerLabel).toBe("Customer booking");
  });

  it("drops rows without an id or a time, keeps a cancelled row cancelled, and defaults an unknown status to confirmed", () => {
    expect(
      sanitizeQueueRow({ scheduled_at: "2026-11-24T10:00:00.000Z", status: "pending" }),
    ).toBeNull();
    expect(
      sanitizeQueueRow({ id: "q-4", status: "pending" }),
    ).toBeNull();
    // The FlowQueueRow contract is explicit: a released block must never
    // be re-labelled confirmed to fit the queue type. The staff attention
    // probe reuses this sanitizer for the viewer's own cancelled rows,
    // so the status union is preserved here, not coerced.
    const row = sanitizeQueueRow({
      id: "q-5",
      customer_name: "Mara Haddad",
      scheduled_at: "2026-11-24T10:00:00.000Z",
      status: "cancelled",
      operation_version: 1,
      service: null,
    });
    expect(row!.status).toBe("cancelled");
    const unknown = sanitizeQueueRow({
      id: "q-6",
      customer_name: "Mara Haddad",
      scheduled_at: "2026-11-24T10:00:00.000Z",
      status: "mystery",
      operation_version: 1,
      service: null,
    });
    expect(unknown!.status).toBe("confirmed");
  });
});

describe("Phase 01 — staff schedule composer masking (already-governed, pinned)", () => {
  it("getStaffTodaySchedule composes through supabaseAdmin with names off and viewerStaffId set", () => {
    const source = read("src/lib/flow-view.functions.ts");
    const start = source.indexOf("export const getStaffTodaySchedule");
    const slice = source.slice(start);
    expect(slice).toContain("composeTodaySchedule(supabaseAdmin, {");
    expect(slice).toContain("includeCustomerNames: false");
    expect(slice).toContain("viewerStaffId: staffId as string");
    expect(slice).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
  });

  it("the owner Today is owner-gated: staff resolve to no company and get the empty feed", () => {
    const source = read("src/lib/today-schedule.functions.ts");
    const start = source.indexOf("export const getTodaySchedule");
    const slice = source.slice(start, source.indexOf("export const getBookingHistory"));
    expect(slice).toContain('.eq("owner_id", userId)');
    expect(slice).toContain("includeCustomerNames: true");
    expect(slice).toContain("if (!companyId) {");
    expect(slice).toContain("return emptyScheduleFeed(");
  });

  it("getBookingHistory carries no customer contact fields and gates reminders to owner/assigned staff", () => {
    const source = read("src/lib/today-schedule.functions.ts");
    const start = source.indexOf("export const getBookingHistory");
    const slice = source.slice(start);
    expect(slice).toContain("mayReadReminders");
    expect(slice).toContain("staffRow?.id === booking.staff_id");
    expect(slice).not.toContain("customer_email");
    expect(slice).not.toContain("customer_phone");
  });

  it("the composer masks names per row (scheduleCustomerNameForRow) — covered in today-schedule.test.ts", () => {
    // The predicate itself is unit-tested there (owner sees all, staff
    // sees own only, unresolvable masks everything). Pin the wiring
    // here: every customerName the composer emits passes through it.
    const source = read("src/lib/today-schedule.server.ts");
    expect(source).toContain("scheduleCustomerNameForRow({");
    expect(source).toContain("canSeeCustomer(record) ? asNumber(record.operation_version) : null");
    expect(source).toContain("canSeeCustomer(record) ? asString(record.cancel_reason) : null");
  });
});
