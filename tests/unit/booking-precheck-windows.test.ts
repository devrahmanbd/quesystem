/**
 * Booking pre-check windows (G7/G9): the holiday date, daily-cap day, and
 * weekly-cap week must be the evaluator's company-local date and Monday
 * week — never UTC. The audit's scenario: a Toronto company with a holiday
 * on 2026-03-01 and a booking at 2026-02-28 20:30 EST (= 2026-03-01 01:30
 * UTC) was wrongly refused by the old UTC-date pre-check, although the
 * company-local date (Feb 28) is open.
 */
import { describe, expect, it } from "vitest";
import { bookingPrecheckWindows } from "@/lib/booking-precheck-windows";

describe("bookingPrecheckWindows", () => {
  it("uses the company-local date near midnight, not the UTC date", () => {
    // 2026-02-28 20:30 EST is 2026-03-01 01:30 UTC.
    const w = bookingPrecheckWindows(
      "America/Toronto",
      Date.parse("2026-03-01T01:30:00.000Z"),
      60,
      15,
      30,
    );
    expect(w.localDate).toBe("2026-02-28");
    expect(w.dayFromIso).toBe("2026-02-28T05:00:00.000Z");
    expect(w.dayToIso).toBe("2026-03-01T05:00:00.000Z");
    // Buffered (occupied) window: [slot − 15m, slot + 60m + 30m].
    expect(w.bufferedStartIso).toBe("2026-03-01T01:15:00.000Z");
    expect(w.bufferedEndIso).toBe("2026-03-01T03:00:00.000Z");
  });

  it("uses a Monday-start week in the company timezone", () => {
    // Saturday 2026-02-28 local: the Monday week starts 2026-02-23.
    const w = bookingPrecheckWindows(
      "America/Toronto",
      Date.parse("2026-03-01T01:30:00.000Z"),
      60,
      0,
      0,
    );
    expect(w.weekFromIso).toBe("2026-02-23T05:00:00.000Z");
    expect(w.weekToIso).toBe("2026-03-02T05:00:00.000Z");
  });

  it("bounds the 23-hour spring-forward day exactly", () => {
    // 2026-03-08: clocks jump 02:00 EST → 03:00 EDT. Noon UTC is 08:00 EDT.
    const w = bookingPrecheckWindows(
      "America/Toronto",
      Date.parse("2026-03-08T12:00:00.000Z"),
      30,
      0,
      0,
    );
    expect(w.localDate).toBe("2026-03-08");
    expect(w.dayFromIso).toBe("2026-03-08T05:00:00.000Z");
    expect(w.dayToIso).toBe("2026-03-09T04:00:00.000Z");
  });

  it("keeps UTC semantics for a UTC company", () => {
    const w = bookingPrecheckWindows("UTC", Date.parse("2026-03-01T01:30:00.000Z"), 60, 0, 0);
    expect(w.localDate).toBe("2026-03-01");
    expect(w.dayFromIso).toBe("2026-03-01T00:00:00.000Z");
    expect(w.dayToIso).toBe("2026-03-02T00:00:00.000Z");
    // Sunday 2026-03-01: the Monday week starts 2026-02-23.
    expect(w.weekFromIso).toBe("2026-02-23T00:00:00.000Z");
    expect(w.weekToIso).toBe("2026-03-02T00:00:00.000Z");
  });
});
