/**
 * Phase C follow-up-3 — the dashboard's today/tomorrow, in the company day.
 *
 * Pure-function behaviour tests for the company-day helpers the fix is built
 * on. These run without a database: the server functions wire the same
 * helpers to the live queries (pinned by source in
 * tests/unit/decision-deck.test.ts), so a green run here plus the static
 * pins means the Today heading, the date navigation, the calendar default,
 * and the ops briefing all agree about which day "today" is.
 *
 * Step 2 removed the Tomorrow KPI: date navigation replaces it, and the
 * viewed day is resolved by companyDayBoundsForDate (pinned in
 * tests/unit/decision-deck.test.ts §13). companyTomorrowBounds stays
 * because the ops briefing still uses it.
 *
 * Regression background: the Today page said Friday, November 20, 2026
 * (Acme's company timezone, UTC) while the Calendar defaulted to Saturday,
 * November 21 (the viewer's local Asia/Dhaka day), and the ops briefing
 * anchored "today" on the UTC calendar date with a rolling 48h NEXT window
 * — three different answers to "what day is it". There was no Tomorrow KPI
 * at all: the only tomorrow-pointing value was "Next confirmed", which
 * rendered in the viewer's local timezone.
 */
import { describe, expect, it } from "vitest";
import {
  companyDayBounds,
  companyLocalDateString,
  companyTomorrowBounds,
} from "@/lib/decision-deck";
import { briefingWindow } from "@/lib/ops-briefing";

const NOW = new Date("2026-11-20T19:15:00Z");

describe("companyTomorrowBounds", () => {
  it("bounds the next UTC day for a UTC company", () => {
    // Friday Nov 20, 19:15 UTC: tomorrow is Saturday Nov 21, 00:00-24:00Z.
    expect(companyTomorrowBounds("UTC", NOW)).toEqual({
      startIso: "2026-11-21T00:00:00.000Z",
      endIso: "2026-11-22T00:00:00.000Z",
      timezone: "UTC",
    });
  });

  it("bounds the next local day for Asia/Dhaka (UTC+6, no DST)", () => {
    // 19:15 UTC is 01:15 in Dhaka on Nov 21 — today is Nov 21 there, so
    // tomorrow is Nov 22 Dhaka: 18:00 UTC Nov 21 to 18:00 UTC Nov 22.
    expect(companyTomorrowBounds("Asia/Dhaka", NOW)).toEqual({
      startIso: "2026-11-21T18:00:00.000Z",
      endIso: "2026-11-22T18:00:00.000Z",
      timezone: "Asia/Dhaka",
    });
  });

  it("bounds the day after the 25-hour DST fall-back day in America/Toronto", () => {
    // Today Nov 1 is 25 hours ([Nov 1 04:00Z, Nov 2 05:00Z]); tomorrow Nov 2
    // is a normal EST day: midnight 05:00Z to midnight 05:00Z.
    expect(companyTomorrowBounds("America/Toronto", new Date("2026-11-01T06:30:00Z"))).toEqual({
      startIso: "2026-11-02T05:00:00.000Z",
      endIso: "2026-11-03T05:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("bounds the day after the 23-hour DST spring-forward day in America/Toronto", () => {
    // Today Mar 8 is 23 hours ([Mar 8 05:00Z, Mar 9 04:00Z]); tomorrow Mar 9
    // is a normal EDT day: midnight 04:00Z to midnight 04:00Z.
    expect(companyTomorrowBounds("America/Toronto", new Date("2026-03-08T12:00:00Z"))).toEqual({
      startIso: "2026-03-09T04:00:00.000Z",
      endIso: "2026-03-10T04:00:00.000Z",
      timezone: "America/Toronto",
    });
  });

  it("falls back to UTC for a missing or unknown timezone", () => {
    expect(companyTomorrowBounds(null, NOW).timezone).toBe("UTC");
    expect(companyTomorrowBounds("Not/AZone", NOW)).toEqual({
      startIso: "2026-11-21T00:00:00.000Z",
      endIso: "2026-11-22T00:00:00.000Z",
      timezone: "UTC",
    });
  });
});

describe("companyLocalDateString", () => {
  it("returns the company date, not the UTC date and not the viewer's date", () => {
    // 19:15 UTC Nov 20 is Nov 20 in UTC, Nov 21 in Dhaka, Nov 20 in Toronto.
    expect(companyLocalDateString("UTC", NOW)).toBe("2026-11-20");
    expect(companyLocalDateString("Asia/Dhaka", NOW)).toBe("2026-11-21");
    expect(companyLocalDateString("America/Toronto", new Date("2026-11-21T02:00:00Z"))).toBe(
      "2026-11-20",
    );
  });

  it("falls back to UTC for a missing or unknown timezone", () => {
    expect(companyLocalDateString(null, NOW)).toBe("2026-11-20");
    expect(companyLocalDateString("Not/AZone", NOW)).toBe("2026-11-20");
  });
});

describe("tomorrow-count semantics (seed-shaped)", () => {
  it("tomorrow's bounds hold Nov 21's bookings and exclude Nov 20's", () => {
    // Staging seed (UTC): Nov 20 confirmed Priya 12:00Z, Sofia 14:00Z;
    // Nov 21 confirmed Amara 10:00Z, Noah 11:00Z, Ava 12:00Z. The
    // Tomorrow KPI counts the rows inside these bounds — 3, not 0 — while
    // the Upcoming count is the rows inside today's bounds — 2.
    const today = companyDayBounds("UTC", NOW);
    const tomorrow = companyTomorrowBounds("UTC", NOW);
    const inside = (bounds: { startIso: string; endIso: string }, iso: string) =>
      iso >= bounds.startIso && iso < bounds.endIso;
    const nov20 = ["2026-11-20T12:00:00.000Z", "2026-11-20T14:00:00.000Z"];
    const nov21 = [
      "2026-11-21T10:00:00.000Z",
      "2026-11-21T11:00:00.000Z",
      "2026-11-21T12:00:00.000Z",
    ];
    expect(nov20.every((iso) => inside(today, iso))).toBe(true);
    expect(nov20.some((iso) => inside(tomorrow, iso))).toBe(false);
    expect(nov21.every((iso) => inside(tomorrow, iso))).toBe(true);
    expect(nov21.some((iso) => inside(today, iso))).toBe(false);
  });
});

describe("briefingWindow", () => {
  it("anchors today/tomorrow on the company day for Asia/Dhaka", () => {
    // 19:15 UTC Nov 20 is 01:15 Dhaka Nov 21: the briefing's today is
    // Nov 21 Dhaka ([Nov 20 18:00Z, Nov 21 18:00Z]) and NEXT is Nov 22
    // Dhaka. The old UTC-anchored window said today was Nov 20.
    expect(briefingWindow("Asia/Dhaka", NOW)).toEqual({
      todayStart: "2026-11-20T18:00:00.000Z",
      todayEnd: "2026-11-21T18:00:00.000Z",
      nextEnd: "2026-11-22T18:00:00.000Z",
      todayDate: "2026-11-21",
    });
  });

  it("anchors today/tomorrow on the company day for America/Toronto", () => {
    // 02:00 UTC Nov 21 is 21:00 EST Nov 20: the briefing's today is Nov 20
    // Toronto. The old UTC-anchored window said today was Nov 21.
    expect(briefingWindow("America/Toronto", new Date("2026-11-21T02:00:00Z"))).toEqual({
      todayStart: "2026-11-20T05:00:00.000Z",
      todayEnd: "2026-11-21T05:00:00.000Z",
      nextEnd: "2026-11-22T05:00:00.000Z",
      todayDate: "2026-11-20",
    });
  });

  it("keeps the UTC fallback with no timezone", () => {
    const w = briefingWindow(null, NOW);
    expect(w).toEqual({
      todayStart: "2026-11-20T00:00:00.000Z",
      todayEnd: "2026-11-21T00:00:00.000Z",
      nextEnd: "2026-11-22T00:00:00.000Z",
      todayDate: "2026-11-20",
    });
  });
});
