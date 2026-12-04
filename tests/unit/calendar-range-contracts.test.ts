/**
 * Calendar Day/Week/Month data contracts (2026-11-25, audit §6).
 *
 * Pure-helper behaviour tests + static source pins for the fixes in this
 * round. These run without a database: the server functions wire the same
 * helpers to the live queries, and the live staging probes (see
 * calendar-evidence.md) prove the handlers end to end.
 *
 *   P1 — listBookingsInRange: a range-scoped read (company-local dates,
 *        chronological, 500-row per-range guard with an explicit per-day
 *        truncation indicator), same D7 masking as listMyBookings.
 *   P3 — deck run sheet / cancelled rows carry explicit truncation
 *        indicators (runSheetTruncated/runSheetTotal,
 *        cancelledTruncated/cancelledTotal).
 *   P5 — queueRowCount is the exact pre-cap count (separate count query
 *        over the same queue filter), not the post-cap queue length.
 *   P6 — ONE governed definition per concept, everywhere: pending is
 *        day-scoped (as the deck); next is the earliest ACTIVE (pending
 *        or confirmed) booking at or after now, with its status labelled.
 *        This is a deliberate definition change (2026-11-25): the Flow
 *        View's old 4-hour updated_at recency window for pending is gone,
 *        and the deck/flow "next" no longer exclude pending.
 *   P7 — availabilityKindForToday computes weekday/minutes in the company
 *        timezone, not server-local time.
 *   P8 — the Today composer flags a capped secondary read that returns
 *        exactly its limit (secondaryTruncated), the capacityPartial
 *        pattern.
 *   P9 — deck conflict probe raised 50 → 200; waitlist counted exactly
 *        beyond the 20-row window (waitingTotal + waitlistTruncated).
 *
 * Seed case used throughout (Acme, Nov 28): Mara Haddad 14:00 pending,
 * Felix Andrade 15:00 pending, Ruth Alvarez 09:00 cancelled. At small
 * scale the deck run sheet, the schedule, and the calendar day view must
 * agree on the rows, and "next" must be Mara (pending) everywhere.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertBookingRange,
  BOOKING_RANGE_MAX_DAYS,
  BOOKING_RANGE_MAX_ROWS,
  bookingRangeBounds,
  deriveRangeTruncation,
  maskBookingRowsForViewer,
} from "@/lib/bookings.functions";
import {
  DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS,
  selectNextUpcoming,
} from "@/lib/decision-deck";
import {
  availabilityKindForToday,
  companyWeekdayAndMinutes,
  selectNextQueueRow,
} from "@/lib/flow-view";

function read(file: string): string {
  return readFileSync(resolve(file), "utf8");
}

/** Nov 28 seed rows, chronological, in the shapes the selectors take. */
const SEED_NOW_MS = Date.parse("2026-11-28T09:00:00.000Z");
const MARA_AT = "2026-11-28T14:00:00.000Z";
const FELIX_AT = "2026-11-28T15:00:00.000Z";
const RUTH_AT = "2026-11-28T09:00:00.000Z";

describe("P1 — bookingRangeBounds (company-local range, DST-aware)", () => {
  it("bounds one UTC company day as [midnight, next midnight)", () => {
    expect(bookingRangeBounds("UTC", "2026-11-28", "2026-11-28")).toEqual({
      startIso: "2026-11-28T00:00:00.000Z",
      endIso: "2026-11-29T00:00:00.000Z",
      timezone: "UTC",
    });
  });

  it("bounds a multi-day range from the start of `from` to the end of `to`", () => {
    const bounds = bookingRangeBounds("UTC", "2026-11-01", "2026-11-30");
    expect(bounds.startIso).toBe("2026-11-01T00:00:00.000Z");
    expect(bounds.endIso).toBe("2026-12-01T00:00:00.000Z");
  });

  it("a midnight company-local case: 01:00 UTC is Nov 27 in Toronto, not Nov 28", () => {
    // America/Toronto is UTC−5 in November (EST): Nov 27 local runs
    // 05:00Z Nov 27 → 05:00Z Nov 28.
    const nov27 = bookingRangeBounds("America/Toronto", "2026-11-27", "2026-11-27");
    expect(nov27.startIso).toBe("2026-11-27T05:00:00.000Z");
    expect(nov27.endIso).toBe("2026-11-28T05:00:00.000Z");
    const oneAmUtc = "2026-11-28T01:00:00.000Z";
    expect(oneAmUtc >= nov27.startIso && oneAmUtc < nov27.endIso).toBe(true);
    const nov28 = bookingRangeBounds("America/Toronto", "2026-11-28", "2026-11-28");
    expect(nov28.startIso).toBe("2026-11-28T05:00:00.000Z");
    expect(oneAmUtc >= nov28.startIso && oneAmUtc < nov28.endIso).toBe(false);
  });

  it("an invalid timezone falls back to UTC, the companyDayBounds rule", () => {
    const bounds = bookingRangeBounds("Invalid/Zone", "2026-11-28", "2026-11-28");
    expect(bounds.timezone).toBe("UTC");
    expect(bounds.startIso).toBe("2026-11-28T00:00:00.000Z");
  });
});

describe("P1 — assertBookingRange (ordering + span guard)", () => {
  it("accepts a single day and a full month view (42 days)", () => {
    expect(() => assertBookingRange("2026-11-28", "2026-11-28")).not.toThrow();
    expect(() => assertBookingRange("2026-11-01", "2026-12-12")).not.toThrow();
  });

  it("accepts exactly the 62-day maximum", () => {
    expect(() => assertBookingRange("2026-11-01", "2027-01-01")).not.toThrow();
    expect(BOOKING_RANGE_MAX_DAYS).toBe(62);
  });

  it("rejects from > to and spans wider than 62 days", () => {
    expect(() => assertBookingRange("2026-11-28", "2026-11-27")).toThrow();
    expect(() => assertBookingRange("2026-11-01", "2027-01-02")).toThrow(
      "BOOKING_RANGE_TOO_WIDE",
    );
  });
});

describe("P1 — deriveRangeTruncation (per-range guard, never a silent drop)", () => {
  it("the guard is 500 rows per range — a 101-booking range returns all of them", () => {
    expect(BOOKING_RANGE_MAX_ROWS).toBe(500);
    const rows = Array.from({ length: 101 }, (_, i) => ({
      scheduled_at: `2027-03-${String(1 + Math.floor(i / 10)).padStart(2, "0")}T10:00:00.000Z`,
    }));
    expect(
      deriveRangeTruncation({
        rows,
        total: 101,
        from: "2027-03-01",
        to: "2027-03-31",
        timezone: "UTC",
      }),
    ).toEqual({ truncated: false, truncatedDays: [] });
  });

  it("no truncation when the exact total fits in the returned rows", () => {
    expect(
      deriveRangeTruncation({
        rows: [
          { scheduled_at: MARA_AT },
          { scheduled_at: FELIX_AT },
        ],
        total: 2,
        from: "2026-11-28",
        to: "2026-11-28",
        timezone: "UTC",
      }),
    ).toEqual({ truncated: false, truncatedDays: [] });
    expect(
      deriveRangeTruncation({ rows: [], total: 0, from: "2026-11-28", to: "2026-11-28", timezone: "UTC" }),
    ).toEqual({ truncated: false, truncatedDays: [] });
  });

  it("truncation names the incomplete days: last returned row's day through `to`", () => {
    const rows = Array.from({ length: 500 }, () => ({
      scheduled_at: "2027-02-10T14:00:00.000Z",
    }));
    const result = deriveRangeTruncation({
      rows,
      total: 501,
      from: "2027-02-01",
      to: "2027-02-28",
      timezone: "UTC",
    });
    expect(result.truncated).toBe(true);
    expect(result.truncatedDays[0]).toBe("2027-02-10");
    expect(result.truncatedDays[result.truncatedDays.length - 1]).toBe("2027-02-28");
    expect(result.truncatedDays).toHaveLength(19);
  });

  it("truncation days are company-local, not UTC (Toronto last row)", () => {
    const rows = Array.from({ length: 500 }, () => ({
      scheduled_at: "2027-02-11T01:00:00.000Z",
    }));
    const result = deriveRangeTruncation({
      rows,
      total: 600,
      from: "2027-02-01",
      to: "2027-02-28",
      timezone: "America/Toronto",
    });
    // 01:00Z Feb 11 is 20:00 Feb 10 Toronto — the incomplete days start Feb 10.
    expect(result.truncatedDays[0]).toBe("2027-02-10");
  });
});

describe("P1 — range rows carry the same D7 masking as listMyBookings", () => {
  const ownRow = {
    id: "b-own",
    staff_id: "staff-a",
    customer_name: "Mara Haddad",
    customer_email: "mara@example.com",
    customer_phone: "+1 555 0100",
    question_answers: { notes: "prefers mornings" },
    scheduled_at: MARA_AT,
  };
  const otherRow = {
    id: "b-other",
    staff_id: "staff-b",
    customer_name: "Ruth Alvarez",
    customer_email: "ruth@example.com",
    customer_phone: "+1 555 0200",
    question_answers: { notes: "allergic to latex" },
    scheduled_at: RUTH_AT,
  };

  it("owner sees all rows unmasked; staff sees own identifiable, others masked", () => {
    expect(maskBookingRowsForViewer([ownRow, otherRow], "company", null)).toEqual([
      ownRow,
      otherRow,
    ]);
    const masked = maskBookingRowsForViewer([ownRow, otherRow], "own", "staff-a");
    expect(masked[0]).toEqual(ownRow);
    expect(masked[1].customer_name).toBeNull();
    expect(masked[1].customer_email).toBeNull();
    // Non-identifying fields survive the mask — times, service, staff, status.
    expect(masked[1].scheduled_at).toBe(RUTH_AT);
    expect(masked[1].staff_id).toBe("staff-b");
  });

  it("an unresolvable identity masks every row — fail closed", () => {
    const masked = maskBookingRowsForViewer([ownRow, otherRow], "none", null);
    for (const row of masked) expect(row.customer_name).toBeNull();
  });
});

describe("P6 — one governed 'next': earliest active at or after now, status labelled", () => {
  const deckRows = [
    { scheduledAt: RUTH_AT, status: "cancelled" },
    { scheduledAt: MARA_AT, status: "pending" },
    { scheduledAt: FELIX_AT, status: "pending" },
  ];
  const queueRows = [
    {
      id: "q-ruth",
      customerLabel: "Ruth Alvarez",
      scheduledAt: RUTH_AT,
      status: "cancelled" as const,
      operationVersion: 1,
      serviceName: "Consultation",
      durationMinutes: 30,
    },
    {
      id: "q-mara",
      customerLabel: "Mara Haddad",
      scheduledAt: MARA_AT,
      status: "pending" as const,
      operationVersion: 2,
      serviceName: "Consultation",
      durationMinutes: 30,
    },
    {
      id: "q-felix",
      customerLabel: "Felix Andrade",
      scheduledAt: FELIX_AT,
      status: "pending" as const,
      operationVersion: 2,
      serviceName: "Consultation",
      durationMinutes: 30,
    },
  ];

  it("seed case: Nov 28, Mara Haddad 14:00 pending is 'next' on the deck", () => {
    expect(selectNextUpcoming(deckRows, SEED_NOW_MS)).toEqual({
      scheduledAt: MARA_AT,
      status: "pending",
    });
  });

  it("seed case: the same Mara row is 'next' in the staff queue", () => {
    const next = selectNextQueueRow(queueRows, SEED_NOW_MS);
    expect(next?.id).toBe("q-mara");
    expect(next?.status).toBe("pending");
  });

  it("a later confirmed booking does not beat an earlier pending one", () => {
    expect(
      selectNextUpcoming(
        [
          { scheduledAt: MARA_AT, status: "pending" },
          { scheduledAt: "2026-11-28T16:00:00.000Z", status: "confirmed" },
        ],
        SEED_NOW_MS,
      ),
    ).toEqual({ scheduledAt: MARA_AT, status: "pending" });
  });

  it("past rows and non-active rows are never 'next'", () => {
    expect(
      selectNextUpcoming(
        [
          { scheduledAt: "2026-11-28T08:00:00.000Z", status: "pending" },
          { scheduledAt: RUTH_AT, status: "cancelled" },
        ],
        SEED_NOW_MS,
      ),
    ).toBeNull();
    expect(selectNextQueueRow(queueRows, Date.parse("2026-11-28T16:00:00.000Z"))).toBeNull();
  });

  it("the composer already queries earliest pending-or-confirmed at or after now", () => {
    const server = read("src/lib/today-schedule.server.ts");
    expect(server).toContain('.in("status", ["pending", "confirmed"])');
    expect(server).toContain('.gte("scheduled_at", nowIso)');
  });
});

describe("P7 — availabilityKindForToday in the company timezone", () => {
  // 2026-11-28 04:30 UTC is Friday 2026-11-27 23:30 in Toronto (EST,
  // UTC−5) and Saturday 04:30 in UTC — the weekday flips at midnight.
  const nowMs = Date.parse("2026-11-28T04:30:00.000Z");
  const fridayLateRows = [{ weekday: 5, start_time: "23:00", end_time: "23:59" }];

  it("companyWeekdayAndMinutes reads Friday 23:30 in Toronto, Saturday 04:30 in UTC", () => {
    expect(companyWeekdayAndMinutes(nowMs, "America/Toronto")).toEqual({
      weekday: 5,
      minutes: 23 * 60 + 30,
    });
    expect(companyWeekdayAndMinutes(nowMs, "UTC")).toEqual({ weekday: 6, minutes: 270 });
    expect(companyWeekdayAndMinutes(nowMs, "Invalid/Zone")).toBeNull();
    expect(companyWeekdayAndMinutes(nowMs, null)).toBeNull();
  });

  it("a Toronto Friday 23:00–23:59 row is on-duty in Toronto, not-scheduled in UTC", () => {
    expect(availabilityKindForToday(fridayLateRows, nowMs, "America/Toronto")).toBe("on-duty");
    expect(availabilityKindForToday(fridayLateRows, nowMs, "UTC")).toBe("not-scheduled");
  });

  it("an invalid timezone falls back to server-local time, like the no-timezone call", () => {
    expect(availabilityKindForToday(fridayLateRows, nowMs, "Invalid/Zone")).toBe(
      availabilityKindForToday(fridayLateRows, nowMs),
    );
  });

  it("getStaffFlowView passes the company timezone into the kind", () => {
    const server = read("src/lib/flow-view.functions.ts");
    expect(server).toContain("companyTimezone");
    expect(server).toMatch(/availabilityKindForToday\(\s*\(Array\.isArray\(data\)/);
    expect(server).toContain("Date.now(),\n            companyTimezone,");
  });
});

describe("P3/P5/P6/P8/P9 — static pins on the server functions", () => {
  it("the deck exposes explicit truncation indicators (P3) and the unified next (P6)", () => {
    for (const field of [
      "runSheetTruncated",
      "runSheetTotal",
      "cancelledTruncated",
      "cancelledTotal",
      "waitingTotal",
      "waitlistTruncated",
      "nextUpcomingAt",
      "nextUpcomingStatus",
    ]) {
      expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain(field);
    }
    const server = read("src/lib/decision-deck.functions.ts");
    for (const field of [
      "runSheetTruncated",
      "runSheetTotal",
      "cancelledTruncated",
      "cancelledTotal",
      "waitingTotal",
      "waitlistTruncated",
      "nextUpcomingAt",
      "nextUpcomingStatus",
    ]) {
      expect(server).toContain(field);
    }
    // The run-sheet total is the exact active count, not the capped rows.
    expect(server).toContain("runSheetTotal: appointmentsCount");
    expect(server).toContain("cancelledTruncated: cancelledTotal > cancelledRows.length");
  });

  it("the deck conflict probe covers the schedule's 200 rows, not 50 (P9)", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("P9: raised 50");
    expect(server).not.toContain(".limit(50);");
  });

  it("the flow pending count is day-scoped (P6) and the queue count is exact (P5)", () => {
    const server = read("src/lib/flow-view.functions.ts");
    // Day-scoped pending: the viewed company day's bounds, not an
    // updated_at window. (Merge: the decision-deck round added the day
    // input, so the bounds variable is the viewed day — today when no
    // day is requested — not a today-only constant. The behaviour this
    // pin guards is unchanged.)
    expect(server).toContain('.gte("scheduled_at", day.startIso)');
    expect(server).toContain('.lt("scheduled_at", day.endIso)');
    // The 4-hour recency window is gone from this file entirely.
    expect(server).not.toContain("PENDING_AT_RISK_MS");
    // Exact pre-cap queue count over the same filter as the queue rows.
    expect(server).toContain("queueCountResult");
    expect(server).toContain("queueRowCount = queueCountResult.count");
    expect(server).not.toContain("const queueRowCount = queueRaw.length");
  });

  it("the range function is registered in the bookings module (P1)", () => {
    const server = read("src/lib/bookings.functions.ts");
    expect(server).toContain("export const listBookingsInRange = createServerFn");
    expect(server).toContain("BOOKING_RANGE_MAX_ROWS");
    expect(server).toContain('.gte("scheduled_at", bounds.startIso)');
    expect(server).toContain('.lt("scheduled_at", bounds.endIso)');
    expect(server).toContain('.order("scheduled_at", { ascending: true })');
    // listMyBookings later gained keyset pagination (queue-reliability
    // fix, 2026-12-04): the per-page bound is unchanged at 100, but the
    // queue now walks in deterministic (scheduled_at, id) order instead
    // of dropping everything past the 100 latest-scheduled rows.
    expect(server).toContain("bookingQueueInputSchema");
    expect(server).toContain("max(BOOKING_QUEUE_MAX_PAGE)");
    expect(server).toContain("BOOKING_QUEUE_MAX_PAGE = 100");
  });

  it("the Today composer flags capped secondary reads (P8)", () => {
    const server = read("src/lib/today-schedule.server.ts");
    expect(server).toContain("secondaryTruncated");
    expect(server).toContain("bookingRows.length === 200");
    expect(server).toContain("staffRows.length === 50");
    expect(server).toContain("serviceRows.length === 100");
    expect(server).toContain("overrideRows.length === 100");
    expect(server).toContain("availabilityRows.length === 200");
    expect(server).toContain("timeOffRows.length === 100");
    const feed = read("src/lib/today-schedule.ts");
    expect(feed).toContain("secondaryTruncated: boolean");
  });
});
