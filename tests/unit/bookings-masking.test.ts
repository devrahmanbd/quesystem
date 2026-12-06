/**
 * D7 — own-customers-only masking for the booking queue
 * (maskBookingRowsForViewer, src/lib/bookings.functions.ts).
 *
 * The rule is pure, so it is tested directly; the server handler that
 * resolves the viewer's scope is exercised live on staging (staff
 * Bookings list + drawer with DB proof).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assignedStaffIdsForBooking,
  attachAssignedStaff,
  maskBookingRowsForViewer,
} from "@/lib/bookings.functions";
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

describe("WS33 — complete assigned-staff set (assignedStaffIdsForBooking)", () => {
  it("returns primary first, then every assignee, deduplicated", () => {
    expect(
      assignedStaffIdsForBooking({
        staff_id: "staff-a",
        assigned_staff_ids: ["staff-b", "staff-a", "staff-c", "staff-b"],
      }),
    ).toEqual(["staff-a", "staff-b", "staff-c"]);
  });

  it("adds the primary when it is not in assigned_staff_ids", () => {
    expect(
      assignedStaffIdsForBooking({ staff_id: "staff-a", assigned_staff_ids: ["staff-b"] }),
    ).toEqual(["staff-a", "staff-b"]);
  });

  it("handles null primary and missing/empty assignee lists", () => {
    expect(assignedStaffIdsForBooking({ staff_id: null, assigned_staff_ids: ["staff-b"] })).toEqual(
      ["staff-b"],
    );
    expect(assignedStaffIdsForBooking({ staff_id: "staff-a", assigned_staff_ids: null })).toEqual([
      "staff-a",
    ]);
    expect(assignedStaffIdsForBooking({ staff_id: null, assigned_staff_ids: [] })).toEqual([]);
    expect(assignedStaffIdsForBooking({})).toEqual([]);
  });
});

describe("WS33 — assigned-staff projection (attachAssignedStaff)", () => {
  const row = {
    id: "b-multi",
    staff_id: "staff-a",
    assigned_staff_ids: ["staff-b", "staff-c"],
    party_size: 4,
    staff: { display_name: "Ana Primary" },
    customer_name: "Mara Haddad",
  };

  it("projects the complete set with resolved display names and party_size intact", () => {
    const names = new Map<string, string | null>([
      ["staff-a", "Ana Primary"],
      ["staff-b", "Ben Secondary"],
      ["staff-c", null],
    ]);
    const [projected] = attachAssignedStaff([row], names);
    expect(projected.assigned_staff).toEqual([
      { id: "staff-a", display_name: "Ana Primary" },
      { id: "staff-b", display_name: "Ben Secondary" },
      { id: "staff-c", display_name: null },
    ]);
    expect(projected.party_size).toBe(4);
  });

  it("falls back to the embedded primary name on a lookup miss; unknown assignees get null", () => {
    const [projected] = attachAssignedStaff([row], new Map());
    expect(projected.assigned_staff).toEqual([
      { id: "staff-a", display_name: "Ana Primary" },
      { id: "staff-b", display_name: null },
      { id: "staff-c", display_name: null },
    ]);
  });
});

describe("WS33 — D7 mask parity for the full assignee set", () => {
  const multiRow = {
    id: "b-multi",
    staff_id: "staff-a",
    assigned_staff_ids: ["staff-b"],
    party_size: 3,
    customer_name: "Mara Haddad",
    customer_email: "mara@example.com",
    customer_phone: "+1 555 0100",
    question_answers: { notes: "prefers mornings" },
  };

  it("a secondary assignee (in assigned_staff_ids, not primary) sees the customer unmasked", () => {
    const [masked] = maskBookingRowsForViewer([multiRow], "own", "staff-b");
    expect(masked).toEqual(multiRow);
  });

  it("a staff viewer assigned to nothing on the row still gets it masked", () => {
    const [masked] = maskBookingRowsForViewer([multiRow], "own", "staff-z");
    expect(masked.customer_name).toBeNull();
    expect(masked.customer_email).toBeNull();
    expect(masked.customer_phone).toBeNull();
    expect(masked.question_answers).toBeNull();
    // Operational fields are not customer PII and survive the mask.
    expect(masked.party_size).toBe(3);
    expect(masked.assigned_staff_ids).toEqual(["staff-b"]);
    expect(masked.staff_id).toBe("staff-a");
  });

  it("company scope stays unmasked with the extended fields present", () => {
    expect(maskBookingRowsForViewer([multiRow], "company", null)).toEqual([multiRow]);
  });
});

describe("WS33 — listMyBookings / range projection wiring (source pins)", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../src/lib/bookings.functions.ts"),
    "utf8",
  );

  it("both booking reads select party_size + assigned_staff_ids in the shared projection", () => {
    expect(source.split("assigned_staff_ids, party_size").length - 1).toBe(2);
  });

  it("the assigned-staff name lookup is company-scoped (tenant isolation unchanged)", () => {
    expect(source).toContain(
      '.from("staff_members")\n    .select("id, display_name")\n    .eq("company_id", companyId)\n    .in("id", [...ids])',
    );
    // The booking rows themselves stay filtered to the caller's company.
    expect(source.split('.eq("company_id", companyId)').length - 1).toBeGreaterThanOrEqual(3);
  });

  it("no customer contact column is added beyond the pre-WS33 projection", () => {
    const selects = source.match(/\.select\(\s*"id, staff_id[^"]*"\s*,?\s*\)/g) ?? [];
    expect(selects.length).toBe(2);
    for (const sel of selects) {
      expect(sel).not.toContain("management_token");
      expect(sel).not.toContain("*");
    }
  });
});
