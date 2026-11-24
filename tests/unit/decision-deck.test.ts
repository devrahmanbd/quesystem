/**
 * Phase 5.1 static audit — the Decision Deck contract (6.1.0, Step 2).
 *
 * Mirrors the Phase 4.1/4.2/4.3 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the contract, the server
 * functions, the deck component, the stylesheet, and TODO.md §5.1 fails the
 * build here. Positive and negative probes are both used — every rule is
 * tested in both directions so a silently relaxed invariant cannot pass.
 *
 * Step 2 (6.1.0): the owner Today screen is a run sheet beside a Needs
 * attention queue — the decision-lead, KPI strip, Tomorrow preview, and
 * content-operations footer are gone, replaced by day navigation, one
 * compact day-summary line, and the attention model. The contract keeps
 * its priorities, momentum helper, refresh band, and wire discipline;
 * the removed copy/kinds/paths surface is audited as ABSENT.
 *
 * 6.1.0 fix-up (F1): selecting a run sheet row opens an appointment detail
 * drawer over the schedule (plan section 4); the row carries its operation
 * version so the drawer can offer only version-checked actions. NIT 1: the
 * day-summary separator moved to ::after on the preceding segment, so a
 * wrapped line never starts with a dangling separator.
 *
 * The suite intentionally never imports the component tree: React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/decision-deck.ts`, which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ATTENTION_ACTION_PATHS,
  ATTENTION_ITEM_KINDS,
  DECISION_DECK_CONTRACT_VERSION,
  DECISION_PRIORITIES,
  DECISION_PRIORITY_ORDER,
  DECISION_QUERY_KEY,
  DECISION_REFRESH_MAX_INTERVAL_MS,
  DECISION_REFRESH_MIN_INTERVAL_MS,
  DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS,
  DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS,
  DRAWER_TRANSITION_LABELS,
  FORBIDDEN_DECISION_METRICS,
  MOMENTUM_SIGNAL_KINDS,
  RUN_SHEET_MAX_ROWS,
  RUN_SHEET_STATUS_LABELS,
  addCompanyDays,
  buildAttentionItems,
  buildDaySummary,
  businessTimezoneSentence,
  companyDayBoundsForDate,
  conflictSummary,
  countDistinctReleasedSlots,
  countDistinctSlotGroups,
  deriveTopDecision,
  drawerActionsFor,
  formatCompanyDay,
  formatCompanyWhen,
  groupReleasedRows,
  isDeckDayEmpty,
  isMetricNameForbidden,
  isTodayInCompanyTimezone,
  isValidAttentionActionPath,
  isValidDayString,
  momentumFrom,
  nextSafeActionFor,
  sortRunSheetChronologically,
  shortBookingReference,
  validateDecisionInput,
  validateDecisionRefreshConfig,
  waitlistWindowTouchesDay,
  waitingDurationLabel,
} from "@/lib/decision-deck";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only user-visible code lines — comments (JSDoc, //) are stripped. */
const codeOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n")
    .toLowerCase();

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */

describe("DECISION_DECK_CONTRACT_VERSION", () => {
  it("declares the 6.1.0 version", () => {
    expect(DECISION_DECK_CONTRACT_VERSION).toBe("6.1.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/decision-deck.ts");
    expect(source).toMatch(/DECISION_DECK_CONTRACT_VERSION\s*=\s*"6\.1\.0"/);
  });

  it("matches the release-readiness registry entry for decisionDeck", () => {
    // Follow-up-2: the 5.1.0 -> 5.2.0 bump was missed in the registry on the
    // first pass; the registry must track the contract constant.
    const registry = read("src/lib/release-readiness.ts");
    expect(registry).toContain(
      `{ id: "decisionDeck", version: "${DECISION_DECK_CONTRACT_VERSION}", section: "5.1" }`,
    );
  });

  it("keeps the Decision Deck under current RG-5 governance without backfilling a historical delivery claim", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Priorities — closed set of three, conflict outranks awaiting, calm last.
 * --------------------------------------------------------------------------- */

describe("decision priorities", () => {
  it("declares exactly the three source-backed priorities", () => {
    expect([...DECISION_PRIORITIES]).toEqual([
      "awaiting-confirmation",
      "capacity-conflict",
      "calm",
    ]);
  });

  it("evaluates conflict before awaiting, and calm only as the residual", () => {
    expect([...DECISION_PRIORITY_ORDER]).toEqual([
      "capacity-conflict",
      "awaiting-confirmation",
      "calm",
    ]);
  });

  it("deriveTopDecision: conflict outranks pending, calm is the residual", () => {
    expect(deriveTopDecision({ awaitingCount: 4, hasConflict: false, isEmpty: false })).toBe(
      "awaiting-confirmation",
    );
    // Conflict wins even when there are also pending bookings.
    expect(deriveTopDecision({ awaitingCount: 4, hasConflict: true, isEmpty: false })).toBe(
      "capacity-conflict",
    );
    expect(deriveTopDecision({ awaitingCount: 0, hasConflict: false, isEmpty: false })).toBe(
      "calm",
    );
  });

  it("deriveTopDecision: an empty schedule cannot await anything", () => {
    expect(deriveTopDecision({ awaitingCount: 3, hasConflict: false, isEmpty: true })).toBe("calm");
    // A conflict flag combined with an empty schedule is a wire contradiction
    // (no confirmed overlap can exist with no confirmed bookings); the
    // contract resolves it conservatively — surface data still says conflict.
    expect(deriveTopDecision({ awaitingCount: 3, hasConflict: true, isEmpty: true })).toBe(
      "capacity-conflict",
    );
  });

  it("deriveTopDecision: non-finite counts degrade to calm rather than asserting", () => {
    expect(deriveTopDecision({ awaitingCount: NaN, hasConflict: false, isEmpty: false })).toBe(
      "calm",
    );
    expect(deriveTopDecision(null as unknown as never)).toBe("calm");
  });

  it("validateDecisionInput rejects wrong shapes", () => {
    expect(validateDecisionInput(null)).toBe(false);
    expect(validateDecisionInput({})).toBe(false);
    expect(validateDecisionInput({ awaitingCount: -1, hasConflict: false, isEmpty: false })).toBe(
      false,
    );
    expect(
      validateDecisionInput({ awaitingCount: Infinity, hasConflict: false, isEmpty: false }),
    ).toBe(false);
    expect(validateDecisionInput({ awaitingCount: 0, hasConflict: "yes", isEmpty: false })).toBe(
      false,
    );
  });

  it("negative probe: the audit must not pass with a fourth invented priority", () => {
    expect(() => {
      expect([...DECISION_PRIORITIES]).toContain("revenue-anomaly");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. Attention model (Step 2) — closed kinds, ordered by urgency, built
 *    from verified counts and rows only. Replaces the 5.x decision kinds:
 *    the Today screen no longer picks one lead decision; it queues the
 *    operational work in urgency order.
 * --------------------------------------------------------------------------- */

describe("attention model", () => {
  const emptyInput = {
    hasConflict: false,
    conflictRows: [],
    awaitingCount: 0,
    oldestPendingAt: null,
    releasedCount: 0,
    releasedRows: [],
    waitingCount: 0,
    waitingRows: [],
  };

  it("declares exactly the five attention kinds in urgency order", () => {
    expect([...ATTENTION_ITEM_KINDS]).toEqual([
      "capacity-conflict",
      "awaiting-confirmation",
      "reminder-failed",
      "released-slots",
      "waitlist-recovery",
    ]);
  });

  it("an empty day builds no items", () => {
    expect(buildAttentionItems(emptyInput, Date.now())).toEqual([]);
  });

  it("orders conflict before awaiting before reminder-failed before released before waitlist", () => {
    const conflictRow = {
      id: "c1",
      customerName: "Priya Nair",
      scheduledAt: "2026-11-21T12:00:00.000Z",
      status: "confirmed" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Staff A",
    };
    const releasedRow = {
      ...conflictRow,
      id: "r1",
      customerName: "Jordan Ellis",
      scheduledAt: "2026-11-21T10:00:00.000Z",
      status: "cancelled" as const,
    };
    const items = buildAttentionItems(
      {
        ...emptyInput,
        hasConflict: true,
        conflictRows: [conflictRow, { ...conflictRow, id: "c2" }],
        awaitingCount: 2,
        oldestPendingAt: "2026-11-20T10:00:00.000Z",
        reminderFailedCount: 1,
        reminderFailedRows: [
          {
            bookingId: "b1",
            scheduledAt: "2026-11-21T10:00:00.000Z",
            customerName: "Jordan Ellis",
            channel: "sms",
            error: null,
          },
        ],
        releasedCount: 1,
        releasedRows: [releasedRow],
        waitingCount: 1,
        waitingRows: [
          {
            id: "w1",
            customerName: "E2E Waiter Five",
            preferredFrom: "2026-11-20T13:30:00.000Z",
            preferredTo: "2026-11-20T14:30:00.000Z",
          },
        ],
      },
      Date.parse("2026-11-21T09:00:00.000Z"),
    );
    expect(items.map((item) => item.kind)).toEqual([
      "capacity-conflict",
      "awaiting-confirmation",
      "reminder-failed",
      "released-slots",
      "waitlist-recovery",
    ]);
  });

  it("every item explains what happened and offers one useful next action", () => {
    const items = buildAttentionItems(
      { ...emptyInput, awaitingCount: 2, oldestPendingAt: "2026-11-20T10:00:00.000Z" },
      Date.parse("2026-11-21T09:00:00.000Z"),
    );
    expect(items).toHaveLength(1);
    const [item] = items;
    expect(item.title.trim().length).toBeGreaterThan(0);
    expect(item.detail.trim().length).toBeGreaterThan(0);
    expect(item.actionLabel.trim().length).toBeGreaterThan(0);
    expect(isValidAttentionActionPath(item.actionPath)).toBe(true);
  });

  it("a conflict item names the overlap through the governed summary", () => {
    const row = {
      id: "c1",
      customerName: "Priya Nair",
      scheduledAt: "2026-11-21T12:00:00.000Z",
      status: "confirmed" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Staff A",
    };
    // The summary names staff + service + time ("Staff A — Consultation
    // 1:00 PM overlaps Consultation 1:00 PM" in the test zone), never a
    // customer name — the overlap is a scheduling fact, not a contact list.
    // Times render in the viewer's zone, so the test pins structure only.
    const summary = conflictSummary([row, { ...row, id: "c2", customerName: "Sam Okafor" }]);
    expect(summary).toContain("Staff A");
    expect(summary).toContain("Consultation");
    expect(summary).toContain("overlaps");
    expect(conflictSummary([])).toBeNull();
    expect(conflictSummary([row])).toBeNull();
  });

  it("a company timezone renders attention times company-local 24-hour (D2)", () => {
    const row = {
      id: "c1",
      customerName: "Priya Nair",
      scheduledAt: "2026-11-21T12:00:00.000Z",
      status: "confirmed" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Staff A",
    };
    // UTC: the same instant the legacy form would render viewer-local 12-hour
    // ("12:00 PM" in a UTC runner, "7:00 AM" in Toronto) is "12:00" for every
    // viewer. America/Toronto proves the zone itself is honoured, not just
    // the 24-hour clock: 12:00Z is 07:00 EST in November.
    expect(conflictSummary([row, { ...row, id: "c2" }], "UTC")).toContain("12:00");
    expect(conflictSummary([row, { ...row, id: "c2" }], "America/Toronto")).toContain("07:00");
    expect(conflictSummary([row, { ...row, id: "c2" }])).not.toContain("12:00 overlaps");
  });

  it("released + waitlist details use the company clock when given", () => {
    const releasedRow = {
      id: "r1",
      customerName: "Jordan Ellis",
      scheduledAt: "2026-11-21T10:00:00.000Z",
      status: "cancelled" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Staff A",
    };
    const items = buildAttentionItems(
      {
        ...emptyInput,
        releasedCount: 1,
        releasedRows: [releasedRow],
        waitingCount: 1,
        waitingRows: [
          {
            id: "w1",
            customerName: "E2E Waiter Five",
            preferredFrom: "2026-11-20T13:30:00.000Z",
            preferredTo: "2026-11-20T14:30:00.000Z",
          },
        ],
        companyTimezone: "UTC",
      },
      Date.parse("2026-11-21T09:00:00.000Z"),
    );
    const released = items.find((item) => item.kind === "released-slots");
    expect(released?.detail).toContain("10:00");
    const waitlist = items.find((item) => item.kind === "waitlist-recovery");
    expect(waitlist?.detail).toContain("Nov 20, 13:30 – 14:30");
  });

  it("businessTimezoneSentence names the zone once, plainly", () => {
    expect(businessTimezoneSentence("UTC")).toBe(
      "All times are shown in the business's local time (UTC).",
    );
    expect(businessTimezoneSentence("America/Toronto")).toBe(
      "All times are shown in the business's local time (America/Toronto).",
    );
    expect(businessTimezoneSentence(null)).toBeNull();
    expect(businessTimezoneSentence("")).toBeNull();
    expect(businessTimezoneSentence("Not/AZone")).toBeNull();
  });

  it("waitingDurationLabel measures the wait in hours, then days", () => {
    expect(
      waitingDurationLabel("2026-11-20T10:00:00.000Z", Date.parse("2026-11-20T11:30:00.000Z")),
    ).toBe("1 hour");
    expect(
      waitingDurationLabel("2026-11-18T10:00:00.000Z", Date.parse("2026-11-21T09:00:00.000Z")),
    ).toBe("2 days");
    expect(waitingDurationLabel("2026-11-20T10:00:00.000Z", Date.parse("2026-11-20T10:30:00.000Z"))).toBe(
      "less than an hour",
    );
    expect(waitingDurationLabel(null, Date.now())).toBeNull();
  });

describe("released slot counting — distinct slots, not cancelled rows", () => {
  const slot = (overrides: {
    scheduledAt: string;
    durationMinutes?: number | null;
    staffKey?: string | null;
  }) => ({
    scheduledAt: overrides.scheduledAt,
    durationMinutes: overrides.durationMinutes ?? 30,
    staffKey: overrides.staffKey ?? "staff-a",
  });

  it("counts one slot for four cancellations of the same slot", () => {
    const cancelled = [
      slot({ scheduledAt: "2026-11-28T09:00:00.000Z" }),
      slot({ scheduledAt: "2026-11-28T09:00:00.000Z" }),
      slot({ scheduledAt: "2026-11-28T09:00:00.000Z" }),
      slot({ scheduledAt: "2026-11-28T09:00:00.000Z" }),
    ];
    expect(countDistinctReleasedSlots(cancelled, [])).toBe(1);
  });

  it("counts two slots for the Nov 27 shape (09:00 x3, 09:30 x1)", () => {
    const cancelled = [
      slot({ scheduledAt: "2026-11-27T09:00:00.000Z" }),
      slot({ scheduledAt: "2026-11-27T09:00:00.000Z" }),
      slot({ scheduledAt: "2026-11-27T09:00:00.000Z" }),
      slot({ scheduledAt: "2026-11-27T09:30:00.000Z" }),
    ];
    expect(countDistinctReleasedSlots(cancelled, [])).toBe(2);
  });

  it("does not count a slot a live booking already refilled", () => {
    const cancelled = [slot({ scheduledAt: "2026-11-28T09:00:00.000Z" })];
    const live = [slot({ scheduledAt: "2026-11-28T09:00:00.000Z" })];
    expect(countDistinctReleasedSlots(cancelled, live)).toBe(0);
    expect(countDistinctReleasedSlots(cancelled, [])).toBe(1);
  });

  it("groups cancelled rows by staff, start, and duration", () => {
    const rows = [
      {
        id: "r1",
        customerName: "Olivia Martin",
        scheduledAt: "2026-11-28T09:00:00.000Z",
        status: "cancelled" as const,
        serviceName: "Consultation",
        durationMinutes: 30,
        staffDisplayName: "Rachel Kim",
      },
      {
        id: "r2",
        customerName: "Sophia Turner",
        scheduledAt: "2026-11-28T09:00:00.000Z",
        status: "cancelled" as const,
        serviceName: "Consultation",
        durationMinutes: 30,
        staffDisplayName: "Rachel Kim",
      },
      {
        id: "r3",
        customerName: "Ethan Wright",
        scheduledAt: "2026-11-28T09:30:00.000Z",
        status: "cancelled" as const,
        serviceName: "Consultation",
        durationMinutes: 30,
        staffDisplayName: "Rachel Kim",
      },
    ];
    const groups = groupReleasedRows(rows);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.rows).toHaveLength(2);
    expect(groups[1]?.rows).toHaveLength(1);
  });

  it("states a grouped release as one slot with its cancellation count", () => {
    const rows = [1, 2, 3, 4].map((n) => ({
      id: `r${n}`,
      customerName: `Customer ${n}`,
      scheduledAt: "2026-11-28T09:00:00.000Z",
      status: "cancelled" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Rachel Kim",
    }));
    const items = buildAttentionItems(
      { ...emptyInput, releasedCount: 1, releasedRows: rows },
      Date.now(),
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("released-slots");
    expect(items[0]?.title).toBe("1 slot released");
    expect(items[0]?.detail).toContain("4 cancellations");
    expect(items[0]?.detail).toContain("open again");
  });
});

  it("a released slot never invents a waitlist offer — the offer is automatic", () => {
    // The released item names what happened (who cancelled, slot open
    // again). The automatic offer is stated on the WAITLIST item: freed
    // slots are offered automatically and held 15 minutes, so the owner is
    // never left wondering whether an offer went out — and there is no
    // owner "Offer to waitlist" button because no such action exists.
    const releasedRow = {
      id: "r1",
      customerName: "Jordan Ellis",
      scheduledAt: "2026-11-21T10:00:00.000Z",
      status: "cancelled" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Staff A",
    };
    const items = buildAttentionItems(
      {
        ...emptyInput,
        releasedCount: 1,
        releasedRows: [releasedRow],
        waitingCount: 1,
        waitingRows: [
          {
            id: "w1",
            customerName: "E2E Waiter Five",
            preferredFrom: "2026-11-20T13:30:00.000Z",
            preferredTo: "2026-11-20T14:30:00.000Z",
          },
        ],
      },
      Date.now(),
    );
    expect(items).toHaveLength(2);
    const [released, waitlist] = items;
    expect(released.kind).toBe("released-slots");
    expect(released.detail).toContain("cancelled");
    expect(released.detail).toContain("open again");
    expect(waitlist.kind).toBe("waitlist-recovery");
    expect(waitlist.detail).toContain("automatically");
    expect(waitlist.detail).toContain("15 minutes");
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("Offer to waitlist");
  });

  it("no payment-exception item exists — bookings carries no payment status", () => {
    // codeOnly: the component docstring documents the absence in prose;
    // the rendered code paths must carry no such item.
    const component = codeOnly(read("src/components/decision-deck.tsx"));
    expect(component).not.toContain("payment-exception");
    expect(component).not.toContain("payment exception");
    expect([...ATTENTION_ITEM_KINDS]).not.toContain("payment-exception");
  });

  it("negative probe: the audit must not pass with a fifth invented kind", () => {
    expect(() => {
      expect([...ATTENTION_ITEM_KINDS]).toContain("revenue-anomaly");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 4. Sanctioned routes (Step 2) — the attention queue links only to the
 *    bookings page and the calendar. No invented destinations.
 * --------------------------------------------------------------------------- */

describe("sanctioned routes", () => {
  it("declares exactly the two governed destinations", () => {
    expect([...ATTENTION_ACTION_PATHS]).toEqual(["/dashboard/bookings", "/dashboard/calendar"]);
  });

  it("rejects anything outside the closed set", () => {
    expect(isValidAttentionActionPath("/dashboard/bookings")).toBe(true);
    expect(isValidAttentionActionPath("/dashboard/calendar")).toBe(true);
    expect(isValidAttentionActionPath("/dashboard/services")).toBe(false);
    expect(isValidAttentionActionPath("/dashboard/content")).toBe(false);
    expect(isValidAttentionActionPath("/admin/ledger")).toBe(false);
    expect(isValidAttentionActionPath("https://phishing.example")).toBe(false);
  });

  it("the deck component renders its attention actions through the contract model", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("buildAttentionItems");
    expect(component).toContain("actionPath");
  });

  it("every rendered action link lands on a route file", () => {
    const routeFor = (path: string): string =>
      path === "/dashboard/bookings"
        ? "src/routes/_authenticated/dashboard.bookings.tsx"
        : "src/routes/_authenticated/dashboard.calendar.tsx";
    for (const path of ATTENTION_ACTION_PATHS) {
      expect(() => read(routeFor(path))).not.toThrow();
    }
  });
});

/* ---------------------------------------------------------------------------
 * 5. Vanity-metric exclusion — the deck never claims revenue or growth.
 * --------------------------------------------------------------------------- */

describe("vanity-metric exclusion", () => {
  it("pins the forbidden metric classes", () => {
    expect(FORBIDDEN_DECISION_METRICS).toContain("revenue");
    expect(FORBIDDEN_DECISION_METRICS).toContain("growth");
    expect(FORBIDDEN_DECISION_METRICS).toContain("rating");
    expect(FORBIDDEN_DECISION_METRICS).toContain("income");
    expect(FORBIDDEN_DECISION_METRICS).toContain("profit");
  });

  it("every forbidden token trips the guard", () => {
    for (const metric of FORBIDDEN_DECISION_METRICS) {
      expect(isMetricNameForbidden(metric)).toBe(true);
      expect(isMetricNameForbidden(metric.toUpperCase())).toBe(true);
    }
    expect(isMetricNameForbidden("Bookings")).toBe(false);
  });

  it("the deck component source contains no forbidden metric on code lines", () => {
    const component = codeOnly(read("src/components/decision-deck.tsx"));
    for (const metric of FORBIDDEN_DECISION_METRICS) {
      expect(component).not.toContain(metric);
    }
  });

  it("negative probe: a stat tile claiming revenue must fail the guard", () => {
    expect(() => {
      expect(isMetricNameForbidden("revenue")).toBe(false);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 6. Run sheet — chronological, identity-free, bounded.
 * --------------------------------------------------------------------------- */

describe("run sheet", () => {
  it("caps the sheet at the governed maximum", () => {
    expect(RUN_SHEET_MAX_ROWS).toBe(10);
  });

  it("sorts chronologically and handles unparseable timestamps", () => {
    const rows = [
      {
        id: "b",
        customerName: "Priya Nair",
        scheduledAt: "2026-08-16T12:00:00Z",
        status: "confirmed",
        serviceName: null,
        durationMinutes: null,
        staffDisplayName: null,
      },
      {
        id: "a",
        customerName: null,
        scheduledAt: "2026-08-15T09:00:00Z",
        status: "pending",
        serviceName: null,
        durationMinutes: null,
        staffDisplayName: null,
      },
    ] as const;
    const sorted = sortRunSheetChronologically([...rows]);
    expect(sorted[0].id).toBe("a");
    expect(sorted[1].id).toBe("b");
  });

  it("every status has a pinned, judgment-free label", () => {
    expect(RUN_SHEET_STATUS_LABELS.pending).toBe("Needs confirmation");
    expect(RUN_SHEET_STATUS_LABELS.confirmed).toBe("Confirmed");
    expect(RUN_SHEET_STATUS_LABELS.completed).toBe("Completed");
  });

  it("the server run-sheet query is day-scoped to the viewed company day, not from now−1h", () => {
    // Regression: the run sheet selected from now−1h onward, so this
    // morning's bookings vanished once the hour passed while tomorrow's
    // bookings showed under today's heading. Today is one calendar day in
    // the company timezone (companyDayBoundsForDate); past rows render as
    // done. Step 2: the viewed day comes from the day parameter, so the
    // server resolves the bounds for that date, never a rolling window.
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("companyDayBoundsForDate");
    expect(server).toContain("day.startIso");
    expect(server).toContain("day.endIso");
    expect(server).not.toContain("Date.now() - 60 * 60 * 1000");
  });

  it("the server run-sheet query selects the customer name only — no other customer contact field", () => {
    // Follow-up-2: the run sheet names its real customer (owner surface;
    // the bookings page and the calendar day panel already show the name),
    // but email, phone, notes, and question answers stay off the wire.
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("customer_name");
    expect(server).not.toContain("customer_email");
    expect(server).not.toContain("customer_phone");
    expect(server).not.toContain("question_answers");
  });

  it("the server run-sheet query embeds staff from the real staff_members table", () => {
    // Regression: the query embedded `staff:staff(...)` but no `staff`
    // table exists — bookings.staff_id references staff_members, so
    // PostgREST rejected the whole run-sheet query (PGRST200), the deck
    // rendered "0 schedule rows" with the partial banner, while the
    // join-free counts still showed the upcoming bookings. The sibling
    // workline and bookings queries already use staff_members.
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("staff:staff_members(display_name)");
    expect(server).not.toContain("staff:staff(display_name)");
  });

  it("the run sheet renders the booking's real customer name plus its short reference", () => {
    // Follow-up-2: rows are name-carrying — the title is the real customer
    // name (never fabricated; "Customer booking" only when the booking has
    // no name). Follow-up-5 iteration 2: the muted line leads with service
    // . duration . staff and the short reference trails in its own muted
    // span — the same first-6 form the bookings page shows, never leading.
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain('{row.customerName || "Customer booking"}');
    expect(component).toContain("shortBookingReference(row.id)");
    expect(component).toContain("workspace-run-sheet-row__ref");
    // shortBookingReference already carries the "#" — the span must not
    // add a second one (v1 of this iteration rendered "##f3dedd").
    expect(component).not.toContain("#{shortBookingReference(row.id)}");
    const partsStart = component.indexOf("const metaParts = [");
    expect(partsStart).toBeGreaterThan(-1);
    const refIdx = component.indexOf("shortBookingReference(row.id)", partsStart);
    expect(component.indexOf("row.serviceName", partsStart)).toBeLessThan(refIdx);
    const wire = read("src/lib/decision-deck.functions.ts");
    expect(wire.slice(wire.indexOf("runSheet"))).toContain("customer_name");
  });
});

/* ---------------------------------------------------------------------------
 * 6a. Fix-up 6.1.0 — appointment detail drawer (F1) + summary separator (NIT 1).
 * --------------------------------------------------------------------------- */

describe("appointment detail drawer (6.1.0)", () => {
  const baseDrawerRow = {
    id: "b1",
    customerName: "Priya Nair",
    scheduledAt: "2026-11-28T09:00:00.000Z",
    status: "pending" as const,
    serviceName: "Consultation",
    durationMinutes: 30,
    staffDisplayName: "Staff A",
    operationVersion: 1,
  };

  it("a pending row offers confirm plus the reason-required cancel when permitted", () => {
    expect(drawerActionsFor(baseDrawerRow, true)).toEqual([
      { kind: "transition", to: "confirmed", label: "Confirm booking" },
      { kind: "cancel", label: "Cancel booking" },
    ]);
  });

  it("a pending row offers confirm only when the operator may not cancel", () => {
    expect(drawerActionsFor(baseDrawerRow, false)).toEqual([
      { kind: "transition", to: "confirmed", label: "Confirm booking" },
    ]);
  });

  it("a confirmed row offers complete and no-show plus cancel when permitted", () => {
    expect(
      drawerActionsFor({ ...baseDrawerRow, status: "confirmed" }, true),
    ).toEqual([
      { kind: "transition", to: "completed", label: "Mark completed" },
      { kind: "transition", to: "no_show", label: "Mark no show" },
      { kind: "cancel", label: "Cancel booking" },
    ]);
  });

  it("a confirmed row offers complete and no-show only when the operator may not cancel", () => {
    expect(
      drawerActionsFor({ ...baseDrawerRow, status: "confirmed" }, false),
    ).toEqual([
      { kind: "transition", to: "completed", label: "Mark completed" },
      { kind: "transition", to: "no_show", label: "Mark no show" },
    ]);
  });

  it("settled rows offer nothing \u2014 there is no governed transition out of them", () => {
    for (const status of ["completed", "cancelled", "no_show"] as const) {
      expect(drawerActionsFor({ ...baseDrawerRow, status }, true)).toEqual([]);
    }
  });

  it("a row without an operation version offers nothing \u2014 fail closed, never a guessed version", () => {
    expect(
      drawerActionsFor({ ...baseDrawerRow, operationVersion: null }, true),
    ).toEqual([]);
    expect(
      drawerActionsFor(
        { ...baseDrawerRow, status: "confirmed", operationVersion: null },
        true,
      ),
    ).toEqual([]);
  });

  it("pins the drawer transition labels", () => {
    expect(DRAWER_TRANSITION_LABELS.confirmed).toBe("Confirm booking");
    expect(DRAWER_TRANSITION_LABELS.completed).toBe("Mark completed");
    expect(DRAWER_TRANSITION_LABELS.no_show).toBe("Mark no show");
    expect(DRAWER_TRANSITION_LABELS.pending).toBeNull();
    expect(DRAWER_TRANSITION_LABELS.cancelled).toBeNull();
  });

  it("the server selects the operation version for every run-sheet row shape", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    // Run sheet + cancelled rows share one select form (staff_id rides
    // along for the released-slot group key); the conflict probe carries
    // staff_id before status instead of after it.
    expect(
      (server.match(/status, staff_id, operation_version, service:services/g) ?? []).length,
    ).toBe(2);
    expect(
      (server.match(/staff_id, operation_version, service:services/g) ?? []).length,
    ).toBe(3);
    // Each of the three shaping sites maps it onto the row.
    expect((server.match(/operationVersion:/g) ?? []).length).toBe(3);
  });

  it("the local visual fixture rows carry an operation version", () => {
    const fixture = read("src/lib/local-visual-dashboard-fixture.ts");
    expect((fixture.match(/operationVersion: 1/g) ?? []).length).toBe(3);
  });

  it("selecting a schedule block opens the detail drawer over the schedule", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("AppointmentDetailDrawer");
    // Step 3: the run-sheet list is superseded by the time-based schedule;
    // selecting a block (or a Workline event) opens the same drawer.
    expect(component).toContain("<TodaySchedule");
    expect(component).toContain("onSelectBlock={openScheduleBlock}");
    expect(component).toContain("row={selectedRow}");
    // The drawer is a Radix Sheet over the schedule, not a navigation.
    expect(component).toContain('from "@/components/ui/sheet"');
    expect(component).toContain("<SheetContent");
    expect(component).toContain("SheetClose");
  });

  it("Review booking is a real button opening the same drawer, not decorative text", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain(
      '<span className="workspace-run-sheet-row__action">',
    );
    expect(component).toContain('className="workspace-run-sheet-row__action"');
    expect(component).toContain("{!isDone && safeAction !== null && (");
    // The button stops propagation so the row handler does not fire twice.
    expect(component).toContain("event.stopPropagation();");
  });

  it("the drawer wires the real operator commands and refreshes the deck after one", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("transitionBookingForOperator");
    expect(component).toContain("cancelBookingForAuthorizedOperator");
    expect(component).toContain("drawerActionsFor(row, canCancel)");
    expect(component).toContain(
      "invalidateQueries({ queryKey: [DECISION_QUERY_KEY] })",
    );
  });

  it("cancelling from the drawer requires a reason, as on the bookings page", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("Cancel this appointment?");
    expect(component).toContain('id="drawer-cancellation-reason"');
    expect(component).toContain("!cancelReason.trim()");
    expect(component).toContain(
      "It does not notify the customer, change a calendar, or trigger a",
    );
  });

  it("the day-summary separator trails the preceding segment, never leading a wrapped line", () => {
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toContain(
      ".today-summary-line__segment:not(:last-child)::after",
    );
    expect(css).not.toContain("+ .today-summary-line__segment::before");
    // The old comment claimed the ::before separator could never dangle;
    // the fix-up corrects that claim where it was written.
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("so it can never dangle at a line break");
  });
});


/* ---------------------------------------------------------------------------
 * 6b. Follow-up-2 — name-carrying rows, done as a state, no freshness pill.
 * --------------------------------------------------------------------------- */

describe("follow-up-2 today rows", () => {
  it("shortBookingReference is the first 6 of the booking id, the bookings-page form", () => {
    expect(shortBookingReference("f3dedd7a-1234-5678-9abc-def012345678")).toBe("#f3dedd");
    expect(shortBookingReference("80b1fd56")).toBe("#80b1fd");
  });

  it("a past done row carries no action control — done is a state, not a button", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain('{isDone ? "Done"');
    // The action slot renders only for rows that are not done AND have a
    // real action (follow-up-6: confirmed rows carry no "On track" label).
    expect(component).toContain("{!isDone && safeAction !== null && (");
  });

  it("the Today header carries no 'Updated' freshness pill", () => {
    // Follow-up-2: the pill showed the server generation stamp as "Data
    // refreshed at …" — a fetch stamp, not a data-freshness claim. Removed
    // rather than relabelled; the header is title + date only.
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("ws-updated-pill");
    expect(component).not.toContain("Data refreshed at");
    expect(component).not.toContain("updatedTimeFormatter");
  });
});

/* ---------------------------------------------------------------------------
 * 7. Momentum signals — source-backed, count-based, after the decision.
 * --------------------------------------------------------------------------- */

describe("momentum signals", () => {
  it("declares exactly the two sanctioned signal kinds", () => {
    expect([...MOMENTUM_SIGNAL_KINDS]).toEqual(["confirmed-next", "queue-momentum"]);
  });

  it("momentumFrom derives signals from the verified counts only", () => {
    const signals = momentumFrom({
      upcomingCount: 3,
      nextConfirmedAt: "2026-08-15T09:00:00Z",
    });
    const kinds = signals.map((s) => s.kind);
    expect(kinds).toContain("confirmed-next");
    expect(kinds).toContain("queue-momentum");
    // No signal carries anything but a caption and a governed tone.
    for (const signal of signals) {
      expect(Object.keys(signal)).toEqual(["kind", "caption", "tone"]);
      expect(signal.tone).not.toBe("coral");
    }
  });

  it("momentumFrom: an absent next confirmation renders only the queue signal", () => {
    const signals = momentumFrom({ upcomingCount: 2, nextConfirmedAt: null });
    expect(signals.map((s) => s.kind)).toEqual(["queue-momentum"]);
  });

  it("negative probe: a revenue signal must never enter the momentum line", () => {
    expect(() => {
      expect([...MOMENTUM_SIGNAL_KINDS]).toContain("revenue-growth");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 8. Refresh policy — bounded, reusing the workspace floor.
 * --------------------------------------------------------------------------- */

describe("refresh policy", () => {
  it("pins the 30/90-second band", () => {
    expect(DECISION_REFRESH_MIN_INTERVAL_MS).toBe(30_000);
    expect(DECISION_REFRESH_MAX_INTERVAL_MS).toBe(90_000);
  });

  it("validateDecisionRefreshConfig: the deck's runtime config is inside the band", () => {
    const config = { staleTimeMs: 30_000, refetchIntervalMs: 60_000 };
    expect(validateDecisionRefreshConfig(config)).toBe(true);
  });

  it("validateDecisionRefreshConfig rejects configs under the floor or over the ceiling", () => {
    expect(validateDecisionRefreshConfig({ refetchIntervalMs: 20_000 })).toBe(false);
    expect(validateDecisionRefreshConfig({ refetchIntervalMs: 120_000 })).toBe(false);
    expect(validateDecisionRefreshConfig({ staleTimeMs: 15_000 })).toBe(false);
    expect(validateDecisionRefreshConfig({ refetchIntervalMs: Infinity })).toBe(false);
    expect(validateDecisionRefreshConfig(null as never)).toBe(false);
  });

  it("the deck component pins the refresh band through the validator", () => {
    const source = read("src/components/decision-deck.tsx");
    // Stale time resolves through the contract floor (30s literal on the
    // constant, not a local number), and the refetch interval resolves
    // through the validator — the component never carries local literals.
    expect(source).toContain("DECISION_REFRESH_MIN_INTERVAL_MS");
    expect(source).toContain("validateDecisionRefreshConfig");
  });

  it("negative probe: a 20-second refetch must fail the validator", () => {
    expect(() => {
      expect(validateDecisionRefreshConfig({ refetchIntervalMs: 20_000 })).toBe(true);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 9. Content-free wire — counts, labels, stamps. Never customer content.
 * --------------------------------------------------------------------------- */

describe("content-free wire", () => {
  it("pins the allowed and forbidden wire payload fields", () => {
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("priority");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("awaitingCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("runSheet");
    // Follow-up: the heading date renders in the company timezone and the
    // conflict banner names the bookings it flags, so both ride the wire.
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("companyTimezone");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("conflictRows");
    // Step 2: the viewed day, the day-scoped summary counts, the released
    // rows, and the waiting waitlist rows ride the wire; the Tomorrow KPI
    // and its rows are gone with the KPI strip.
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("companySlug");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("viewedDay");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("isToday");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("appointmentsCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("releasedCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("cancelledRows");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("waitingCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("waitingRows");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("oldestPendingAt");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("hasAnyBookings");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).not.toContain("tomorrowCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).not.toContain("tomorrowRows");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).not.toContain("tomorrowFailed");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).not.toContain("upcomingCount");
    // Follow-up-2: the customer NAME rides the run-sheet rows (owner
    // surface), so it is no longer forbidden; email, phone, notes, and
    // question answers stay forbidden.
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).not.toContain("customer_name");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_email");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_phone");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("notes");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("question_answers");
  });

  it("the server payload never mentions a forbidden field", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    for (const field of DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS) {
      expect(server).not.toContain(field);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 10. Server functions — rate limiting, resilience, logs.
 * --------------------------------------------------------------------------- */

describe("server functions", () => {
  const serverSource = () => read("src/lib/decision-deck.functions.ts");

  it("declares the governed endpoint", () => {
    const source = serverSource();
    expect(source).toContain("getOwnerDecisionDeck");
  });

  it("rate-limits the deck through the decision bucket", () => {
    const source = serverSource();
    expect(source).toContain("workspace.decision");
    expect(source).toContain("checkWorkspaceBucket");
  });

  it("wraps every proof query in the resilience layer", () => {
    const source = serverSource();
    const occurrences = (source.match(/resilientWorkspaceCall\(/g) ?? []).length;
    expect(occurrences).toBeGreaterThanOrEqual(2);
    expect(source).toContain("logWorkspaceFailure");
    expect(source).toContain("recordWorkspaceDiagnostic");
  });

  it("classifies failures instead of swallowing them", () => {
    const source = serverSource();
    expect(source).toContain("classifySupabaseError");
    expect(source).toContain("maxAttempts");
  });

  it("the capacity-conflict probe checks genuine same-staff window overlap, not a count in a rolling window", () => {
    const source = serverSource();
    // The conflict proof joins against confirmed bookings only — a confirmed
    // overlap is a real scheduling problem; a pending one is not evidence
    // yet, and a cancelled booking never reaches the check.
    expect(source).toContain(`eq("status", "confirmed")`);
    // Regression: the old probe counted any two confirmed bookings inside
    // a rolling OVERLAP_WINDOW_MS — two adjacent 30-minute slots, or
    // tomorrow's bookings, counted as a conflict. The probe is now
    // day-scoped to the company day and reasons about real windows through
    // the pure helper (same staff, intersecting [start, start+duration)).
    expect(source).toContain("findOverlappingCandidates");
    expect(source).toContain("day.startIso");
    expect(source).not.toContain("OVERLAP_WINDOW_MS");
  });

  it("the conflict proof treats a single booking as 'no conflict'", () => {
    const source = serverSource();
    // The probe reads > 1 involved rows: one confirmed row in the window is
    // not a conflict — capacity-conflict requires at least two overlapping
    // confirmed rows (a single row can never overlap itself).
    expect(source).toMatch(/> ?1/);
  });
});

/* ---------------------------------------------------------------------------
 * 11. Registry wiring — bucket, diagnostics, telemetry.
 * --------------------------------------------------------------------------- */

describe("registry wiring", () => {
  it("registers the decision bucket", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");
    expect(buckets).toContain("workspace.decision");
    const match = buckets.match(
      /"workspace\.decision"[^}]*?limit:\s*(\d+)[\s\S]*?windowSec:\s*(\d+)/,
    );
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBeGreaterThan(0);
    expect(Number.isFinite(Number(match![2]))).toBe(true);
  });

  it("exposes the decision deck to the diagnostic window", () => {
    const diagnostics = read("src/lib/workspace-diagnostics.server.ts");
    expect(diagnostics).toContain("decision-deck");
    expect(diagnostics).toContain("getOwnerDecisionDeck");
  });

  it("exposes the decision deck to the bounded health telemetry", () => {
    const health = read("src/lib/workspace-health.functions.ts");
    expect(health).toContain("getOwnerDecisionDeck");
  });
});

/* ---------------------------------------------------------------------------
 * 12. Cross-file wiring — dashboard, component, CSS, TODO.
 * --------------------------------------------------------------------------- */

describe("cross-file wiring", () => {
  it("the dashboard leads with the Decision Deck for owners", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).toContain("DecisionDeck");
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("DECISION_QUERY_KEY");
    // The deck owns one query, registered under the governed key and the
    // selected day — navigating days refetches under a distinct key.
    expect(component).toContain("queryKey: [DECISION_QUERY_KEY, selectedDay");
  });

  it("the deck component observes its own failures through the health contract", () => {
    const component = read("src/components/decision-deck.tsx");
    // The deck query lives inside the component, so its failures are observed
    // there via the governed endpoint name — never a guessed label.
    expect(component).toContain("observeFailure");
    expect(component).toContain("getOwnerDecisionDeck");
  });

  it("keeps the Workline out of the header and the decision widget (Phase C)", () => {
    // The strip left the header entirely: status lives in a status card
    // inside the page content, and the Workline itself still renders only
    // inside the staff flow view's content. Neither the shell nor the deck
    // mounts it — the deck must not duplicate it either.
    const component = read("src/components/decision-deck.tsx");
    const shell = read("src/components/team-shell.tsx");
    const flowView = read("src/components/staff-flow-view.tsx");
    expect(component).not.toContain("LiveWorkline");
    expect(shell).not.toContain("LiveWorkline");
    expect(flowView).toContain("LiveWorkline");
    // The deck never demotes the deck into the legacy pulse-card grid.
    expect(component).not.toContain("OwnerWorkspaceHome");
  });

  it("the stylesheet carries the deck surface classes", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".workspace-deck-root {");
    expect(css).toContain(".workspace-decision {");
    expect(css).toContain(".workspace-decision__icon {");
    expect(css).toContain(".workspace-run-sheet-row {");
    expect(css).toContain(".workspace-deck__momentum {");
  });

  it("uses the current RG-5 ledger instead of asserting historical §5.1 completion", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("Classify and reconcile the full-suite static-contract drift");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });

  it("negative probe: the deck must never render a legacy pulse-card widget", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(() => {
      expect(component).toContain("PulseMetric");
    }).toThrow();
  });

  it("the old owner home is no longer the dashboard lead", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).not.toContain("<OwnerWorkspaceHome");
  });
});


describe("source-of-truth release evidence", () => {
  it("ships the Phase 5.1 source-of-truth document with the current contract version", () => {
    const document = read("docs/decision-deck-source-of-truth.md");
    expect(document).toContain("Recovery Plan Phase 5.1");
    expect(document).toContain(`DECISION_DECK_CONTRACT_VERSION = \"${DECISION_DECK_CONTRACT_VERSION}\"`);
    expect(document).toContain("run sheet + attention queue");
    expect(document).toContain("name-carrying run sheet");
  });

  it("documents every closed priority and sanctioned destination", () => {
    const document = read("docs/decision-deck-source-of-truth.md");
    for (const priority of DECISION_PRIORITIES) expect(document).toContain(`\`${priority}\``);
    for (const path of ATTENTION_ACTION_PATHS) expect(document).toContain(`\`${path}\``);
    expect(document).toContain("unanswered customer inquiries");
    expect(document).toContain("payment exceptions");
  });

  it("documents operational safeguards rather than presenting the deck as a visual-only mock", () => {
    const document = read("docs/decision-deck-source-of-truth.md");
    expect(document).toContain("workspace.decision");
    expect(document).toContain("resilientWorkspaceCall");
    expect(document).toContain("logWorkspaceFailure");
    expect(document).toContain("thirty-to-ninety-second refresh band");
    // Follow-up-2: customer names now ride the run-sheet rows, so the
    // prohibition names the fields that stay off the wire.
    expect(document).toContain("Email addresses, phone numbers, notes, question answers");
  });
});

/* ---------------------------------------------------------------------------
 * 13. Step 2 — day navigation. The Tomorrow KPI is gone; the viewed day is
 *    a parameter, resolved server-side in the company timezone.
 * --------------------------------------------------------------------------- */

describe("day navigation (step 2)", () => {
  it("validates day strings strictly — YYYY-MM-DD, real calendar dates only", () => {
    expect(isValidDayString("2026-11-21")).toBe(true);
    expect(isValidDayString("2026-02-29")).toBe(false);
    expect(isValidDayString("2024-02-29")).toBe(true);
    expect(isValidDayString("2026-13-01")).toBe(false);
    expect(isValidDayString("2026-11-32")).toBe(false);
    expect(isValidDayString("2026-11-2")).toBe(false);
    expect(isValidDayString("2026/11/21")).toBe(false);
    expect(isValidDayString("")).toBe(false);
    expect(isValidDayString("2026-11-21T00:00:00Z")).toBe(false);
  });

  it("companyDayBoundsForDate resolves the viewed day in the company timezone", () => {
    // UTC company: the day is the UTC calendar day.
    const utc = companyDayBoundsForDate("UTC", "2026-11-21");
    expect(utc.startIso).toBe("2026-11-21T00:00:00.000Z");
    expect(utc.endIso).toBe("2026-11-22T00:00:00.000Z");
    // America/Toronto in November is UTC-5: the company day starts at 05:00Z.
    const toronto = companyDayBoundsForDate("America/Toronto", "2026-11-21");
    expect(toronto.startIso).toBe("2026-11-21T05:00:00.000Z");
    expect(toronto.endIso).toBe("2026-11-22T05:00:00.000Z");
    // Invalid inputs fall back to the current company day, never throw.
    const fallback = companyDayBoundsForDate("UTC", "not-a-day");
    expect(fallback.timezone).toBe("UTC");
    expect(Date.parse(fallback.startIso)).toBeLessThan(Date.parse(fallback.endIso));
  });

  it("addCompanyDays steps whole calendar days across month boundaries", () => {
    expect(addCompanyDays("2026-11-21", 1)).toBe("2026-11-22");
    expect(addCompanyDays("2026-11-21", -1)).toBe("2026-11-20");
    expect(addCompanyDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addCompanyDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCompanyDays("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("isTodayInCompanyTimezone compares in the company timezone, not the viewer's", () => {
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
    expect(
      isTodayInCompanyTimezone("UTC", "2026-11-21", new Date("2026-11-21T12:00:00.000Z")),
    ).toBe(true);
  });

  it("formatCompanyDay renders the viewed day for the header", () => {
    expect(formatCompanyDay("UTC", "2026-11-21")).toBe("Saturday, November 21, 2026");
    expect(formatCompanyDay("UTC", "2026-11-22")).toBe("Sunday, November 22, 2026");
  });

  it("formatCompanyWhen renders the appointment in the company clock (D2)", () => {
    // Mara Haddad, Nov 28 14:00 UTC: the schedule axis reads 14:00, so
    // the drawer must read the same 24-hour wall time — not a viewer-local 3:00 PM.
    expect(formatCompanyWhen("2026-11-28T14:00:00.000Z", "UTC")).toEqual({
      day: "Saturday, November 28",
      time: "14:00",
      timezone: "UTC",
    });
    // A named zone shifts the wall time; the returned zone names itself.
    expect(formatCompanyWhen("2026-11-28T14:00:00.000Z", "Asia/Dhaka").time).toBe("20:00");
    expect(formatCompanyWhen("2026-11-28T14:00:00.000Z", "Asia/Dhaka").timezone).toBe(
      "Asia/Dhaka",
    );
    // Unknown zone falls back to UTC, never to the viewer's zone.
    expect(formatCompanyWhen("2026-11-28T14:00:00.000Z", "Not/AZone").timezone).toBe("UTC");
    expect(formatCompanyWhen("2026-11-28T14:00:00.000Z", null).timezone).toBe("UTC");
    // Unparseable input renders as dashes, never throws mid-drawer.
    expect(formatCompanyWhen("not-a-date", "UTC")).toEqual({
      day: "—",
      time: "—",
      timezone: "UTC",
    });
  });

  it("the drawer renders company-local times without a technical zone label (D2 revised)", () => {
    // D2 still holds for the clock itself: drawer times are company-local
    // (formatCompanyWhen, companyTimezone). The zone code is no longer
    // printed — times are the business's local time, stated in natural
    // language, never as a "Times in UTC" annotation.
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("formatCompanyWhen");
    expect(component).toContain("companyTimezone");
    expect(component).not.toContain("Times in");
    expect(component).not.toContain("whenTimezone");
  });

  it("the server accepts the day parameter and resolves the viewed day", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("CompanyLocalDateSchema");
    expect(server).toContain("companyDayBoundsForDate");
    expect(server).toContain("viewedDay");
    expect(server).toContain("isToday");
    // The next-confirmed shortcut applies to today only; other days query
    // from now so the empty-day line can name the next booking. The ternary
    // spans two lines in source, so the pin is the assignment head.
    expect(server).toContain("const nextTodayRow = isToday");
  });

  it("the deck component renders date navigation and the single primary action", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain('aria-label="Previous day"');
    expect(component).toContain('aria-label="Next day"');
    expect(component).toContain("addCompanyDays(viewedDay, -1)");
    expect(component).toContain("addCompanyDays(viewedDay, 1)");
    expect(component).toContain("formatCompanyDay");
    // The "Today" button returns from another day; it never renders while
    // already viewing today.
    expect(component).toContain("!isToday && (");
    expect(component).toContain('<h1>{deck && !deck.isToday ? "Day schedule" : "Today"}</h1>');
    expect(component).toContain("New booking");
    expect(component).toContain('to="/u/$slug/book"');
    expect(component).toContain('data-cluster-member="primary-action"');
  });

  it("groups the calendar by the company day, never the viewer's local day", () => {
    const calendar = codeOnly(read("src/components/workspace-calendar.tsx"));
    expect(calendar).toContain("companydaykey");
    expect(calendar).toContain("groupbookingsbydayintimezone");
    expect(calendar).toContain("getmycompanytimezone");
    const lib = codeOnly(read("src/lib/workspace-calendar.ts"));
    expect(lib).toContain("groupbookingsbydayintimezone");
  });
});

/* ---------------------------------------------------------------------------
 * 14. Step 2 — Today composition: one header, one summary line, schedule
 *    beside the attention queue. The KPI strip, decision lead, breakdowns,
 *    daily actions, Tomorrow preview, and content-operations footer are
 *    gone — audited as absent, not merely unrendered.
 * --------------------------------------------------------------------------- */

describe("step 2 today composition", () => {
  it("renders no KPI strip, decision lead, breakdowns, daily actions, or Tomorrow preview", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("TodayKpiStrip");
    expect(component).not.toContain("ws-kpi-strip");
    expect(component).not.toContain("DecisionLead");
    expect(component).not.toContain("workspace-decision--calm");
    expect(component).not.toContain("workspace-decision--alert");
    expect(component).not.toContain("TodayBreakdowns");
    expect(component).not.toContain("panel.entries.length > 1");
    expect(component).not.toContain("DailyActions");
    expect(component).not.toContain("TomorrowPreview");
    expect(component).not.toContain("workspace-tomorrow-preview");
    expect(component).not.toContain("DECISION_COPY");
    expect(component).not.toContain("decisionKindFor");
    expect(component).not.toContain("leadCopy");
  });

  it("renders no content-operations footer — Today exposes no CMS surface", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("ContentOperationsEntry");
    expect(component).not.toContain("workspace-content-entry");
    expect(component).not.toContain("Open content");
    expect(component).not.toContain("/dashboard/content");
    // The wire carries no content field to render, so nothing can be invented.
    for (const field of DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS) {
      expect(field).not.toMatch(/content|post|page|form/i);
    }
  });

  it("the summary line is one compact line of real day-scoped counts", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("today-summary-line");
    expect(component).toContain("buildDaySummary");
    expect(component).toContain("today-summary-line__count");
    // Every segment links to the bookings page, where all three sets are
    // visible through the status filter — no dead counts.
    const segments = buildDaySummary({ appointmentsCount: 6, awaitingCount: 2, releasedCount: 4 });
    expect(segments).toHaveLength(3);
    expect(segments.map((segment) => segment.count)).toEqual([6, 2, 4]);
    expect(segments.map((segment) => segment.label)).toEqual([
      "appointments",
      "awaiting confirmation",
      "open opportunities",
    ]);
    for (const segment of segments) {
      expect(segment.actionPath).toBe("/dashboard/bookings");
    }
    // Zero counts render as 0, never hidden and never approximated.
    expect(
      buildDaySummary({ appointmentsCount: 0, awaitingCount: 0, releasedCount: 0 }).map(
        (segment) => segment.count,
      ),
    ).toEqual([0, 0, 0]);
  });

  it("the summary line lays out as flex items with a pseudo-element separator", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const start = css.indexOf(".que-workspace .today-summary-line {");
    expect(start).toBeGreaterThan(-1);
    const rule = css.slice(start, css.indexOf("}", start));
    expect(rule).toContain("display: flex");
    expect(rule).toContain("flex-wrap: wrap");
    expect(rule).toContain("column-gap: 0.75rem");
    // 6.1.0 (NIT 1): the separator is ::after on the preceding segment,
    // so it travels with the segment it follows and can never open a
    // wrapped line. The old ::before on the following segment dangled.
    const sepStart = css.indexOf(
      ".que-workspace .today-summary-line__segment:not(:last-child)::after {",
    );
    expect(sepStart).toBeGreaterThan(-1);
    const sepRule = css.slice(sepStart, css.indexOf("}", sepStart));
    expect(sepRule).toContain('content: "·"');
    expect(sepRule).toContain("margin-left: 0.75rem");
    expect(sepRule).not.toContain("margin-right");
    // No literal separator in the component: the separator lives in CSS only.
    const component = read("src/components/decision-deck.tsx");
    const summaryStart = component.indexOf("today-summary-line");
    const summaryBlock = component.slice(summaryStart, summaryStart + 1200);
    expect(summaryBlock).not.toContain('" · "');
  });

  it("keeps Workline available inside a disclosure beside the schedule controls", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain('<details className="daybook-workline">');
    expect(component).toContain("<TodaySchedule");
    expect(component).toContain("<Workline");
  });

  it("the empty-day next booking and the grouped status line read as complete, fitting copy (D3/D5)", () => {
    const schedule = read("src/components/today-schedule.tsx");
    // D3: the pending status is a second sentence, never a dangling fragment.
    expect(schedule).toContain("It still needs confirmation.");
    expect(schedule).not.toContain("· needs confirmation");
    // D5: the grouped status line leads with the count and the service —
    // "Released" is already the block name — so the service name fits the
    // 177px lane at 1024px instead of truncating.
    expect(schedule).toContain("`${groupCount} cancellations · ${block.serviceName");
    expect(schedule).not.toContain("Released · ${groupCount} cancellations");
  });

  it("the attention queue renders with a quiet empty state, never a banner", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("NeedsAttention");
    expect(component).toContain("Needs attention");
    expect(component).toContain("Nothing needs attention right now.");
    expect(component).toContain("buildAttentionItems");
    // The queue is a section with its own heading, beside the schedule.
    expect(component).toContain('aria-labelledby="needs-attention-title"');
  });

  it("the empty day distinguishes a new business from an empty Tuesday", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("No bookings yet");
    expect(component).toContain("Set up services");
    expect(component).toContain("No work scheduled yet");
    expect(component).toContain("The day is open.");
    // The new-business state links to services setup; the empty day names
    // the next confirmed booking instead of a blank schedule.
    expect(component).toContain('to="/dashboard/services"');
    expect(component).toContain("Next confirmed:");
  });

  it("run-sheet rows lead with time and name in ink, meta in ink-2", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("workspace-run-sheet-row__name");
    expect(component).toContain("workspace-run-sheet-row__meta");
    // The pinned name + short-reference rendering is untouched.
    expect(component).toContain('{row.customerName || "Customer booking"}');
    const css = read("src/styles/dashboard-fixes.css");
    const timeStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__time {");
    expect(timeStart).toBeGreaterThan(-1);
    const timeRule = css.slice(timeStart, css.indexOf("}", timeStart));
    expect(timeRule).toContain("font-size: 0.875rem");
    expect(timeRule).toContain("font-weight: 500");
    expect(timeRule).toContain("color: var(--que-ink)");
    // The schedule title never breaks mid-word on narrow screens: the
    // header-actions span wraps internally instead.
    expect(css).toContain(
      ".que-workspace .workspace-panel--schedule .workspace-panel__header h2 {",
    );
    const headStart = css.indexOf(
      ".que-workspace .workspace-panel--schedule .workspace-panel__header h2 {",
    );
    const headRule = css.slice(headStart, css.indexOf("}", headStart));
    expect(headRule).toContain("white-space: nowrap");
  });

});

/* ---------------------------------------------------------------------------
 * 15. Follow-up-5 iteration 2 — meta order and header wrap (kept). The
 *    calm action, Tomorrow rows/preview, and KPI values are gone with the
 *    decision lead, Tomorrow preview, and KPI strip (see §14).
 * --------------------------------------------------------------------------- */

describe("follow-up-5 iteration 2", () => {
  it("the meta is 14px ink-2 with the ref in its own muted span, and past rows stay legible", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const metaStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__meta {");
    expect(metaStart).toBeGreaterThan(-1);
    const metaRule = css.slice(metaStart, css.indexOf("}", metaStart));
    expect(metaRule).toContain("font-size: 0.875rem");
    expect(metaRule).toContain("color: var(--que-ink-muted)");
    const refStart = css.indexOf(".que-workspace .workspace-run-sheet-row__ref {");
    expect(refStart).toBeGreaterThan(-1);
    const refRule = css.slice(refStart, css.indexOf("}", refStart));
    expect(refRule).toContain("color: var(--que-ink-muted)");
    // The v1 faintness was the base layer's past-row opacity (0.62), not
    // the meta colour: the fixes layer lifts it to 0.8.
    const pastStart = css.lastIndexOf(
      ".que-workspace .workspace-run-sheet-row--past {",
    );
    expect(pastStart).toBeGreaterThan(-1);
    const pastRule = css.slice(pastStart, css.indexOf("}", pastStart));
    expect(pastRule).toContain("opacity: 0.8");
  });

  it("the schedule header wraps to its own left-aligned line at narrow widths", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const media = css.indexOf("@media (max-width: 640px)", css.indexOf("workspace-panel__header-actions"));
    expect(media).toBeGreaterThan(-1);
    const block = css.slice(media, media + 600);
    expect(block).toContain(".workspace-panel--schedule .workspace-panel__header {");
    expect(block).toContain("flex-wrap: wrap");
    expect(block).toContain("flex-basis: 100%");
    expect(block).toContain("justify-content: flex-start");
  });
});

/* ---------------------------------------------------------------------------
 * 16. Follow-up-6 (Worker B, schedule rows) — drop the redundant
 *     "On track" label, shorten the technical-looking refs, neutral hover,
 *     and a meta that can never dangle a separator at a line break.
 * --------------------------------------------------------------------------- */

describe("follow-up-6 schedule rows", () => {
  const confirmedRow = {
    id: "f3dedd7a-1234-5678-9abc-def012345678",
    customerName: "Amara Diallo",
    scheduledAt: "2026-11-21T16:00:00.000Z",
    status: "confirmed" as const,
    serviceName: "Consultation",
    durationMinutes: 30,
    staffDisplayName: "Staff A",
  };

  it("nextSafeActionFor returns null for confirmed rows, review for pending", () => {
    // Derivation: the run sheet carries only pending + confirmed rows, so
    // "On track" beside every CONFIRMED pill restated the status.
    expect(nextSafeActionFor(confirmedRow)).toBeNull();
    expect(nextSafeActionFor({ ...confirmedRow, status: "pending" })).toBe(
      "Review booking",
    );
  });

  it("no 'On track' label remains in the run-sheet code path", () => {
    // codeOnly strips comments and lowercases, so the probes are lowercase.
    const lib = codeOnly(read("src/lib/decision-deck.ts"));
    const component = codeOnly(read("src/components/decision-deck.tsx"));
    expect(lib).not.toContain("on track");
    expect(component).not.toContain("on track");
    expect(component).toContain("safeaction !== null");
  });

  it("the short reference is the first 6 of the id at every render site", () => {
    expect(shortBookingReference("f3dedd7a-1234-5678-9abc-def012345678")).toBe("#f3dedd");
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    expect(bookings).toContain("slice(0, 6)");
    // The public confirmation page shows the same form the owner sees.
    const book = read("src/routes/u.$slug.book.tsx");
    expect(book).toContain("confirmation.id.slice(0, 6)");
    // Search still indexes the first 8, so an older 8-char reference
    // (and the new 6-char one, a substring of it) still matches.
    expect(bookings).toContain("booking.id.slice(0, 8)");
  });

  it("the run-sheet hover is the neutral --que-surface-muted wash, not a live tint", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const start = css.indexOf(".que-workspace .workspace-run-sheet-row:hover {");
    expect(start).toBeGreaterThan(-1);
    const rule = css.slice(start, css.indexOf("}", start));
    expect(rule).toContain("background: var(--que-surface-muted)");
    expect(rule).not.toContain("--que-live-soft");
  });

  it("the meta is flex items with a gap and no literal separator between items", () => {
    const component = read("src/components/decision-deck.tsx");
    const metaStart = component.indexOf('className="workspace-run-sheet-row__meta"');
    expect(metaStart).toBeGreaterThan(-1);
    const metaBlock = component.slice(metaStart, component.indexOf("</p>", metaStart));
    expect(metaBlock).not.toContain('join(" · ")');
    // The old construction built the line by joining parts and appending
    // a trailing separator; the flex items carry no separator at all.
    expect(metaBlock).not.toContain("metaParts.join");
    expect(metaBlock).toContain("workspace-run-sheet-row__meta-item");
    // The staff+ref group still stays together inside nowrap; its
    // internal " · " can never straddle a break.
    expect(metaBlock).toContain('whiteSpace: "nowrap"');
    const css = read("src/styles/dashboard-fixes.css");
    const cssStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__meta {");
    expect(cssStart).toBeGreaterThan(-1);
    const rule = css.slice(cssStart, css.indexOf("}", cssStart));
    expect(rule).toContain("display: flex");
    expect(rule).toContain("flex-wrap: wrap");
    expect(rule).toContain("column-gap: 0.5rem");
  });
});

/* ---------------------------------------------------------------------------
 * 17. Workspace Design contract — canonical tokens + mono data type.
 *    The --ds-/--ws- token layers are retired: Today renders on the
 *    --que-* contract tokens directly (no remap under the Today roots).
 *    Times, refs, counters, and summary counts render in JetBrains Mono.
 * --------------------------------------------------------------------------- */

describe("step 2 contract tokens and mono", () => {
  it("retires the --ds-/--ws- token layers: no such references remain in fixes.css", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/--ds-[a-z0-9-]+/);
    expect(code).not.toMatch(/--ws-[a-z0-9-]+/);
    expect(code).not.toMatch(/--sig-[a-z0-9-]+/);
    // No Today-scoped remap block remains.
    expect(css).not.toContain(".que-workspace .workspace-deck-root,");
    expect(css).not.toContain("Step 2 — Today scope");
  });

  it("renders times, refs, counters, and summary counts in JetBrains Mono", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const timeSel = css.indexOf(
      ".que-workspace .workspace-deck-root .workspace-run-sheet-row__time,",
    );
    expect(timeSel).toBeGreaterThan(-1);
    const rule = css.slice(timeSel, css.indexOf("}", timeSel));
    expect(rule).toContain("font-family: var(--que-font-mono)");
    expect(rule).toContain(".workspace-run-sheet-row__ref");
    expect(rule).toContain(".workspace-counter");
    expect(rule).toContain(".today-summary-line__count");
    // The mono rule must not disturb the probed base rules: the
    // last time rule keeps its pinned size and colour (mono 14/500 ink).
    const timeStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__time {");
    const timeRule = css.slice(timeStart, css.indexOf("}", timeStart));
    expect(timeRule).toContain("font-size: 0.875rem");
    expect(timeRule).toContain("font-weight: 500");
    expect(timeRule).toContain("color: var(--que-ink)");
  });

  it("the Today mono rule introduces no new hex colour", () => {
    // The hex-approved-colours audit allows the legacy set only; the mono
    // rule must be pure var() references, never a new literal.
    const css = read("src/styles/dashboard-fixes.css");
    const timeSel = css.indexOf(
      ".que-workspace .workspace-deck-root .workspace-run-sheet-row__time,",
    );
    expect(timeSel).toBeGreaterThan(-1);
    const rule = css.slice(timeSel, css.indexOf("}", timeSel));
    expect(rule).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("the Today scope never references the old dashboard palette literals", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toContain("#f8f8f6");
    expect(code).not.toContain("#3e63dd");
    expect(code).not.toContain("#17171a");
  });

  it("waitlistWindowTouchesDay keeps the recovery item day-scoped", () => {
    // The third argument is the viewed day's bounds object, not a date
    // string — the server passes the same `day` bounds every other
    // day-scoped read uses.
    const nov20 = companyDayBoundsForDate("UTC", "2026-11-20");
    const nov21 = companyDayBoundsForDate("UTC", "2026-11-21");
    expect(
      waitlistWindowTouchesDay("2026-11-20T13:30:00.000Z", "2026-11-20T14:30:00.000Z", nov20),
    ).toBe(true);
    expect(
      waitlistWindowTouchesDay("2026-11-20T13:30:00.000Z", "2026-11-20T14:30:00.000Z", nov21),
    ).toBe(false);
    // A window spanning midnight touches both days.
    expect(
      waitlistWindowTouchesDay("2026-11-20T23:00:00.000Z", "2026-11-21T01:00:00.000Z", nov21),
    ).toBe(true);
    // A missing preferred start means the waiter waits for any slot.
    expect(waitlistWindowTouchesDay(null, null, nov21)).toBe(true);
  });
});

/* ---------------------------------------------------------------------------
 * Caps, truncation, and the reminder-failed kind (decision-deck round).
 * The handler is not unit runnable, so the pure helpers carry the math
 * and source pins carry the wiring; live verification on staging proves
 * the wired behaviour (11 appointments → count 11, sheet 10, truncated).
 * --------------------------------------------------------------------------- */

describe("isDeckDayEmpty — the server's empty-day rule", () => {
  it("is empty only when nothing is on the day", () => {
    expect(
      isDeckDayEmpty({ appointmentsCount: 0, awaitingCount: 0, rowCount: 0 }),
    ).toBe(true);
  });

  it("a day with awaiting work is never empty — the deriveTopDecision guard cannot fire from server inputs", () => {
    expect(
      isDeckDayEmpty({ appointmentsCount: 0, awaitingCount: 1, rowCount: 0 }),
    ).toBe(false);
    expect(
      isDeckDayEmpty({ appointmentsCount: 1, awaitingCount: 0, rowCount: 1 }),
    ).toBe(false);
    expect(
      isDeckDayEmpty({ appointmentsCount: 0, awaitingCount: 0, rowCount: 1 }),
    ).toBe(false);
  });

  it("deriveTopDecision still suppresses awaiting for an inconsistent empty input (defence in depth)", () => {
    expect(deriveTopDecision({ awaitingCount: 3, hasConflict: false, isEmpty: true })).toBe(
      "calm",
    );
  });
});

describe("released-slot group key is the staff id", () => {
  it("countDistinctSlotGroups counts distinct (staff, start, duration) slots", () => {
    const slot = (overrides: {
      scheduledAt: string;
      staffKey: string | null;
      durationMinutes?: number | null;
    }) => ({ durationMinutes: 30, ...overrides });
    expect(
      countDistinctSlotGroups([
        slot({ scheduledAt: "2026-11-28T09:00:00.000Z", staffKey: "s1" }),
        slot({ scheduledAt: "2026-11-28T09:00:00.000Z", staffKey: "s1" }),
      ]),
    ).toBe(1);
    expect(
      countDistinctSlotGroups([
        slot({ scheduledAt: "2026-11-28T09:00:00.000Z", staffKey: "s1" }),
        slot({ scheduledAt: "2026-11-28T09:00:00.000Z", staffKey: "s2" }),
      ]),
    ).toBe(2);
    expect(
      countDistinctSlotGroups([
        slot({ scheduledAt: "2026-11-28T09:00:00.000Z", staffKey: "s1" }),
        slot({ scheduledAt: "2026-11-28T09:30:00.000Z", staffKey: "s1" }),
      ]),
    ).toBe(2);
  });

  it("groupReleasedRows splits two staff sharing a display name", () => {
    const row = (id: string, staffId: string | null) => ({
      id,
      customerName: "Customer",
      scheduledAt: "2026-11-28T09:00:00.000Z",
      status: "cancelled" as const,
      serviceName: "Consultation",
      durationMinutes: 30,
      staffDisplayName: "Rachel Kim",
      staffId,
    });
    expect(groupReleasedRows([row("r1", "s1"), row("r2", "s2")])).toHaveLength(2);
    expect(groupReleasedRows([row("r1", "s1"), row("r2", "s1")])).toHaveLength(1);
    // Rows without an id still group by display name (older callers).
    expect(groupReleasedRows([row("r1", null), row("r2", null)])).toHaveLength(1);
  });
});

describe("released detail remainder uses the uncapped group count", () => {
  const emptyInput = {
    hasConflict: false,
    conflictRows: [],
    awaitingCount: 0,
    oldestPendingAt: null,
    releasedCount: 0,
    releasedRows: [],
    waitingCount: 0,
    waitingRows: [],
  };
  const releasedRow = (n: number, hour: number) => ({
    id: `r${n}`,
    customerName: `Customer ${n}`,
    scheduledAt: `2026-11-28T${String(hour).padStart(2, "0")}:00:00.000Z`,
    status: "cancelled" as const,
    serviceName: "Consultation",
    durationMinutes: 30,
    staffDisplayName: "Staff A",
    staffId: "s1",
  });

  it("12 free slots with 10 capped display rows still say 9 more, not 2", () => {
    // Old math: count - capped groups = 12 - 10 = 2, while the detail
    // lists 3 groups — implying 5 slots of 12. The remainder is the
    // free slots beyond the ones listed.
    const rows = Array.from({ length: 10 }, (_, i) => releasedRow(i + 1, 9 + i));
    const items = buildAttentionItems(
      {
        ...emptyInput,
        releasedCount: 12,
        releasedRows: rows,
        releasedGroupCount: 12,
      },
      Date.now(),
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.detail).toContain("and 9 more slots");
  });

  it("refilled slots are groups but not free slots — the remainder counts free slots only", () => {
    // 12 distinct cancelled groups, 2 refilled: 10 free slots, 3 listed.
    const rows = Array.from({ length: 10 }, (_, i) => releasedRow(i + 1, 9 + i));
    const items = buildAttentionItems(
      {
        ...emptyInput,
        releasedCount: 10,
        releasedRows: rows,
        releasedGroupCount: 12,
      },
      Date.now(),
    );
    expect(items[0]?.detail).toContain("and 7 more slots");
  });

  it("without the uncapped group count the detail falls back to the count", () => {
    const rows = [releasedRow(1, 9), releasedRow(2, 10), releasedRow(3, 11)];
    const items = buildAttentionItems(
      { ...emptyInput, releasedCount: 4, releasedRows: rows },
      Date.now(),
    );
    expect(items[0]?.detail).toContain("and 1 more slot");
  });
});

describe("reminder-failed attention kind", () => {
  const emptyInput = {
    hasConflict: false,
    conflictRows: [],
    awaitingCount: 0,
    oldestPendingAt: null,
    releasedCount: 0,
    releasedRows: [],
    waitingCount: 0,
    waitingRows: [],
  };

  it("a failed reminder builds one item naming the booking, channel, and error", () => {
    const items = buildAttentionItems(
      {
        ...emptyInput,
        reminderFailedCount: 1,
        reminderFailedRows: [
          {
            bookingId: "b1",
            scheduledAt: "2026-11-21T10:00:00.000Z",
            customerName: "Jordan Ellis",
            channel: "sms",
            error: "provider timeout",
          },
        ],
      },
      Date.now(),
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("reminder-failed");
    expect(items[0]?.title).toBe("1 reminder failed to send");
    expect(items[0]?.detail).toContain("Jordan Ellis");
    expect(items[0]?.detail).toContain("sms reminder");
    expect(items[0]?.detail).toContain("provider timeout");
  });

  it("counts failures beyond the rows shown, and never invents a booking", () => {
    const items = buildAttentionItems(
      {
        ...emptyInput,
        reminderFailedCount: 3,
        reminderFailedRows: [
          {
            bookingId: "b1",
            scheduledAt: "2026-11-21T10:00:00.000Z",
            customerName: "Jordan Ellis",
            channel: "sms",
            error: null,
          },
        ],
      },
      Date.now(),
    );
    expect(items[0]?.title).toBe("3 reminders failed to send");
    expect(items[0]?.detail).toContain("and 2 more failed");
    const noRows = buildAttentionItems(
      { ...emptyInput, reminderFailedCount: 2, reminderFailedRows: [] },
      Date.now(),
    );
    expect(noRows).toHaveLength(1);
    expect(noRows[0]?.kind).toBe("reminder-failed");
  });

  it("no failed reminders builds no item", () => {
    expect(buildAttentionItems(emptyInput, Date.now())).toEqual([]);
  });
});

describe("deck caps and wire (source pins)", () => {
  const server = () => read("src/lib/decision-deck.functions.ts");

  it("surfaces truncated on the wire and folds it into partial", () => {
    const source = server();
    expect(source).toContain("truncated: boolean;");
    expect(source).toContain("truncated,");
    expect(source).toContain("truncated: false,");
    // The deck object's partial OR-chain ends on the truncated flag.
    expect(source).toMatch(/partial:\s*[\s\S]{0,500}?truncated,/);
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("truncated");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("reminderFailedCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("reminderFailedRows");
  });

  it("compares the sheet against the exact day count, not the cap", () => {
    const source = server();
    expect(source).toContain("appointmentsCount > rows.length");
    expect(source).toContain("cancelledCount > cancelledRows.length");
    expect(source).not.toContain("same set the run sheet shows");
    expect(source).toContain("exact day count; the sheet shows the first 10");
  });

  it("counts nameless waitlist entries with the Customer booking fallback", () => {
    const source = server();
    expect(source).not.toContain("row.customerName.length > 0");
    expect(source).toContain('"Customer booking"');
  });
});
