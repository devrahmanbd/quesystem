/**
 * Phase C follow-up-4 (Worker A) — "Next confirmed" renders in the viewer's
 * local timezone, never the company timezone (contract 6.1.0).
 *
 * Regression background: follow-up-3 rendered the tile in the company
 * timezone (UTC), so Amara Diallo's 10:00Z booking read "10:00 AM /
 * Saturday, November 21" on the tile while the calendar agenda showed the
 * same booking at "4:00 PM" (Asia/Dhaka). The tile named a time the owner
 * could not find anywhere on the page. The fix renders the tile in the
 * viewer's local timezone — the established display rule the run-sheet rows
 * and the calendar agenda already follow — so tile and calendar agree.
 *
 * CORRECTION to the brief's ground truth, measured live in the staging DB
 * (read-only psql, que-staging-supabase-db, Acme 96e7b67e-fa39-4396-854d-4126dcb31781):
 * Nov 21 is Amara Diallo confirmed 10:00Z, Noah Bennett confirmed 11:00Z,
 * Ava Thompson confirmed 12:00Z, Liam Connor cancelled 09:30Z, Lucas Meyer
 * cancelled 13:00Z. The brief said Liam 04:00Z (= 10:00 AM Dhaka) and
 * Lucas 06:00Z — that is wrong: Liam renders 3:30 PM Dhaka on the calendar
 * and Lucas 7:00 PM, and NO Nov 21 booking sits at 10:00 AM Dhaka. The
 * "coincides with a cancelled booking's time" framing is therefore not
 * literally true; the real defect is the one pinned here: the tile's
 * company-time value matches no calendar time for the same booking, while
 * the viewer-local value matches exactly.
 *
 * The server selection is confirmed-only (pinned by source below): the
 * run-sheet path takes the first future row with status "confirmed" and
 * the fallback query filters `.eq("status", "confirmed")` — a cancelled
 * booking can never be picked; only its rendering was wrong.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DECISION_DECK_CONTRACT_VERSION, formatWhen } from "@/lib/decision-deck";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

// Staging seed, Acme (UTC), Nov 21 — measured in the staging DB (see header).
const AMARA = "2026-11-21T10:00:00.000Z"; // confirmed -> 4:00 PM Dhaka
const NOAH = "2026-11-21T11:00:00.000Z"; // confirmed -> 5:00 PM Dhaka
const AVA = "2026-11-21T12:00:00.000Z"; // confirmed -> 6:00 PM Dhaka
const LIAM = "2026-11-21T09:30:00.000Z"; // cancelled -> 3:30 PM Dhaka
const LUCAS = "2026-11-21T13:00:00.000Z"; // cancelled -> 7:00 PM Dhaka
const SOFIA = "2026-11-20T14:00:00.000Z"; // confirmed, today -> 8:00 PM Dhaka
const DHAKA = "Asia/Dhaka";

describe("Next confirmed renders in the viewer's local timezone (6.1.0)", () => {
  it("renders Amara's 10:00Z booking as the calendar does in Dhaka: 4:00 PM, Saturday, November 21", () => {
    expect(formatWhen(AMARA, DHAKA)).toEqual({ day: "Saturday, November 21", time: "4:00 PM" });
  });

  it("renders the other Nov 21 confirmed bookings at their calendar times", () => {
    expect(formatWhen(NOAH, DHAKA).time).toBe("5:00 PM");
    expect(formatWhen(AVA, DHAKA).time).toBe("6:00 PM");
  });

  it("never renders the old company-time value for Amara", () => {
    // The old company-timezone rendering read "10:00 AM" for Amara — a time
    // that appears nowhere on the Nov 21 calendar (3:30 / 4:00 / 5:00 /
    // 6:00 / 7:00 PM Dhaka). The tile must never show it again.
    expect(formatWhen(AMARA, DHAKA).time).not.toBe("10:00 AM");
    // The same instant in a UTC viewer reads 10:00 AM — the rendering
    // follows the viewer, it is not fixed to the company zone.
    expect(formatWhen(AMARA, "UTC").time).toBe("10:00 AM");
  });

  it("renders the cancelled rows at their own calendar times, never as the tile", () => {
    expect(formatWhen(LIAM, DHAKA)).toEqual({ day: "Saturday, November 21", time: "3:30 PM" });
    expect(formatWhen(LUCAS, DHAKA).time).toBe("7:00 PM");
  });

  it("renders a same-day booking in the viewer's local time (the today case)", () => {
    // Sofia Marino, confirmed Nov 20 14:00Z, is the run sheet's 8:00 PM
    // Dhaka row; a next-confirmed pointing at today must render the same way.
    expect(formatWhen(SOFIA, DHAKA)).toEqual({ day: "Friday, November 20", time: "8:00 PM" });
  });

  it("falls back to the browser-local formatters for an unknown viewer zone", () => {
    expect(formatWhen(AMARA, "Not/AZone")).toEqual(formatWhen(AMARA));
  });

  it("is the contract version that carries the viewer-local rule", () => {
    expect(DECISION_DECK_CONTRACT_VERSION).toBe("6.1.0");
  });
});

describe("Next confirmed wiring — source pins", () => {
  it("the KPI calls formatWhen with no company timezone", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("formatWhen(nextConfirmedAt)");
    expect(component).not.toContain("formatWhen(nextConfirmedAt, companyTimezone)");
  });

  it("the summary line takes counts only and the component defines no local formatWhen", () => {
    // Step 2: the KPI strip is gone; the day-summary line renders counts,
    // never times, so it takes no timezone at all. The "Next confirmed"
    // line lives in the run sheet and formats in the viewer's zone.
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("TodayKpiStrip");
    expect(component).not.toContain("TodayBreakdowns");
    expect(component).toContain("DaySummaryLine");
    expect(component).not.toContain("companyTimezone={deck.companyTimezone}");
    expect(component).not.toContain("function formatWhen");
  });

  it("the heading still renders in the company timezone (deliberate boundary)", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("formatCompanyDay(deck.companyTimezone, deck.viewedDay)");
  });

  it("the server's next-confirmed selection is confirmed-only", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain('.eq("status", "confirmed")');
    expect(server).toContain('row.status === "confirmed"');
  });
});
