/**
 * Phase C follow-up (Today page) — the company day and genuine overlap.
 *
 * Pure-function behaviour tests for the two helpers the day-scope fix is
 * built on. These run without a database: the server function wires the
 * same helpers to the live queries (pinned by source in
 * tests/unit/decision-deck.test.ts), so a green run here plus the static
 * pins means the probe and the run sheet agree about what "today" and
 * "overlap" mean.
 *
 * Regression background: the run sheet selected from now−1h onward, so
 * this morning's bookings vanished once the hour passed while tomorrow's
 * bookings showed under today's heading; and the conflict probe counted
 * any two confirmed bookings inside a rolling 2-hour window, so adjacent
 * 30-minute slots (and cancelled bookings' neighbours) raised a "Two
 * bookings overlap" banner that named no bookings.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  addCompanyDays,
  companyDayBounds,
  companyDayBoundsForDate,
  companyWallTimeInstant,
  DEFAULT_OVERLAP_DURATION_MINUTES,
  findOverlappingCandidates,
  isTodayInCompanyTimezone,
  type OverlapCandidate,
} from "@/lib/decision-deck";
import { minutesInTimezone } from "@/lib/today-schedule";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

function candidate(
  id: string,
  scheduledAt: string,
  staffKey: string | null,
  durationMinutes: number | null = 30,
): OverlapCandidate {
  return { id, scheduledAt, durationMinutes, staffKey };
}

describe("companyDayBounds", () => {
  it("bounds the UTC calendar day for a UTC company", () => {
    const bounds = companyDayBounds("UTC", new Date("2026-11-20T16:36:00Z"));
    expect(bounds).toEqual({
      startIso: "2026-11-20T00:00:00.000Z",
      endIso: "2026-11-21T00:00:00.000Z",
      timezone: "UTC",
    });
  });

  it("bounds the local day for Asia/Dhaka (UTC+6, no DST)", () => {
    // 16:36 UTC is 22:36 in Dhaka on Nov 20 — the Dhaka day started at
    // 18:00 UTC on Nov 19 and ends at 18:00 UTC on Nov 20.
    const bounds = companyDayBounds("Asia/Dhaka", new Date("2026-11-20T16:36:00Z"));
    expect(bounds).toEqual({
      startIso: "2026-11-19T18:00:00.000Z",
      endIso: "2026-11-20T18:00:00.000Z",
      timezone: "Asia/Dhaka",
    });
  });

  it("bounds the 25-hour DST fall-back day in America/Toronto", () => {
    // 2026-11-01: clocks go back 02:00 EDT → 01:00 EST. 06:30 UTC is
    // 01:30 EDT on Nov 1; local midnight was 04:00 UTC (EDT) and the
    // next local midnight is 05:00 UTC (EST).
    const bounds = companyDayBounds("America/Toronto", new Date("2026-11-01T06:30:00Z"));
    expect(bounds).toEqual({
      startIso: "2026-11-01T04:00:00.000Z",
      endIso: "2026-11-02T05:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("bounds the 23-hour DST spring-forward day in America/Toronto", () => {
    // 2026-03-08: clocks jump 02:00 EST → 03:00 EDT. Noon UTC is 08:00
    // EDT on Mar 8; local midnight was 05:00 UTC (EST) and the next
    // local midnight is 04:00 UTC (EDT).
    const bounds = companyDayBounds("America/Toronto", new Date("2026-03-08T12:00:00Z"));
    expect(bounds).toEqual({
      startIso: "2026-03-08T05:00:00.000Z",
      endIso: "2026-03-09T04:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("falls back to UTC for a missing or unknown timezone", () => {
    const now = new Date("2026-11-20T16:36:00Z");
    expect(companyDayBounds(null, now).timezone).toBe("UTC");
    expect(companyDayBounds("Mars/Olympus", now)).toEqual({
      startIso: "2026-11-20T00:00:00.000Z",
      endIso: "2026-11-21T00:00:00.000Z",
      timezone: "UTC",
    });
  });

  it("always contains the instant it was computed from", () => {
    for (const [tz, iso] of [
      ["UTC", "2026-11-20T00:00:00Z"],
      ["UTC", "2026-11-20T23:59:59Z"],
      ["Asia/Dhaka", "2026-11-20T17:59:59Z"],
      ["Asia/Dhaka", "2026-11-20T18:00:00Z"],
      ["America/Toronto", "2026-11-01T03:59:59Z"],
      ["America/Toronto", "2026-11-02T04:59:59Z"],
      ["Australia/Sydney", "2026-10-04T15:30:00Z"],
    ] as const) {
      const bounds = companyDayBounds(tz, new Date(iso));
      expect(Date.parse(bounds.startIso) <= Date.parse(iso)).toBe(true);
      expect(Date.parse(iso) < Date.parse(bounds.endIso)).toBe(true);
    }
  });
});

describe("findOverlappingCandidates", () => {
  it("returns no overlap for adjacent slots on the same staff (the false positive)", () => {
    // The staging shape: 30-minute Consultation slots an hour apart —
    // 10:00, 11:00, 12:00 on one staff member — must not raise a banner.
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T11:00:00Z", "staff-a"),
      candidate("c", "2026-11-21T12:00:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("returns no overlap when the second slot starts exactly as the first ends", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:30:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("returns both bookings for a genuine same-staff overlap", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:15:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows).map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("returns no overlap for overlapping times on different staff", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:15:00Z", "staff-b"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("never proves an overlap for an unknown staff", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", null),
      candidate("b", "2026-11-21T10:15:00Z", null),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("falls back to a 30-minute window when the duration is missing", () => {
    expect(DEFAULT_OVERLAP_DURATION_MINUTES).toBe(30);
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a", null),
      candidate("b", "2026-11-21T10:15:00Z", "staff-a", 30),
    ];
    expect(findOverlappingCandidates(rows).map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("returns only the involved rows, chronologically, when a third booking is clear", () => {
    const rows = [
      candidate("clear", "2026-11-21T08:00:00Z", "staff-a"),
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:15:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows).map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("involves every row of an overlap chain, first two always overlapping", () => {
    const rows = [
      candidate("a", "2026-11-21T09:00:00Z", "staff-a", 60),
      candidate("b", "2026-11-21T09:30:00Z", "staff-a", 15),
      candidate("c", "2026-11-21T09:50:00Z", "staff-a", 40),
    ];
    const involved = findOverlappingCandidates(rows);
    expect(involved.map((row) => row.id)).toEqual(["a", "b", "c"]);
    // The banner names the first two: they must overlap each other.
    const [first, second] = involved;
    expect(Date.parse(second.scheduledAt)).toBeLessThan(
      Date.parse(first.scheduledAt) + (first.durationMinutes ?? 30) * 60_000,
    );
  });

  it("ignores unparseable timestamps instead of inventing an overlap", () => {
    const rows = [
      candidate("a", "not-a-date", "staff-a"),
      candidate("b", "2026-11-21T10:15:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("a single booking can never be a conflict", () => {
    expect(findOverlappingCandidates([candidate("a", "2026-11-21T10:00:00Z", "staff-a")])).toEqual(
      [],
    );
  });
});

/* ---------------------------------------------------------------------------
 * Step 2 — the viewed day: companyDayBoundsForDate, addCompanyDays, and
 * isTodayInCompanyTimezone. The server resolves the deck for the day the
 * date navigation selects; these helpers are the pure core of that.
 * --------------------------------------------------------------------------- */

describe("companyDayBoundsForDate", () => {
  it("bounds the viewed UTC day", () => {
    expect(companyDayBoundsForDate("UTC", "2026-11-21")).toEqual({
      startIso: "2026-11-21T00:00:00.000Z",
      endIso: "2026-11-22T00:00:00.000Z",
      timezone: "UTC",
    });
  });

  it("bounds the viewed day in America/Toronto (UTC-5 in November)", () => {
    expect(companyDayBoundsForDate("America/Toronto", "2026-11-21")).toEqual({
      startIso: "2026-11-21T05:00:00.000Z",
      endIso: "2026-11-22T05:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("bounds the viewed day in Asia/Dhaka (UTC+6, no DST)", () => {
    expect(companyDayBoundsForDate("Asia/Dhaka", "2026-11-21")).toEqual({
      startIso: "2026-11-20T18:00:00.000Z",
      endIso: "2026-11-21T18:00:00.000Z",
      timezone: "Asia/Dhaka",
    });
  });

  it("falls back to the current company day on an invalid date, never throws", () => {
    const fallback = companyDayBoundsForDate("UTC", "not-a-day");
    expect(fallback.timezone).toBe("UTC");
    expect(Date.parse(fallback.startIso)).toBeLessThan(Date.parse(fallback.endIso));
  });

  it("agrees with companyDayBounds for the current company day", () => {
    const now = new Date("2026-11-20T19:15:00Z");
    const byDate = companyDayBoundsForDate("UTC", "2026-11-20");
    const byNow = companyDayBounds("UTC", now);
    expect(byDate.startIso).toBe(byNow.startIso);
    expect(byDate.endIso).toBe(byNow.endIso);
  });
});

describe("addCompanyDays", () => {
  it("steps whole calendar days, including across months and leap days", () => {
    expect(addCompanyDays("2026-11-21", 1)).toBe("2026-11-22");
    expect(addCompanyDays("2026-11-21", -1)).toBe("2026-11-20");
    expect(addCompanyDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addCompanyDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCompanyDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addCompanyDays("2026-11-21", 0)).toBe("2026-11-21");
  });

  it("returns an invalid input unchanged, never throws", () => {
    expect(addCompanyDays("not-a-day", 1)).toBe("not-a-day");
  });
});

describe("isTodayInCompanyTimezone", () => {
  it("compares in the company timezone, not the viewer's", () => {
    // 2026-11-21T02:00Z is still Nov 20 in Toronto (UTC-5). The third
    // argument is a Date — the helper falls back to "now" for anything else.
    expect(
      isTodayInCompanyTimezone(
        "America/Toronto",
        "2026-11-20",
        new Date("2026-11-21T02:00:00.000Z"),
      ),
    ).toBe(true);
    expect(
      isTodayInCompanyTimezone(
        "America/Toronto",
        "2026-11-21",
        new Date("2026-11-21T02:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it("matches the UTC calendar day for a UTC company", () => {
    expect(
      isTodayInCompanyTimezone("UTC", "2026-11-21", new Date("2026-11-21T12:00:00.000Z")),
    ).toBe(true);
    expect(
      isTodayInCompanyTimezone("UTC", "2026-11-20", new Date("2026-11-21T00:00:00.000Z")),
    ).toBe(false);
  });
});

describe("companyDayBoundsForDate on DST days (America/Toronto)", () => {
  it("bounds the 25-hour fall-back day 2026-11-01", () => {
    // Clocks go back 02:00 EDT → 01:00 EST. Local midnight was 04:00 UTC
    // (EDT); the next local midnight is 05:00 UTC (EST).
    expect(companyDayBoundsForDate("America/Toronto", "2026-11-01")).toEqual({
      startIso: "2026-11-01T04:00:00.000Z",
      endIso: "2026-11-02T05:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("bounds the 23-hour spring-forward day 2026-03-08", () => {
    // Clocks jump 02:00 EST → 03:00 EDT. Local midnight was 05:00 UTC
    // (EST); the next local midnight is 04:00 UTC (EDT).
    expect(companyDayBoundsForDate("America/Toronto", "2026-03-08")).toEqual({
      startIso: "2026-03-08T05:00:00.000Z",
      endIso: "2026-03-09T04:00:00.000Z",
      timezone: "America/Toronto",
    });
  });
});

describe("minutesInTimezone on DST days (America/Toronto)", () => {
  it("reads the first occurrence of the repeated hour on fall-back day", () => {
    // 05:30 UTC is 01:30 EDT (first 01:30); 06:30 UTC is 01:30 EST
    // (second 01:30). Both occurrences read 01:30 — a display collision,
    // not an admission error: the evaluator offers the first occurrence
    // only (see the .local.sql fall-back case).
    expect(minutesInTimezone("2026-11-01T05:30:00.000Z", "America/Toronto")).toBe(90);
    expect(minutesInTimezone("2026-11-01T06:30:00.000Z", "America/Toronto")).toBe(90);
  });

  it("reads the post-gap hour on spring-forward day", () => {
    // 06:30 UTC is 01:30 EST; 07:30 UTC is 03:30 EDT (02:30 never exists).
    expect(minutesInTimezone("2026-03-08T06:30:00.000Z", "America/Toronto")).toBe(90);
    expect(minutesInTimezone("2026-03-08T07:30:00.000Z", "America/Toronto")).toBe(210);
  });
});

/* ---------------------------------------------------------------------------
 * Staff Flow View day scope (decision-deck round) — the staff home reads
 * the same company day as the owner deck. The handlers are not unit
 * runnable, so source pins carry the query predicates and the pure
 * helpers above carry the date math; live verification on staging proves
 * the wired behaviour.
 * --------------------------------------------------------------------------- */

describe("staff flow view day scope (source pins)", () => {
  const flowSource = () => read("src/lib/flow-view.functions.ts");

  it("accepts a day input in the company timezone, like the deck", () => {
    const source = flowSource();
    expect(source).toContain("CompanyLocalDateSchema");
    expect(source).toContain("companyDayBoundsForDate");
    expect(source).toContain("companyLocalDateString");
  });

  it("resolves the company timezone in the staff-row select", () => {
    const source = flowSource();
    expect(source).toContain("company:companies(id, name, timezone)");
  });

  it("counts pending on the viewed day with no recency window", () => {
    // Regression (H1): pending used `updated_at >= now - 4h`, so a pending
    // booking last touched days ago vanished from the staff home while the
    // owner deck still showed it all day. The pending read is now
    // day-bounded, exactly like the deck's awaiting count.
    const source = flowSource();
    expect(source).not.toContain("new Date(Date.now() - FLOW_PENDING_AT_RISK_MS)");
    expect(source).toContain('.eq("status", "pending")');
    expect(source).toContain('.gte("scheduled_at", day.startIso)');
    expect(source).toContain('.lt("scheduled_at", day.endIso)');
  });

  it("bounds the queue above by the day end — yesterday's and tomorrow's rows stay out", () => {
    const source = flowSource();
    // The queue query carries both day bounds (the old queue read from
    // now-1h with no upper bound, so next week's bookings showed up).
    // The bounds precede the status filter in the query chain, so the
    // region starts at the queue's select. The 1-hour lookback survives
    // only in the handoff probe — a recently-ended booking, not the
    // queue — so the check is scoped to the queue block.
    const queueStart = source.indexOf(
      '"id, customer_name, scheduled_at, status, operation_version, service:services(name, duration_minutes)"',
    );
    const queueRegion = source.slice(queueStart, queueStart + 800);
    expect(queueRegion).not.toContain("Date.now() - 60 * 60 * 1000");
    expect(queueRegion).toContain('.gte("scheduled_at", day.startIso)');
    expect(queueRegion).toContain('.lt("scheduled_at", day.endIso)');
    expect(queueRegion).toContain(".limit(10)");
  });

  it("bounds the confirmed count above by the day end — next week is not upcoming", () => {
    const source = flowSource();
    const upcomingRegion = source.slice(source.indexOf('.eq("status", "confirmed")'));
    expect(upcomingRegion).toContain('.gte("scheduled_at", nowIso)');
    expect(upcomingRegion).toContain('.lt("scheduled_at", day.endIso)');
  });

  it("the next appointment is the governed next over the day-scoped queue (P6)", () => {
    // Merge (muse-on-backend): the decision-deck P3 fallback (first
    // confirmed of the day, even when past) is superseded by the governed
    // P6 definition — earliest ACTIVE (pending or confirmed) at or after
    // now, status labelled. The queue holds only the viewed day's rows,
    // so the P6 next is day-bounded by construction: a clear day still
    // never presents next week's booking as "next".
    const source = flowSource();
    expect(source).toContain("selectNextQueueRow(queue, Date.now())");
    expect(source).not.toContain('queue.find((row) => row.status === "confirmed")');
  });

  it("evaluates availability in the company timezone, not the server clock", () => {
    const source = flowSource();
    expect(source).toContain("companyTimezone,");
    expect(source).toContain("availabilityKindForToday(");
  });

  it("exposes the viewed day on the wire", () => {
    const source = flowSource();
    expect(source).toContain("companyTimezone,");
    expect(source).toContain("viewedDay,");
    expect(source).toContain("isToday,");
    expect(source).toContain("oldestPendingAt,");
  });
});

describe("companyDayBoundsForDate across DST transitions", () => {
  it("bounds the 23-hour DST spring-forward day in America/Toronto", () => {
    // 2026-03-08: clocks jump 02:00 EST → 03:00 EDT. Local midnight was
    // 05:00 UTC (EST) and the next local midnight is 04:00 UTC (EDT).
    expect(companyDayBoundsForDate("America/Toronto", "2026-03-08")).toEqual({
      startIso: "2026-03-08T05:00:00.000Z",
      endIso: "2026-03-09T04:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("bounds the 25-hour DST fall-back day in America/Toronto", () => {
    // 2026-11-01: clocks go back 02:00 EDT → 01:00 EST. Local midnight
    // was 04:00 UTC (EDT) and the next local midnight is 05:00 UTC (EST).
    expect(companyDayBoundsForDate("America/Toronto", "2026-11-01")).toEqual({
      startIso: "2026-11-01T04:00:00.000Z",
      endIso: "2026-11-02T05:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("a Toronto evening instant still belongs to the Toronto day, not the UTC day", () => {
    // 2026-11-21T23:30:00Z is 18:30 in Toronto on Nov 21 — inside the
    // Nov 21 Toronto bounds, outside the Nov 21 UTC bounds.
    const toronto = companyDayBoundsForDate("America/Toronto", "2026-11-21");
    expect(Date.parse("2026-11-21T23:30:00.000Z")).toBeGreaterThanOrEqual(
      Date.parse(toronto.startIso),
    );
    expect(Date.parse("2026-11-21T23:30:00.000Z")).toBeLessThan(Date.parse(toronto.endIso));
  });
});

describe("company wall-time input", () => {
  it("converts company time without using the browser zone", () => {
    expect(companyWallTimeInstant("2026-11-21T09:30", "Asia/Dhaka")).toBe(
      "2026-11-21T03:30:00.000Z",
    );
  });

  it("refuses nonexistent and ambiguous clock-change times", () => {
    expect(() => companyWallTimeInstant("2026-03-08T02:30", "America/Toronto")).toThrow(
      /clock change/,
    );
    expect(() => companyWallTimeInstant("2026-11-01T01:30", "America/Toronto")).toThrow(
      /clock change/,
    );
  });
});
