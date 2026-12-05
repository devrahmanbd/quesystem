/**
 * Staff Flow View — company-day scope (decision-deck round).
 *
 * Pure-function behaviour tests for the day-scoped staff contract: the
 * lead derives from day-bounded counts (old pending work inside the
 * company day still waits — no recency window), availability evaluates
 * weekday + minute-of-day in the company timezone (DST included), and
 * the queue sanitizer keeps the "Customer booking" fallback and the full
 * status union. These run without a database: the server function wires
 * the same helpers to the live queries (pinned by source in
 * tests/unit/decision-deck-day-scope.test.ts), so a green run here plus
 * the static pins means the staff home and the owner deck agree about
 * which day is on screen.
 */
import { describe, expect, it } from "vitest";
import { availabilityKindForToday, deriveFlowLead, weekdayAndMinutesInZone } from "@/lib/flow-view";
import { sanitizeQueueRow } from "@/lib/flow-view.functions";

describe("deriveFlowLead with day-bounded inputs", () => {
  it("old pending work inside the company day still waits, never calm", () => {
    // The recency window is gone from the pending read: a pending booking
    // last touched days ago still counts while it sits on the viewed day.
    // The lead must say queue-wait, not calm.
    expect(deriveFlowLead({ upcomingConfirmedCount: 0, pendingCount: 1, isEmpty: false })).toBe(
      "queue-wait",
    );
  });

  it("pending rows in the queue wait even when the count reads 0 (defence in depth)", () => {
    expect(
      deriveFlowLead({
        upcomingConfirmedCount: 0,
        pendingCount: 0,
        isEmpty: false,
        pendingQueueCount: 2,
      }),
    ).toBe("queue-wait");
  });

  it("a day with no upcoming confirmed and no pending is calm", () => {
    expect(deriveFlowLead({ upcomingConfirmedCount: 0, pendingCount: 0, isEmpty: true })).toBe(
      "calm",
    );
  });

  it("an upcoming confirmed booking on the viewed day leads", () => {
    expect(deriveFlowLead({ upcomingConfirmedCount: 1, pendingCount: 2, isEmpty: false })).toBe(
      "next-appointment",
    );
  });
});

describe("weekdayAndMinutesInZone", () => {
  it("reads the company-local weekday and minute, not the server clock", () => {
    // 2026-11-21T23:30:00Z is Saturday 18:30 in Toronto (UTC-5) but
    // Saturday 23:30 in UTC — same weekday, different minute-of-day.
    const toronto = weekdayAndMinutesInZone(
      new Date("2026-11-21T23:30:00.000Z"),
      "America/Toronto",
    );
    expect(toronto).toEqual({ weekday: 6, minutes: 18 * 60 + 30 });
    const utc = weekdayAndMinutesInZone(new Date("2026-11-21T23:30:00.000Z"), "UTC");
    expect(utc).toEqual({ weekday: 6, minutes: 23 * 60 + 30 });
  });

  it("flips the weekday at the company-local midnight, not UTC midnight", () => {
    // 2026-11-22T02:30:00Z is still Saturday 21:30 in Toronto.
    expect(
      weekdayAndMinutesInZone(new Date("2026-11-22T02:30:00.000Z"), "America/Toronto"),
    ).toEqual({ weekday: 6, minutes: 21 * 60 + 30 });
    // And 2026-11-22T05:30:00Z is Sunday 00:30 in Toronto.
    expect(
      weekdayAndMinutesInZone(new Date("2026-11-22T05:30:00.000Z"), "America/Toronto"),
    ).toEqual({ weekday: 0, minutes: 30 });
  });

  it("falls back to UTC for an invalid zone, never throws", () => {
    expect(weekdayAndMinutesInZone(new Date("2026-11-21T23:30:00.000Z"), "Mars/Olympus")).toEqual({
      weekday: 6,
      minutes: 23 * 60 + 30,
    });
  });

  it("without a zone keeps the server-local clock (historical behaviour)", () => {
    const now = new Date("2026-11-21T23:30:00.000Z");
    expect(weekdayAndMinutesInZone(now, null)).toEqual({
      weekday: now.getDay(),
      minutes: now.getHours() * 60 + now.getMinutes(),
    });
  });
});

describe("availabilityKindForToday with a company timezone", () => {
  // 2026-11-21T23:30:00Z — Saturday 18:30 in Toronto, Saturday 23:30 UTC.
  const instant = Date.parse("2026-11-21T23:30:00.000Z");

  it("23:30 UTC / 18:30 Toronto evaluates the Toronto weekday and time", () => {
    const rows = [
      { weekday: 6, start_time: "18:00", end_time: "19:00" },
      { weekday: 0, start_time: "00:00", end_time: "23:59" },
    ];
    // Toronto: Saturday 18:30 sits inside the Saturday 18:00–19:00 row.
    expect(availabilityKindForToday(rows, instant, "America/Toronto")).toBe("on-duty");
    // UTC: Saturday 23:30 is outside the Saturday row, and the Sunday row
    // is the wrong weekday — off-duty, not on-duty on Sunday's hours.
    expect(availabilityKindForToday(rows, instant, "UTC")).toBe("off-duty");
    // No zone: the server-local clock applies (historical behaviour) — the
    // expectation is computed from the local clock, never assumed to be
    // UTC, since the host zone is whatever the machine runs.
    const local = new Date(instant);
    const localMinutes = local.getHours() * 60 + local.getMinutes();
    const localOnDuty =
      local.getDay() === 6
        ? localMinutes >= 18 * 60 && localMinutes < 19 * 60
        : local.getDay() === 0;
    expect(availabilityKindForToday(rows, instant)).toBe(localOnDuty ? "on-duty" : "off-duty");
  });

  it("DST spring-forward: 03:30 EDT is on-duty, 01:30 EST is not", () => {
    // 2026-03-08: clocks jump 02:00 EST → 03:00 EDT. 07:30 UTC is 03:30
    // EDT on Sunday; 06:30 UTC is 01:30 EST on Sunday.
    const rows = [{ weekday: 0, start_time: "03:00", end_time: "04:00" }];
    expect(
      availabilityKindForToday(rows, Date.parse("2026-03-08T07:30:00.000Z"), "America/Toronto"),
    ).toBe("on-duty");
    expect(
      availabilityKindForToday(rows, Date.parse("2026-03-08T06:30:00.000Z"), "America/Toronto"),
    ).toBe("off-duty");
  });

  it("DST fall-back: both 01:30 occurrences read the same local time", () => {
    // 2026-11-01: clocks go back 02:00 EDT → 01:00 EST. 05:30 UTC is the
    // first 01:30 (EDT), 06:30 UTC the second 01:30 (EST) — both Sunday
    // 01:30 local, so the same 01:00–02:00 row covers both.
    const rows = [{ weekday: 0, start_time: "01:00", end_time: "02:00" }];
    expect(
      availabilityKindForToday(rows, Date.parse("2026-11-01T05:30:00.000Z"), "America/Toronto"),
    ).toBe("on-duty");
    expect(
      availabilityKindForToday(rows, Date.parse("2026-11-01T06:30:00.000Z"), "America/Toronto"),
    ).toBe("on-duty");
  });

  it("an invalid zone falls back to UTC instead of inventing availability", () => {
    const rows = [{ weekday: 6, start_time: "23:00", end_time: "23:59" }];
    expect(availabilityKindForToday(rows, instant, "Mars/Olympus")).toBe("on-duty");
    expect(availabilityKindForToday(rows, instant, "America/Toronto")).toBe("off-duty");
  });
});

describe("sanitizeQueueRow", () => {
  const base = {
    id: "b1",
    scheduled_at: "2026-11-21T10:00:00.000Z",
    status: "confirmed",
    operation_version: 2,
    service: { name: "Consultation", duration_minutes: 30 },
  };

  it("falls back to 'Customer booking' for a nameless own row", () => {
    expect(sanitizeQueueRow({ ...base, customer_name: null })?.customerLabel).toBe(
      "Customer booking",
    );
    expect(sanitizeQueueRow({ ...base, customer_name: "" })?.customerLabel).toBe(
      "Customer booking",
    );
    expect(sanitizeQueueRow({ ...base })?.customerLabel).toBe("Customer booking");
    expect(sanitizeQueueRow({ ...base, customer_name: "Mara Haddad" })?.customerLabel).toBe(
      "Mara Haddad",
    );
  });

  it("keeps a cancelled row cancelled — never re-labelled confirmed", () => {
    const row = sanitizeQueueRow({ ...base, status: "cancelled" });
    expect(row?.status).toBe("cancelled");
    expect(sanitizeQueueRow({ ...base, status: "completed" })?.status).toBe("completed");
    expect(sanitizeQueueRow({ ...base, status: "no_show" })?.status).toBe("no_show");
  });

  it("an unknown status degrades to confirmed, never to a invented kind", () => {
    expect(sanitizeQueueRow({ ...base, status: "mystery" })?.status).toBe("confirmed");
  });

  it("drops rows without an id or a scheduled time", () => {
    expect(sanitizeQueueRow({ ...base, id: "" })).toBeNull();
    expect(sanitizeQueueRow({ ...base, scheduled_at: "" })).toBeNull();
  });
});
