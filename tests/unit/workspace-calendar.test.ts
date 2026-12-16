/**
 * Workspace calendar helpers — pure date math for the dashboard month grid.
 * Dashboard bookings group by the COMPANY day (groupBookingsByDayInTimezone);
 * the local-day helper (groupBookingsByDay) remains for callers that need
 * the viewer's own clock. The grid is Monday-first; unparseable timestamps
 * never render as invented events.
 */
import { describe, expect, it } from "vitest";
import {
  WEEKDAY_HEADERS,
  addDays,
  addMonths,
  buildMonthGrid,
  companyDayKey,
  dayKeyOf,
  dayKeyOfIso,
  dayKeyOfIsoInTimezone,
  groupBookingsByDayInTimezone,
  dayTitle,
  formatBookingTime,
  groupBookingsByDay,
  monthTitle,
  bookingEndTimeLabel,
  dayGridHours,
  orderLanesByRoster,
  shortDayTitle,
  staffLanes,
  timezoneAbbreviation,
  weekKeysOf,
  weekTitle,
} from "@/lib/workspace-calendar";

describe("workspace calendar helpers", () => {
  it("builds a Monday-first grid: November 2026 starts Sunday, so 6 lead days, 6 weeks", () => {
    // 2026-11-01 is a Sunday (verified with `date -d`); November has 30 days.
    const weeks = buildMonthGrid(2026, 10, new Date(2026, 10, 20, 12));
    expect(weeks).toHaveLength(6);
    for (const week of weeks) expect(week).toHaveLength(7);
    expect(weeks[0][0].key).toBe("2026-10-26");
    expect(weeks[0][0].inMonth).toBe(false);
    expect(weeks[0][6].key).toBe("2026-11-01");
    expect(weeks[0][6].inMonth).toBe(true);
    expect(weeks[5][6].key).toBe("2026-12-06");
    expect(weeks[5][6].inMonth).toBe(false);
    expect(weeks.flat().filter((c) => c.inMonth)).toHaveLength(30);
  });

  it("marks today and only today", () => {
    const today = new Date(2026, 10, 20, 12);
    const weeks = buildMonthGrid(2026, 10, today);
    const todays = weeks.flat().filter((c) => c.isToday);
    expect(todays).toHaveLength(1);
    expect(todays[0].key).toBe("2026-11-20");
  });

  it("February 2026 fits in 5 weeks", () => {
    // 2026-02-01 is a Sunday; February 2026 has 28 days: 6 + 28 = 34 cells.
    const weeks = buildMonthGrid(2026, 1, new Date(2026, 1, 10, 12));
    expect(weeks).toHaveLength(5);
    expect(weeks.flat().filter((c) => c.inMonth)).toHaveLength(28);
  });

  it("weekday headers are Monday-first", () => {
    expect([...WEEKDAY_HEADERS]).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("groups bookings by local day, sorted by time within the day", () => {
    const rows = [
      { id: "b", scheduled_at: "2026-11-21T11:00:00Z", status: "confirmed" },
      { id: "a", scheduled_at: "2026-11-20T14:00:00Z", status: "confirmed" },
      { id: "c", scheduled_at: "2026-11-20T10:00:00Z", status: "pending" },
      { id: "bad", scheduled_at: "not-a-date", status: "confirmed" },
    ];
    const byDay = groupBookingsByDay(rows);
    expect([...byDay.keys()].sort()).toEqual(["2026-11-20", "2026-11-21"]);
    expect(byDay.get("2026-11-20")?.map((r) => r.id)).toEqual(["c", "a"]);
    expect(byDay.get("2026-11-21")?.map((r) => r.id)).toEqual(["b"]);
  });

  it("day keys use local getters (a locally-built noon date keeps its own day)", () => {
    expect(dayKeyOf(new Date(2026, 10, 20, 12, 0, 0))).toBe("2026-11-20");
    expect(dayKeyOfIso("2026-11-20T12:00:00Z")).toBe(dayKeyOf(new Date("2026-11-20T12:00:00Z")));
  });

  it("addMonths crosses the year boundary", () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
  });

  it("weekKeysOf returns the Monday-first week containing the day", () => {
    // 2026-11-20 is a Friday; 2026-11-16 is the Monday of its week.
    expect(weekKeysOf("2026-11-20")).toEqual([
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
    ]);
    expect(weekKeysOf("2026-11-16")).toEqual(weekKeysOf("2026-11-20"));
    // 2026-11-01 is a Sunday: its week starts the previous Monday.
    expect(weekKeysOf("2026-11-01")[0]).toBe("2026-10-26");
    expect(weekKeysOf("2026-11-01")[6]).toBe("2026-11-01");
  });

  it("addDays crosses month boundaries", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
    expect(addDays("2026-11-20", 7)).toBe("2026-11-27");
  });

  it("weekTitle reads the week span, naming both months when it spans", () => {
    const title = weekTitle(weekKeysOf("2026-11-20"));
    expect(title).toContain("16");
    expect(title).toContain("22");
    expect(title).toContain("2026");
    const spanning = weekTitle(weekKeysOf("2026-11-30"));
    expect(spanning).toContain("Nov");
    expect(spanning).toContain("Dec");
    expect(spanning).toContain("2026");
  });

  it("staffLanes groups a day by staff, time-ordered, unassigned last", () => {
    const rows = [
      { id: "u1", scheduled_at: "2026-11-20T09:00:00Z", status: "confirmed", staff: null },
      {
        id: "b",
        scheduled_at: "2026-11-20T14:00:00Z",
        status: "confirmed",
        staff: { display_name: "Staff B" },
      },
      {
        id: "a2",
        scheduled_at: "2026-11-20T11:00:00Z",
        status: "pending",
        staff: { display_name: "Staff A" },
      },
      {
        id: "a1",
        scheduled_at: "2026-11-20T10:00:00Z",
        status: "confirmed",
        staff: { display_name: "Staff A" },
      },
    ];
    const lanes = staffLanes(rows);
    expect(lanes.map((l) => l.staffName)).toEqual(["Staff A", "Staff B", "Unassigned"]);
    expect(lanes[0].rows.map((r) => r.id)).toEqual(["a1", "a2"]);
    expect(lanes[2].rows.map((r) => r.id)).toEqual(["u1"]);
  });

  it("titles read as plain dates", () => {
    expect(monthTitle(2026, 10)).toBe("November 2026");
    expect(dayTitle("2026-11-20")).toContain("November 20, 2026");
    expect(formatBookingTime("2026-11-20T14:00:00Z", "UTC")).toBe("14:00");
  });

  it("chip times read 24-hour in the company timezone, never viewer-local 12-hour", () => {
    // Regression (2026-11-23 fix-up): the 20:37 UTC booking read "9:37 PM"
    // from a Berlin viewer — 12-hour viewer-local. The chip must read the
    // business clock, 24-hour.
    expect(formatBookingTime("2026-11-18T20:37:00Z", "UTC")).toBe("20:37");
    expect(formatBookingTime("2026-11-18T20:37:00Z", "Europe/Berlin")).toBe("21:37");
    expect(formatBookingTime("2026-11-18T20:37:00Z")).toBe("20:37");
    expect(formatBookingTime("2026-11-18T20:37:00Z", "Europe/Berlin")).not.toMatch(/AM|PM/i);
    expect(formatBookingTime("not-a-date", "UTC")).toBe("");
  });
});

describe("company-day grouping (follow-up-3)", () => {
  it("keys an instant by the company date, not the UTC or viewer date", () => {
    // 19:15 UTC Nov 20 is Nov 20 in UTC and Nov 21 in Dhaka.
    expect(companyDayKey("UTC", new Date("2026-11-20T19:15:00Z"))).toBe("2026-11-20");
    expect(companyDayKey("Asia/Dhaka", new Date("2026-11-20T19:15:00Z"))).toBe("2026-11-21");
    expect(companyDayKey(null, new Date("2026-11-20T19:15:00Z"))).toBe("2026-11-20");
    // 20:00 UTC Nov 20 is 02:00 Dhaka Nov 21 — the same instant lands on
    // different company days.
    expect(dayKeyOfIsoInTimezone("2026-11-20T20:00:00.000Z", "Asia/Dhaka")).toBe("2026-11-21");
    expect(dayKeyOfIsoInTimezone("2026-11-20T20:00:00.000Z", "UTC")).toBe("2026-11-20");
  });

  it("groups seed-shaped bookings by the company day", () => {
    const rows = [
      { id: "priya", scheduled_at: "2026-11-20T12:00:00.000Z", status: "confirmed" },
      { id: "late", scheduled_at: "2026-11-20T20:00:00.000Z", status: "confirmed" },
      { id: "liam", scheduled_at: "2026-11-21T09:30:00.000Z", status: "cancelled" },
      { id: "amara", scheduled_at: "2026-11-21T10:00:00.000Z", status: "confirmed" },
      { id: "broken", scheduled_at: "not-a-date", status: "confirmed" },
    ];
    const utc = groupBookingsByDayInTimezone(rows, "UTC");
    expect([...utc.get("2026-11-20")!].map((r) => r.id)).toEqual(["priya", "late"]);
    expect([...utc.get("2026-11-21")!].map((r) => r.id)).toEqual(["liam", "amara"]);
    // In Dhaka the 20:00Z booking is already Nov 21 (02:00), so it moves.
    const dhaka = groupBookingsByDayInTimezone(rows, "Asia/Dhaka");
    expect([...dhaka.get("2026-11-20")!].map((r) => r.id)).toEqual(["priya"]);
    expect([...dhaka.get("2026-11-21")!].map((r) => r.id)).toEqual(["late", "liam", "amara"]);
    expect([...utc.values()].flat().some((r) => r.id === "broken")).toBe(false);
  });

  it("marks the company day as today in the month grid", () => {
    // The component passes the company day as a noon-local Date; the grid
    // must mark that day, not the viewer's local day.
    const grid = buildMonthGrid(2026, 10, new Date("2026-11-21T12:00:00"));
    const todayCells = grid.flat().filter((cell) => cell.isToday);
    expect(todayCells).toHaveLength(1);
    expect(todayCells[0].key).toBe("2026-11-21");
  });
});

describe("workspace calendar range wiring", () => {
  it("groups every returned row by company day even past the old 100-row cap", () => {
    const rows = Array.from({ length: 500 }, (_, id) => ({
      id: String(id),
      status: "confirmed",
      scheduled_at: "2026-11-30T20:15:00Z",
    }));

    const days = groupBookingsByDayInTimezone(rows, "Asia/Dhaka");
    expect(days.get("2026-12-01")).toHaveLength(500);
    expect(days.has("2026-11-30")).toBe(false);
  });

  it("requests the visible dates and uses the range metadata for partial days", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("src/components/workspace-calendar.tsx", "utf8");
    expect(source).toContain("useServerFn(listBookingsInRange)");
    expect(source).not.toContain("listMyBookings");
    expect(source).toContain("week.map((cell) => cell.key)");
    expect(source).toMatch(
      /"my-bookings",\s*"calendar-range",\s*companyTimezone,\s*from,\s*to,\s*professionalId,\s*locationId/,
    );
    expect(source).toContain("professionalId: professionalId || undefined");
    expect(source).toContain("locationId: locationId || undefined");
    expect(source).toContain("data.truncatedDays");
    expect(source).toContain("Showing {data.returned} of {data.total} bookings");
    expect(source).toContain("dayRows.length === 0 && !isIncomplete(key)");
  });
});

it("puts a shared booking in each distinct assigned staff lane", () => {
  const shared = {
    id: "shared",
    scheduled_at: "2026-11-28T10:00:00Z",
    status: "confirmed",
    assigned_staff: [
      { id: "staff-a", display_name: "Sam" },
      { id: "staff-b", display_name: "Sam" },
    ],
  };
  const lanes = staffLanes([shared]);
  expect(lanes.map((lane) => lane.staffKey)).toEqual(["staff-a", "staff-b"]);
  expect(lanes.map((lane) => lane.rows)).toEqual([[shared], [shared]]);
});

describe("desktop day schedule grid helpers", () => {
  const row = (time: string, duration: number | null) => ({
    id: time,
    scheduled_at: `2026-11-20T${time}:00Z`,
    status: "confirmed",
    service: { name: "Session", duration_minutes: duration },
  });

  it("bounds hour rows by the day's real bookings, padded to six", () => {
    expect(dayGridHours([row("11:00", 45), row("16:00", 30)], "UTC")).toEqual([
      11, 12, 13, 14, 15, 16,
    ]);
    expect(dayGridHours([row("09:00", 45)], "UTC")).toEqual([9, 10, 11, 12, 13, 14]);
    expect(dayGridHours([], "UTC")).toEqual([]);
  });

  it("does not claim the next hour row for a booking ending on the hour", () => {
    expect(dayGridHours([row("10:15", 45), row("15:00", 30)], "UTC")).toEqual([
      10, 11, 12, 13, 14, 15,
    ]);
  });

  it("derives the end label from duration and never invents one", () => {
    expect(bookingEndTimeLabel(row("11:00", 45), "UTC")).toBe("11:45");
    expect(bookingEndTimeLabel(row("11:00", null), "UTC")).toBeNull();
  });

  it("labels the period and timezone from real values", () => {
    expect(shortDayTitle("2026-11-20")).toContain("Nov 20, 2026");
    expect(timezoneAbbreviation("UTC", "2026-11-20")).toBe("UTC");
    expect(timezoneAbbreviation(null, "2026-11-20")).toBe("UTC");
    expect(timezoneAbbreviation("Not/AZone", "2026-11-20")).toBe("UTC");
  });

  it("orders lanes by roster, unassigned last", () => {
    const lanes = staffLanes([
      {
        id: "1",
        scheduled_at: "2026-11-20T09:00:00Z",
        status: "confirmed",
        staff_id: "b",
        staff: { display_name: "Bee" },
      },
      {
        id: "2",
        scheduled_at: "2026-11-20T09:00:00Z",
        status: "confirmed",
        staff_id: "a",
        staff: { display_name: "Aye" },
      },
      { id: "3", scheduled_at: "2026-11-20T09:00:00Z", status: "confirmed" },
    ]);
    expect(orderLanesByRoster(lanes, ["a", "b"]).map((lane) => lane.staffKey)).toEqual([
      "a",
      "b",
      "unassigned",
    ]);
    expect(orderLanesByRoster(lanes, []).map((lane) => lane.staffKey)).toEqual(
      lanes.map((lane) => lane.staffKey),
    );
  });
});
