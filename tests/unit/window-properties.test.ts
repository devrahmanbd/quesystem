/**
 * FS-7 property round 1 — booking pre-check window arithmetic
 * (src/lib/booking-precheck-windows.ts).
 *
 * The TS pre-checks and the SQL evaluator must agree on the occupied
 * window and on which company-local day/week a slot belongs to (the
 * G7/G9 disagreement this module exists to prevent). These properties
 * pin the arithmetic: the buffered window is exactly
 * [slot − bufferBefore, slot + duration + bufferAfter]; buffers are
 * monotone; day and week bounds contain the slot; the week starts on
 * a company-local Monday; the UTC day is exactly 24h (other zones may
 * have 23/25h DST days, so their day length is only bounded).
 */
import { describe, expect, it } from "vitest";
import { bookingPrecheckWindows } from "@/lib/booking-precheck-windows";
import { checkProperty, genInt, genOneOf } from "./property-harness";

const ZONES = [
  "UTC",
  "America/Toronto",
  "America/Vancouver",
  "Europe/London",
  "Australia/Sydney",
] as const;

type Case = {
  tz: (typeof ZONES)[number];
  slotStartMs: number;
  duration: number;
  bufferBefore: number;
  bufferAfter: number;
};

const caseGen = (rand: () => number): Case => ({
  tz: genOneOf(ZONES)(rand),
  // ~2026-01-01 plus up to 400 days, at a random minute.
  slotStartMs: 1_767_225_600_000 + genInt(0, 400 * 24 * 60)(rand) * 60_000,
  duration: genInt(5, 240)(rand),
  bufferBefore: genInt(0, 120)(rand),
  bufferAfter: genInt(0, 120)(rand),
});

const ms = (iso: string) => new Date(iso).getTime();

describe("bookingPrecheckWindows properties", () => {
  it("computes the buffered window exactly from slot, duration, and buffers", () => {
    checkProperty("window-buffered-exact", caseGen, 400, 31, (c) => {
      const w = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      expect(ms(w.bufferedStartIso)).toBe(c.slotStartMs - c.bufferBefore * 60_000);
      expect(ms(w.bufferedEndIso)).toBe(c.slotStartMs + (c.duration + c.bufferAfter) * 60_000);
    });
  });

  it("with zero buffers the occupied window is exactly the appointment", () => {
    checkProperty("window-zero-buffers", caseGen, 400, 32, (c) => {
      const w = bookingPrecheckWindows(c.tz, c.slotStartMs, c.duration, 0, 0);
      expect(ms(w.bufferedStartIso)).toBe(c.slotStartMs);
      expect(ms(w.bufferedEndIso)).toBe(c.slotStartMs + c.duration * 60_000);
    });
  });

  it("buffers are monotone: more buffer never shrinks the occupied window", () => {
    checkProperty("window-buffer-monotone", caseGen, 250, 33, (c) => {
      const base = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      const wider = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore + 15,
        c.bufferAfter + 15,
      );
      expect(ms(wider.bufferedStartIso)).toBeLessThanOrEqual(ms(base.bufferedStartIso));
      expect(ms(wider.bufferedEndIso)).toBeGreaterThanOrEqual(ms(base.bufferedEndIso));
    });
  });

  it("day bounds contain the slot, and the week bounds contain the day bounds", () => {
    checkProperty("window-containment", caseGen, 400, 34, (c) => {
      const w = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      expect(ms(w.dayFromIso)).toBeLessThanOrEqual(c.slotStartMs);
      expect(c.slotStartMs).toBeLessThan(ms(w.dayToIso));
      expect(ms(w.weekFromIso)).toBeLessThanOrEqual(ms(w.dayFromIso));
      expect(ms(w.dayToIso)).toBeLessThanOrEqual(ms(w.weekToIso));
    });
  });

  it("in UTC the day is exactly 24h and the week exactly 7 days", () => {
    checkProperty("window-utc-lengths", caseGen, 400, 35, (c) => {
      const w = bookingPrecheckWindows(
        "UTC",
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      expect(ms(w.dayToIso) - ms(w.dayFromIso)).toBe(24 * 3_600_000);
      expect(ms(w.weekToIso) - ms(w.weekFromIso)).toBe(7 * 24 * 3_600_000);
    });
  });

  it("in any zone the local day lasts 23-25h (DST) and the week 6d23h-7d1h", () => {
    checkProperty("window-day-length-bounds", caseGen, 400, 36, (c) => {
      const w = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      const dayMs = ms(w.dayToIso) - ms(w.dayFromIso);
      expect(dayMs).toBeGreaterThanOrEqual(23 * 3_600_000);
      expect(dayMs).toBeLessThanOrEqual(25 * 3_600_000);
      const weekMs = ms(w.weekToIso) - ms(w.weekFromIso);
      expect(weekMs).toBeGreaterThanOrEqual(7 * 24 * 3_600_000 - 3_600_000);
      expect(weekMs).toBeLessThanOrEqual(7 * 24 * 3_600_000 + 3_600_000);
    });
  });

  it("localDate is the slot's calendar date in the company timezone", () => {
    checkProperty("window-local-date", caseGen, 400, 37, (c) => {
      const w = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: c.tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date(c.slotStartMs));
      const get = (t: string) => parts.find((p) => p.type === t)?.value;
      expect(w.localDate).toBe(`${get("year")}-${get("month")}-${get("day")}`);
    });
  });

  it("the week starts on a company-local Monday", () => {
    checkProperty("window-week-monday", caseGen, 150, 38, (c) => {
      const w = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      const weekStartLocal = bookingPrecheckWindows(
        c.tz,
        ms(w.weekFromIso) + 3_600_000,
        30,
        0,
        0,
      ).localDate;
      const weekday = new Date(`${weekStartLocal}T12:00:00.000Z`).getUTCDay();
      expect(weekday).toBe(1);
    });
  });

  it("two slots in the same local day get identical day bounds", () => {
    checkProperty("window-same-day-same-bounds", caseGen, 150, 39, (c) => {
      const w = bookingPrecheckWindows(
        c.tz,
        c.slotStartMs,
        c.duration,
        c.bufferBefore,
        c.bufferAfter,
      );
      const later = bookingPrecheckWindows(c.tz, ms(w.dayFromIso) + 3_600_000, 30, 0, 0);
      expect(later.dayFromIso).toBe(w.dayFromIso);
      expect(later.dayToIso).toBe(w.dayToIso);
      expect(later.localDate).toBe(w.localDate);
    });
  });
});
