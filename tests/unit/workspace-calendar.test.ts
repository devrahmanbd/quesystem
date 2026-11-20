/**
 * Workspace calendar helpers — pure date math for the dashboard month grid.
 * Bookings group by the operator's LOCAL day; the grid is Monday-first;
 * unparseable timestamps never render as invented events.
 */
import { describe, expect, it } from "vitest";
import {
  WEEKDAY_HEADERS,
  addMonths,
  buildMonthGrid,
  dayKeyOf,
  dayKeyOfIso,
  dayTitle,
  formatBookingTime,
  groupBookingsByDay,
  monthTitle,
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
    expect(dayKeyOfIso("2026-11-20T12:00:00Z")).toBe(
      dayKeyOf(new Date("2026-11-20T12:00:00Z")),
    );
  });

  it("addMonths crosses the year boundary", () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
  });

  it("titles read as plain dates", () => {
    expect(monthTitle(2026, 10)).toBe("November 2026");
    expect(dayTitle("2026-11-20")).toContain("November 20, 2026");
    expect(formatBookingTime("2026-11-20T14:00:00Z")).toMatch(/\d{1,2}:\d{2}/);
  });
});
