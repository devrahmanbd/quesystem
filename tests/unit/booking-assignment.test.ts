import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isBookingAssignedToStaff,
  staffAssignmentOrFilter,
} from "@/lib/booking-assignment";
import { scheduleCustomerNameForRow } from "@/lib/today-schedule";

const PRIMARY = "11111111-1111-4111-8111-111111111111";
const SECONDARY = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

describe("complete assignment model (D7 / WS33 parity)", () => {
  it("builds a PostgREST or-filter over primary and assigned set", () => {
    expect(staffAssignmentOrFilter(PRIMARY)).toBe(
      `staff_id.eq.${PRIMARY},assigned_staff_ids.cs.{${PRIMARY}}`,
    );
  });

  it("recognises the primary assignee", () => {
    expect(
      isBookingAssignedToStaff(
        { staff_id: PRIMARY, assigned_staff_ids: [PRIMARY] },
        PRIMARY,
      ),
    ).toBe(true);
  });

  it("recognises a secondary assignee — the case the primary-only filter dropped", () => {
    expect(
      isBookingAssignedToStaff(
        { staff_id: PRIMARY, assigned_staff_ids: [PRIMARY, SECONDARY] },
        SECONDARY,
      ),
    ).toBe(true);
  });

  it("denies an unassigned staff member", () => {
    expect(
      isBookingAssignedToStaff(
        { staff_id: PRIMARY, assigned_staff_ids: [PRIMARY] },
        OTHER,
      ),
    ).toBe(false);
  });

  it("fails closed on missing rows, viewers and assignment data", () => {
    expect(isBookingAssignedToStaff(null, PRIMARY)).toBe(false);
    expect(isBookingAssignedToStaff(undefined, PRIMARY)).toBe(false);
    expect(
      isBookingAssignedToStaff({ staff_id: PRIMARY }, null),
    ).toBe(false);
    expect(
      isBookingAssignedToStaff(
        { staff_id: null, assigned_staff_ids: null },
        PRIMARY,
      ),
    ).toBe(false);
  });
});

describe("scheduleCustomerNameForRow — secondary assignee parity", () => {
  const base = {
    includeCustomerNames: false,
    rowStaffId: PRIMARY,
    rowAssignedStaffIds: [PRIMARY, SECONDARY],
    customerName: "Ada Lovelace",
  };

  it("unmasks for the primary assignee (unchanged behaviour)", () => {
    expect(
      scheduleCustomerNameForRow({ ...base, viewerStaffId: PRIMARY }),
    ).toBe("Ada Lovelace");
  });

  it("unmasks for a secondary assignee", () => {
    expect(
      scheduleCustomerNameForRow({ ...base, viewerStaffId: SECONDARY }),
    ).toBe("Ada Lovelace");
  });

  it("masks for an unrelated staff viewer", () => {
    expect(scheduleCustomerNameForRow({ ...base, viewerStaffId: OTHER })).toBeNull();
  });

  it("masks when the viewer could not be resolved (fail closed)", () => {
    expect(
      scheduleCustomerNameForRow({ ...base, viewerStaffId: null }),
    ).toBeNull();
  });

  it("owner blanket still returns every name", () => {
    expect(
      scheduleCustomerNameForRow({
        ...base,
        includeCustomerNames: true,
        viewerStaffId: OTHER,
      }),
    ).toBe("Ada Lovelace");
  });
});

describe("staff self-service surfaces use the complete assignment model", () => {
  const read = (path: string) => readFileSync(path, "utf8");

  it("staff portal list and status mutation are assignment-model based", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    expect(source).toContain("staffAssignmentOrFilter(staff.id)");
    expect(source).toContain("isBookingAssignedToStaff(owned, staff.id)");
    // The old primary-only ownership pre-check must not survive.
    expect(source).not.toContain('.eq("staff_id", staff.id)\n      .maybeSingle()');
  });

  it("staff flow view scopes every booking read by the assignment model", () => {
    const source = read("src/lib/flow-view.functions.ts");
    const uses = source.split("staffAssignmentOrFilter(staffId as string)").length - 1;
    expect(uses).toBeGreaterThanOrEqual(8);
    // The own-availability read stays own-row only (no assigned_staff_ids
    // column exists on staff_availability).
    expect(source).toContain(
      '.from("staff_availability")\n            .select("staff_id, weekday, start_time, end_time")\n            .eq("staff_id", staffId as string)',
    );
  });

  it("customers own-scope uses the assignment model", () => {
    const source = read("src/lib/customers.functions.ts");
    expect(source).toContain("staffAssignmentOrFilter(staffId)");
  });

  it("today schedule composer applies parity in fetch, mask and version gate", () => {
    const source = read("src/lib/today-schedule.server.ts");
    expect(source).toContain("assigned_staff_ids.cs.{${options.viewerStaffId}}");
    expect(source).toContain("rowAssignedStaffIds");
  });
});
