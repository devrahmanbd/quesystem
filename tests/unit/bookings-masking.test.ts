/**
 * D7 — own-customers-only masking for the booking queue
 * (maskBookingRowsForViewer, src/lib/bookings.functions.ts).
 *
 * The rule is pure, so it is tested directly; the server handler that
 * resolves the viewer's scope is exercised live on staging (staff
 * Bookings list + drawer with DB proof).
 */
import { describe, expect, it } from "vitest";
import { maskBookingRowsForViewer } from "@/lib/bookings.functions";
import { STAFF_ASSIGNED_BOOKING_SELECT } from "@/lib/staff-portal.functions";

const ownRow = {
  id: "b-own",
  staff_id: "staff-a",
  customer_name: "Mara Haddad",
  customer_email: "mara@example.com",
  customer_phone: "+1 555 0100",
  question_answers: { notes: "prefers mornings" },
};
const otherRow = {
  id: "b-other",
  staff_id: "staff-b",
  customer_name: "Ruth Alvarez",
  customer_email: "ruth@example.com",
  customer_phone: "+1 555 0200",
  question_answers: { notes: "allergic to latex" },
};

describe("maskBookingRowsForViewer — D7 own-customers-only", () => {
  it("company scope returns rows unmasked", () => {
    expect(maskBookingRowsForViewer([ownRow, otherRow], "company", null)).toEqual([
      ownRow,
      otherRow,
    ]);
  });

  it("own scope keeps the viewer's rows and masks everyone else's", () => {
    const masked = maskBookingRowsForViewer([ownRow, otherRow], "own", "staff-a");
    expect(masked[0]).toEqual(ownRow);
    expect(masked[1]).toEqual({
      ...otherRow,
      customer_name: null,
      customer_email: null,
      customer_phone: null,
      question_answers: null,
    });
    // Non-identifying fields survive the mask.
    expect(masked[1].id).toBe("b-other");
    expect(masked[1].staff_id).toBe("staff-b");
  });

  it("none scope masks every row — fail closed for an unresolvable identity", () => {
    const masked = maskBookingRowsForViewer([ownRow, otherRow], "none", null);
    for (const row of masked) {
      expect(row.customer_name).toBeNull();
      expect(row.customer_email).toBeNull();
      expect(row.customer_phone).toBeNull();
      expect(row.question_answers).toBeNull();
    }
  });

  it("own scope with no staff id masks every row", () => {
    const masked = maskBookingRowsForViewer([ownRow], "own", null);
    expect(masked[0].customer_name).toBeNull();
  });
});

describe("staff-portal list projection — D7 what staff can see", () => {
  it("the explicit select never carries the management token", () => {
    // The token is a bearer credential for the booking; the staff list
    // must not return it even though the rows are the viewer's own.
    expect(STAFF_ASSIGNED_BOOKING_SELECT).not.toContain("management_token");
    expect(STAFF_ASSIGNED_BOOKING_SELECT).not.toContain("*");
  });

  it("the projection carries the version the RPC status update needs", () => {
    expect(STAFF_ASSIGNED_BOOKING_SELECT).toContain("operation_version");
  });
});
