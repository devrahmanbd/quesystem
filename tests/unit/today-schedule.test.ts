/**
 * Step 3 — Today schedule contract tests (1.0.0).
 *
 * The schedule's time math, slot merging, conflict marking, and Workline
 * derivation are pure and deterministic, so they are tested directly. The
 * server composer is exercised live on staging (schedule feed + drawer
 * actions with DB proof); these tests pin the rules the composer relies on.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SCHEDULE_HOUR_PX,
  SCHEDULE_MAX_SLOT_QUERIES,
  SCHEDULE_PENDING_AT_RISK_MS,
  TODAY_SCHEDULE_CONTRACT_VERSION,
  aggregateReleasedBlocks,
  blockFromRow,
  companyMinutesToIso,
  countDistinctReleasedSlots,
  deriveDayRange,
  deriveWorkline,
  dropRefilledReleasedBlocks,
  formatCompanyShortDate,
  layoutInRange,
  layoutOverlappingColumns,
  markConflicts,
  mergeWindows,
  minutesInTimezone,
  minutesToClock,
  scheduleCustomerNameForRow,
  scheduleFeedFromDeckRows,
  subtractWindows,
  timeOfDayToMinutes,
  weekdayOfDayString,
  type ScheduleBlock,
} from "@/lib/today-schedule";
import { eligibleServicesForStaff } from "@/lib/today-schedule";

const ROOT = resolve(import.meta.dirname, "../..");

function block(overrides: Partial<ScheduleBlock> & { id: string }): ScheduleBlock {
  return {
    reference: "#abcdef",
    customerName: "Test Customer",
    serviceId: "svc-1",
    serviceName: "Consultation",
    staffId: "staff-a",
    staffDisplayName: "Staff A",
    startIso: "2026-11-28T09:00:00.000Z",
    endIso: "2026-11-28T09:30:00.000Z",
    startMinutes: 540,
    endMinutes: 570,
    durationMinutes: 30,
    bufferBeforeMin: 0,
    bufferAfterMin: 0,
    status: "confirmed",
    operationVersion: 2,
    confirmDeadline: null,
    updatedAt: null,
    cancelReason: null,
    cancelledAt: null,
    isConflict: false,
    isReleased: false,
    waitlistEligible: false,
    isPast: false,
    releasedGroup: null,
    ...overrides,
  };
}

describe("schedule contract", () => {
  it("pins the contract version", () => {
    expect(TODAY_SCHEDULE_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("renders a 30-minute block above the 44px minimum target", () => {
    expect(SCHEDULE_HOUR_PX).toBe(96);
    expect((30 * SCHEDULE_HOUR_PX) / 60).toBeGreaterThanOrEqual(44);
  });

  it("caps authority fan-out", () => {
    expect(SCHEDULE_MAX_SLOT_QUERIES).toBe(16);
  });

  it("shares the governed pending-at-risk window with the pulse module", () => {
    expect(SCHEDULE_PENDING_AT_RISK_MS).toBe(4 * 60 * 60 * 1000);
  });
});

describe("company-local time math", () => {
  it("minutesInTimezone reads UTC exactly", () => {
    expect(minutesInTimezone("2026-11-28T09:00:00.000Z", "UTC")).toBe(540);
    expect(minutesInTimezone("2026-11-28T16:30:00.000Z", "UTC")).toBe(990);
    expect(minutesInTimezone("not-a-date", "UTC")).toBeNull();
  });

  it("minutesInTimezone converts to the company zone", () => {
    // 09:00 UTC is 10:00 in Berlin in late November (CET).
    expect(minutesInTimezone("2026-11-28T09:00:00.000Z", "Europe/Berlin")).toBe(600);
  });

  it("minutesToClock formats and clamps", () => {
    expect(minutesToClock(570)).toBe("09:30");
    expect(minutesToClock(0)).toBe("00:00");
    expect(minutesToClock(24 * 60)).toBe("23:59");
    expect(minutesToClock(-5)).toBe("00:00");
  });

  it("weekdayOfDayString matches the calendar", () => {
    expect(weekdayOfDayString("2026-11-28")).toBe(6); // Saturday
    expect(weekdayOfDayString("2026-11-22")).toBe(0); // Sunday
    expect(weekdayOfDayString("garbage")).toBeNull();
  });

  it("timeOfDayToMinutes parses HH:MM(:SS)", () => {
    expect(timeOfDayToMinutes("09:00")).toBe(540);
    expect(timeOfDayToMinutes("17:00:00")).toBe(1020);
    expect(timeOfDayToMinutes("24:00")).toBeNull();
    expect(timeOfDayToMinutes(null)).toBeNull();
  });

  it("companyMinutesToIso round-trips through the day bounds", () => {
    expect(companyMinutesToIso("2026-11-28", 540, "UTC")).toBe("2026-11-28T09:00:00.000Z");
    expect(companyMinutesToIso("2026-11-28", 990, "UTC")).toBe("2026-11-28T16:30:00.000Z");
    expect(companyMinutesToIso("2026-11-28", 600, "Europe/Berlin")).toBe(
      "2026-11-28T09:00:00.000Z",
    );
  });
});

describe("slot coverage", () => {
  it("mergeWindows merges overlapping and touching intervals", () => {
    expect(
      mergeWindows([
        { startMinutes: 540, endMinutes: 570 },
        { startMinutes: 555, endMinutes: 585 },
        { startMinutes: 585, endMinutes: 600 },
        { startMinutes: 660, endMinutes: 690 },
      ]),
    ).toEqual([
      { startMinutes: 540, endMinutes: 600 },
      { startMinutes: 660, endMinutes: 690 },
    ]);
  });

  it("mergeWindows drops empty intervals", () => {
    expect(
      mergeWindows([
        { startMinutes: 600, endMinutes: 600 },
        { startMinutes: 540, endMinutes: 570 },
      ]),
    ).toEqual([{ startMinutes: 540, endMinutes: 570 }]);
  });

  it("subtractWindows finds the gaps inside working windows", () => {
    expect(
      subtractWindows(
        [{ startMinutes: 540, endMinutes: 1020 }],
        [
          { startMinutes: 540, endMinutes: 720 },
          { startMinutes: 780, endMinutes: 810 },
        ],
      ),
    ).toEqual([
      { startMinutes: 720, endMinutes: 780 },
      { startMinutes: 810, endMinutes: 1020 },
    ]);
  });

  it("subtractWindows drops slivers below the minimum gap", () => {
    expect(
      subtractWindows(
        [{ startMinutes: 540, endMinutes: 1020 }],
        [{ startMinutes: 540, endMinutes: 1010 }],
        15,
      ),
    ).toEqual([]);
  });

  it("subtractWindows returns nothing when fully covered", () => {
    expect(
      subtractWindows(
        [{ startMinutes: 540, endMinutes: 1020 }],
        [{ startMinutes: 500, endMinutes: 1100 }],
      ),
    ).toEqual([]);
  });
});

describe("layout", () => {
  it("layoutInRange places a block as a percentage of the day", () => {
    expect(layoutInRange(600, 630, 540, 1020)).toEqual({ topPct: 12.5, heightPct: 6.25 });
    expect(layoutInRange(540, 1020, 540, 1020)).toEqual({ topPct: 0, heightPct: 100 });
  });

  it("deriveDayRange follows working windows, clamped to 06:00–22:00", () => {
    expect(deriveDayRange([{ startMinutes: 540, endMinutes: 1020 }], [])).toEqual({
      startMinutes: 540,
      endMinutes: 1020,
      source: "windows",
    });
  });

  it("deriveDayRange falls back to bookings, then to 09:00–17:00", () => {
    expect(deriveDayRange([], [{ startMinutes: 600, endMinutes: 630 }])).toEqual({
      startMinutes: 510,
      endMinutes: 750,
      source: "bookings",
    });
    expect(deriveDayRange([], [])).toEqual({
      startMinutes: 540,
      endMinutes: 1020,
      source: "default",
    });
  });

  it("deriveDayRange enforces a four-hour minimum span", () => {
    const range = deriveDayRange([{ startMinutes: 600, endMinutes: 630 }], []);
    expect(range.endMinutes - range.startMinutes).toBe(240);
  });
});

describe("service eligibility", () => {
  const services = [
    {
      id: "s1",
      name: "Open",
      duration_minutes: 30,
      buffer_before_min: 0,
      buffer_after_min: 0,
      assignment_mode: "single",
      assigned_staff_ids: [],
      sort_order: 0,
    },
    {
      id: "s2",
      name: "Assigned",
      duration_minutes: 30,
      buffer_before_min: 0,
      buffer_after_min: 0,
      assignment_mode: "single",
      assigned_staff_ids: ["staff-a"],
      sort_order: 1,
    },
  ];
  it("an unassigned service is eligible for every staff member", () => {
    expect(eligibleServicesForStaff(services, "staff-b").map((s) => s.id)).toEqual(["s1"]);
  });
  it("an assigned service is eligible only for its team", () => {
    expect(eligibleServicesForStaff(services, "staff-a").map((s) => s.id)).toEqual(["s1", "s2"]);
  });
});

describe("blocks and conflicts", () => {
  it("blockFromRow shapes a deck row into a time-scaled block", () => {
    const result = blockFromRow(
      {
        id: "abc123",
        customerName: "Mara Haddad",
        scheduledAt: "2026-11-28T14:00:00.000Z",
        status: "pending",
        operationVersion: 1,
        serviceName: "Consultation",
        durationMinutes: 30,
        staffDisplayName: "Staff A",
        serviceId: "svc-1",
        staffId: "staff-a",
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
        confirmDeadline: "2026-11-27T14:00:00.000Z",
        updatedAt: "2026-11-27T10:00:00.000Z",
      },
      "UTC",
      Date.parse("2026-11-28T08:00:00.000Z"),
    );
    expect(result).not.toBeNull();
    expect(result?.startMinutes).toBe(840);
    expect(result?.endMinutes).toBe(870);
    expect(result?.reference).toBe("#abc123");
    expect(result?.isReleased).toBe(false);
    expect(result?.isPast).toBe(false);
  });

  it("blockFromRow refuses an unparseable time instead of guessing", () => {
    expect(
      blockFromRow(
        {
          id: "x",
          customerName: null,
          scheduledAt: "not-a-time",
          status: "confirmed",
          operationVersion: 1,
          serviceName: null,
          durationMinutes: null,
          staffDisplayName: null,
        },
        "UTC",
        Date.now(),
      ),
    ).toBeNull();
  });

  it("markConflicts flags genuine same-staff overlaps only", () => {
    const rows = markConflicts([
      block({
        id: "a",
        startMinutes: 600,
        endMinutes: 630,
        startIso: "2026-11-28T10:00:00.000Z",
        endIso: "2026-11-28T10:30:00.000Z",
      }),
      block({
        id: "b",
        startMinutes: 615,
        endMinutes: 645,
        startIso: "2026-11-28T10:15:00.000Z",
        endIso: "2026-11-28T10:45:00.000Z",
      }),
      block({
        id: "c",
        startMinutes: 645,
        endMinutes: 675,
        startIso: "2026-11-28T10:45:00.000Z",
        endIso: "2026-11-28T11:15:00.000Z",
      }),
      block({
        id: "d",
        startMinutes: 600,
        endMinutes: 630,
        staffId: "staff-b",
        startIso: "2026-11-28T10:00:00.000Z",
        endIso: "2026-11-28T10:30:00.000Z",
      }),
    ]);
    const flagged = rows.filter((row) => row.isConflict).map((row) => row.id);
    expect(flagged).toEqual(["a", "b"]);
  });

  it("markConflicts ignores pending overlaps and adjacent slots", () => {
    const rows = markConflicts([
      block({
        id: "a",
        status: "pending",
        startMinutes: 600,
        endMinutes: 630,
        startIso: "2026-11-28T10:00:00.000Z",
        endIso: "2026-11-28T10:30:00.000Z",
      }),
      block({
        id: "b",
        status: "pending",
        startMinutes: 615,
        endMinutes: 645,
        startIso: "2026-11-28T10:15:00.000Z",
        endIso: "2026-11-28T10:45:00.000Z",
      }),
      block({
        id: "c",
        startMinutes: 630,
        endMinutes: 660,
        startIso: "2026-11-28T10:30:00.000Z",
        endIso: "2026-11-28T11:00:00.000Z",
      }),
    ]);
    expect(rows.some((row) => row.isConflict)).toBe(false);
  });
});

describe("Workline derivation", () => {
  const nowMs = Date.parse("2026-11-28T09:45:00.000Z");
  const base = {
    releasedBlocks: [] as ScheduleBlock[],
    waiting: [],
    reminderFailures: [],
    nowMs,
    isToday: true,
    isPastDay: false,
    timezone: "UTC",
    showCustomerNames: true,
  };

  it("NOW holds in-progress and starting-soon appointments", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "live",
          startMinutes: 570,
          endMinutes: 600,
          startIso: "2026-11-28T09:30:00.000Z",
          endIso: "2026-11-28T10:00:00.000Z",
        }),
        block({
          id: "soon",
          startMinutes: 600,
          endMinutes: 630,
          startIso: "2026-11-28T10:00:00.000Z",
          endIso: "2026-11-28T10:30:00.000Z",
        }),
        block({
          id: "later",
          startMinutes: 720,
          endMinutes: 750,
          startIso: "2026-11-28T12:00:00.000Z",
          endIso: "2026-11-28T12:30:00.000Z",
        }),
      ],
    });
    expect(events.filter((e) => e.section === "now").map((e) => e.kind)).toEqual([
      "in-progress",
      "starting-soon",
    ]);
    expect(events.filter((e) => e.section === "next").map((e) => e.kind)).toEqual(["upcoming"]);
  });

  it("a future day has no NOW section content", () => {
    const events = deriveWorkline({
      ...base,
      isToday: false,
      blocks: [block({ id: "first", startMinutes: 540, endMinutes: 570 })],
    });
    expect(events.filter((e) => e.section === "now")).toEqual([]);
    expect(events.filter((e) => e.section === "next").map((e) => e.kind)).toEqual(["upcoming"]);
  });

  it("a past day has neither NOW nor NEXT appointments", () => {
    const events = deriveWorkline({
      ...base,
      isPastDay: true,
      blocks: [block({ id: "old", startMinutes: 540, endMinutes: 570 })],
    });
    expect(events.filter((e) => e.section === "now" || e.section === "next")).toEqual([]);
  });

  it("AT RISK orders conflicts, then pending, then failures, then unfilled releases", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({ id: "a", startMinutes: 600, endMinutes: 630, isConflict: true }),
        block({ id: "b", startMinutes: 615, endMinutes: 645, isConflict: true }),
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: "2026-11-28T09:00:00.000Z",
          updatedAt: "2026-11-27T08:00:00.000Z",
        }),
      ],
      releasedBlocks: [
        block({
          id: "r",
          status: "cancelled",
          isReleased: true,
          startMinutes: 540,
          endMinutes: 570,
          startIso: "2026-11-28T09:00:00.000Z",
          endIso: "2026-11-28T09:30:00.000Z",
        }),
      ],
      reminderFailures: [
        {
          id: "f1",
          bookingId: "p",
          channel: "sms",
          waveKey: "two_hours",
          error: "No sender configured",
        },
      ],
    });
    const atRisk = events.filter((e) => e.section === "at-risk").map((e) => e.kind);
    expect(atRisk).toEqual([
      "conflict",
      "pending-confirmation",
      "reminder-failed",
      "released-unfilled",
    ]);
    const pending = events.find((e) => e.kind === "pending-confirmation");
    expect(pending?.severity).toBe("high");
    expect(pending?.detail).toContain("deadline passed");
  });

  it("a released slot somebody waits for is a NEXT recovery opportunity", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [],
      releasedBlocks: [
        block({
          id: "r",
          status: "cancelled",
          isReleased: true,
          waitlistEligible: true,
          startMinutes: 540,
          endMinutes: 570,
          startIso: "2026-11-28T09:00:00.000Z",
          endIso: "2026-11-28T09:30:00.000Z",
        }),
      ],
      waiting: [
        {
          id: "w1",
          customerName: "Waiting Person",
          preferredFrom: "2026-11-28T00:00:00.000Z",
          preferredTo: "2026-11-28T23:59:59.000Z",
        },
      ],
    });
    expect(events.map((e) => e.kind)).toEqual(["recovery-opportunity"]);
  });

  it("waiting with no released slot is stated once as unmet demand", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [],
      waiting: [
        {
          id: "w1",
          customerName: "Waiting Person",
          preferredFrom: "2026-11-28T00:00:00.000Z",
          preferredTo: "2026-11-28T23:59:59.000Z",
        },
      ],
    });
    expect(events.map((e) => e.kind)).toEqual(["waitlist-waiting"]);
  });

  it("staff surfaces withhold customer names", () => {
    const events = deriveWorkline({
      ...base,
      showCustomerNames: false,
      blocks: [
        block({
          id: "n",
          startMinutes: 720,
          endMinutes: 750,
          startIso: "2026-11-28T12:00:00.000Z",
          endIso: "2026-11-28T12:30:00.000Z",
        }),
      ],
    });
    const upcoming = events.find((e) => e.kind === "upcoming");
    expect(upcoming?.title).toContain("Customer booking");
    expect(upcoming?.title).not.toContain("Test Customer");
  });
});

describe("released slot aggregation", () => {
  // The Nov 28 shape: four sequential cancellations releasing the same
  // single-capacity 09:00–09:30 slot. No two were ever live, so the
  // schedule renders ONE released-slot block, never a conflict.
  const fourReleases = () => [
    block({
      id: "c1",
      reference: "#cc814a",
      customerName: "Olivia Martin",
      status: "cancelled",
      isReleased: true,
      cancelReason: "Customer asked to cancel",
      cancelledAt: "2026-11-21T18:31:00.000Z",
    }),
    block({
      id: "c2",
      reference: "#78ceeb",
      customerName: "Sophia Turner",
      status: "cancelled",
      isReleased: true,
      cancelReason: "Customer asked to cancel",
      cancelledAt: "2026-11-21T18:35:00.000Z",
    }),
    block({
      id: "c3",
      reference: "#002a07",
      customerName: "Alexandria Constantinopoulos-Worthington",
      status: "cancelled",
      isReleased: true,
      cancelReason: "Customer asked to cancel",
      cancelledAt: "2026-11-21T19:02:00.000Z",
    }),
    block({
      id: "c4",
      reference: "#6efbe4",
      customerName: "Ethan Wright",
      status: "cancelled",
      isReleased: true,
      cancelReason: "Customer asked to cancel",
      cancelledAt: "2026-11-21T19:20:00.000Z",
    }),
  ];

  it("collapses same-slot cancellations into one block with the count", () => {
    const merged = aggregateReleasedBlocks(fourReleases());
    expect(merged).toHaveLength(1);
    const group = merged[0] as ScheduleBlock;
    expect(group.id).toBe("released-group:staff-a:540:570:svc-1");
    expect(group.isReleased).toBe(true);
    expect(group.customerName).toBeNull();
    expect(group.releasedGroup?.count).toBe(4);
    expect(group.releasedGroup?.releases.map((entry) => entry.reference)).toEqual([
      "#cc814a",
      "#78ceeb",
      "#002a07",
      "#6efbe4",
    ]);
    expect(group.releasedGroup?.releases[2]?.customerName).toBe(
      "Alexandria Constantinopoulos-Worthington",
    );
  });

  it("keeps a lone released block ungrouped", () => {
    const merged = aggregateReleasedBlocks([
      block({ id: "solo", status: "cancelled", isReleased: true }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe("solo");
    expect(merged[0]?.releasedGroup).toBeNull();
  });

  it("does not merge different services, staff, or windows", () => {
    const merged = aggregateReleasedBlocks([
      block({ id: "a", status: "cancelled", isReleased: true }),
      block({ id: "b", status: "cancelled", isReleased: true, serviceId: "svc-2" }),
      block({ id: "c", status: "cancelled", isReleased: true, staffId: "staff-b" }),
      block({
        id: "d",
        status: "cancelled",
        isReleased: true,
        startMinutes: 570,
        endMinutes: 600,
        startIso: "2026-11-28T09:30:00.000Z",
        endIso: "2026-11-28T10:00:00.000Z",
      }),
      block({ id: "live", status: "confirmed" }),
    ]);
    expect(merged.map((entry) => entry.id)).toEqual(["a", "b", "c", "d", "live"]);
    expect(merged.every((entry) => entry.releasedGroup === null)).toBe(true);
  });

  it("counts distinct free slots, not cancelled rows", () => {
    // Nov 28: four rows, one distinct slot. Nov 27: four rows, two slots.
    expect(countDistinctReleasedSlots(fourReleases())).toBe(1);
    const nov27 = [
      block({ id: "n1", status: "cancelled", isReleased: true }),
      block({ id: "n2", status: "cancelled", isReleased: true }),
      block({ id: "n3", status: "cancelled", isReleased: true }),
      block({
        id: "n4",
        status: "cancelled",
        isReleased: true,
        startMinutes: 570,
        endMinutes: 600,
      }),
    ];
    expect(countDistinctReleasedSlots(nov27)).toBe(2);
    expect(countDistinctReleasedSlots([])).toBe(0);
  });
});

describe("Workline dedupe", () => {
  const nowMs = Date.parse("2026-11-28T09:45:00.000Z");
  const base = {
    releasedBlocks: [] as ScheduleBlock[],
    waiting: [],
    reminderFailures: [],
    nowMs,
    isToday: true,
    isPastDay: false,
    timezone: "UTC",
    showCustomerNames: true,
  };

  it("represents a pending appointment once, in Needs attention only", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: "2026-11-27T14:00:00.000Z",
          updatedAt: "2026-11-21T18:30:00.000Z",
        }),
      ],
    });
    expect(events.filter((e) => e.bookingId === "p")).toHaveLength(1);
    expect(events[0]?.section).toBe("at-risk");
    expect(events[0]?.kind).toBe("pending-confirmation");
    expect(events.filter((e) => e.section === "next" && e.kind === "upcoming")).toEqual([]);
  });

  it("lists confirmed appointments in Coming up, never pending ones", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "c",
          status: "confirmed",
          startMinutes: 720,
          endMinutes: 750,
          startIso: "2026-11-28T12:00:00.000Z",
          endIso: "2026-11-28T12:30:00.000Z",
        }),
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: "2026-11-27T14:00:00.000Z",
        }),
      ],
    });
    expect(events.filter((e) => e.section === "next").map((e) => e.kind)).toEqual(["upcoming"]);
    expect(events.find((e) => e.kind === "upcoming")?.bookingId).toBe("c");
  });

  it("states a missing confirmation deadline as absent, never invented", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: null,
        }),
      ],
    });
    const pending = events.find((e) => e.kind === "pending-confirmation");
    expect(pending?.detail).toContain("no deadline was set");
    expect(pending?.detail).toContain("Open the booking to confirm it");
  });

  it("states a grouped release with its cancellation count", () => {
    const merged = aggregateReleasedBlocks([
      block({
        id: "c1",
        status: "cancelled",
        isReleased: true,
        cancelledAt: "2026-11-21T18:31:00.000Z",
      }),
      block({
        id: "c2",
        status: "cancelled",
        isReleased: true,
        cancelledAt: "2026-11-21T18:35:00.000Z",
      }),
    ]);
    const events = deriveWorkline({ ...base, blocks: [], releasedBlocks: merged });
    const released = events.find((e) => e.kind === "released-unfilled");
    expect(released?.title).toBe("Slot open again");
    expect(released?.detail).toContain("2 cancellations");
    expect(released?.detail).toContain("can be booked again");
  });

  it("names a failed reminder without its wave key", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: "2026-11-27T14:00:00.000Z",
        }),
      ],
      reminderFailures: [
        {
          id: "f1",
          bookingId: "p",
          channel: "sms",
          waveKey: "two_hours",
          error: "No sender configured",
        },
      ],
    });
    const failed = events.find((e) => e.kind === "reminder-failed");
    expect(failed?.title).toBe("Reminder failed");
    expect(failed?.title).not.toContain("two_hours");
    expect(failed?.detail).toContain("text message reminder could not be sent");
  });
});

describe("fixture feed", () => {
  it("scheduleFeedFromDeckRows groups lanes by staff and marks capacity honestly", () => {
    const feed = scheduleFeedFromDeckRows(
      {
        companyName: "Atlas Preview",
        companySlug: "atlas-preview",
        companyTimezone: "UTC",
        viewedDay: "2026-11-28",
        isToday: true,
        hasAnyBookings: true,
        runSheet: [
          {
            id: "a1",
            customerName: "Preview A",
            scheduledAt: "2026-11-28T09:00:00.000Z",
            status: "confirmed",
            operationVersion: 1,
            serviceName: "Consultation",
            durationMinutes: 30,
            staffDisplayName: "Staff A",
          },
          {
            id: "a2",
            customerName: "Preview B",
            scheduledAt: "2026-11-28T10:00:00.000Z",
            status: "pending",
            operationVersion: 1,
            serviceName: "Consultation",
            durationMinutes: 30,
            staffDisplayName: "Staff A",
          },
        ],
        cancelledRows: [],
        fetchedAt: "2026-11-28T08:00:00.000Z",
      },
      Date.parse("2026-11-28T08:00:00.000Z"),
    );
    expect(feed.lanes).toHaveLength(1);
    expect(feed.lanes[0].capacityState).toBe("none-configured");
    expect(feed.lanes[0].blocks).toHaveLength(2);
    expect(feed.workline.some((e) => e.kind === "pending-confirmation")).toBe(true);
  });
});

describe("overlap layout (D6)", () => {
  it("gives same-time blocks distinct side-by-side columns", () => {
    const layout = layoutOverlappingColumns([
      block({ id: "a", startMinutes: 540, endMinutes: 570 }),
      block({ id: "b", status: "pending", startMinutes: 540, endMinutes: 570 }),
      block({ id: "c", status: "cancelled", isReleased: true, startMinutes: 540, endMinutes: 570 }),
    ]);
    expect(layout.get("a")).toEqual({ column: 0, columns: 3 });
    expect(layout.get("b")).toEqual({ column: 1, columns: 3 });
    expect(layout.get("c")).toEqual({ column: 2, columns: 3 });
  });

  it("keeps non-overlapping and adjacent blocks full-width", () => {
    const layout = layoutOverlappingColumns([
      block({ id: "a", startMinutes: 540, endMinutes: 570 }),
      block({ id: "b", startMinutes: 570, endMinutes: 600 }),
      block({ id: "c", startMinutes: 600, endMinutes: 630 }),
    ]);
    expect(layout.get("a")).toEqual({ column: 0, columns: 1 });
    expect(layout.get("b")).toEqual({ column: 0, columns: 1 });
    expect(layout.get("c")).toEqual({ column: 0, columns: 1 });
  });

  it("reuses a column once its block has ended", () => {
    // c starts when b ends but still overlaps a, so it shares a's
    // cluster and reuses b's freed column — 2 columns, not 3.
    // (Same-start blocks sort by end ascending, so b precedes a.)
    const layout = layoutOverlappingColumns([
      block({ id: "a", startMinutes: 540, endMinutes: 600 }),
      block({ id: "b", startMinutes: 540, endMinutes: 570 }),
      block({ id: "c", startMinutes: 570, endMinutes: 630 }),
    ]);
    expect(layout.get("a")).toEqual({ column: 1, columns: 2 });
    expect(layout.get("b")).toEqual({ column: 0, columns: 2 });
    expect(layout.get("c")).toEqual({ column: 0, columns: 2 });
  });
});

describe("refilled released blocks (D6)", () => {
  it("clears a released block once a live booking takes its time", () => {
    const kept = dropRefilledReleasedBlocks([
      block({
        id: "released",
        status: "cancelled",
        isReleased: true,
        startMinutes: 540,
        endMinutes: 570,
      }),
      block({ id: "refill", status: "confirmed", startMinutes: 540, endMinutes: 570 }),
    ]);
    expect(kept.map((candidate) => candidate.id)).toEqual(["refill"]);
  });

  it("keeps a released block with no live overlap on the same staff", () => {
    const kept = dropRefilledReleasedBlocks([
      block({
        id: "released",
        status: "cancelled",
        isReleased: true,
        startMinutes: 540,
        endMinutes: 570,
      }),
      block({
        id: "other-staff",
        status: "confirmed",
        staffId: "staff-b",
        startMinutes: 540,
        endMinutes: 570,
      }),
      block({ id: "later", status: "confirmed", startMinutes: 600, endMinutes: 630 }),
    ]);
    expect(kept.map((candidate) => candidate.id)).toEqual(["released", "other-staff", "later"]);
  });
});

describe("pending confirmation deadline detail (D3)", () => {
  const nowMs = Date.parse("2026-11-28T12:00:00.000Z");
  const base = {
    releasedBlocks: [] as ScheduleBlock[],
    waiting: [],
    reminderFailures: [],
    nowMs,
    isToday: false,
    isPastDay: false,
    timezone: "UTC",
    showCustomerNames: true,
  };

  it("names the deadline date and never repeats the start time", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: "2026-11-28T14:00:00.000Z",
          updatedAt: "2026-11-28T08:00:00.000Z",
        }),
      ],
    });
    const pending = events.find((event) => event.kind === "pending-confirmation");
    expect(pending?.detail).toBe("Confirm by Nov 28, 14:00 — open the booking to confirm it.");
  });

  it("flags a passed deadline as overdue with its date", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: "2026-11-27T14:00:00.000Z",
          updatedAt: "2026-11-27T08:00:00.000Z",
        }),
      ],
    });
    const pending = events.find((event) => event.kind === "pending-confirmation");
    expect(pending?.severity).toBe("high");
    expect(pending?.detail).toBe(
      "Confirmation deadline passed · Nov 27, 14:00 — open the booking to confirm it or follow up with the customer.",
    );
  });

  it("says awaiting confirmation when no deadline exists", () => {
    const events = deriveWorkline({
      ...base,
      blocks: [
        block({
          id: "p",
          status: "pending",
          startMinutes: 840,
          endMinutes: 870,
          startIso: "2026-11-28T14:00:00.000Z",
          endIso: "2026-11-28T14:30:00.000Z",
          confirmDeadline: null,
          updatedAt: "2026-11-28T08:00:00.000Z",
        }),
      ],
    });
    const pending = events.find((event) => event.kind === "pending-confirmation");
    expect(pending?.detail).toBe(
      "Awaiting confirmation — no deadline was set. Open the booking to confirm it or follow up with the customer.",
    );
  });

  it("formats the short company date", () => {
    expect(formatCompanyShortDate("2026-11-27T14:00:00.000Z", "UTC")).toBe("Nov 27");
    expect(formatCompanyShortDate("not-a-date", "UTC")).toBeNull();
  });
});

describe("scheduleCustomerNameForRow — D7 own-customers-only name rule", () => {
  it("the owner sees every name", () => {
    expect(
      scheduleCustomerNameForRow({
        includeCustomerNames: true,
        customerName: "Mara Haddad",
      }),
    ).toBe("Mara Haddad");
  });

  it("a staff viewer sees their own appointment's name", () => {
    expect(
      scheduleCustomerNameForRow({
        includeCustomerNames: false,
        viewerStaffId: "staff-a",
        rowStaffId: "staff-a",
        customerName: "Mara Haddad",
      }),
    ).toBe("Mara Haddad");
  });

  it("a staff viewer is masked for another staff member's appointment", () => {
    expect(
      scheduleCustomerNameForRow({
        includeCustomerNames: false,
        viewerStaffId: "staff-a",
        rowStaffId: "staff-b",
        customerName: "Ruth Alvarez",
      }),
    ).toBeNull();
  });

  it("an unresolvable staff identity is masked everywhere — fail closed", () => {
    expect(
      scheduleCustomerNameForRow({
        includeCustomerNames: false,
        viewerStaffId: null,
        rowStaffId: "staff-a",
        customerName: "Mara Haddad",
      }),
    ).toBeNull();
    expect(
      scheduleCustomerNameForRow({
        includeCustomerNames: false,
        rowStaffId: "staff-a",
        customerName: "Mara Haddad",
      }),
    ).toBeNull();
  });

  it("a missing name stays missing for every viewer", () => {
    expect(scheduleCustomerNameForRow({ includeCustomerNames: true })).toBeNull();
    expect(
      scheduleCustomerNameForRow({
        includeCustomerNames: false,
        viewerStaffId: "staff-a",
        rowStaffId: "staff-a",
      }),
    ).toBeNull();
  });
});

/* ---------------------------------------------------------------------------
 * Staff schedule scope (decision-deck round, B2) — the staff schedule is
 * the staff member's OWN lane. The composer is exercised live on staging
 * (this file pins the pure rules it relies on); these source pins carry
 * the wiring: the staff endpoint passes staffIds, and the composer
 * filters every feed input by them. Without staffIds the composer builds
 * the whole-company feed — lanes, bookings, nextUpcoming, waitlist, and
 * capacity for every staff member — with only names masked.
 * --------------------------------------------------------------------------- */

describe("staff schedule scope", () => {
  const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

  it("getStaffTodaySchedule passes viewerStaffId and staffIds to the composer", () => {
    const source = read("src/lib/flow-view.functions.ts");
    expect(source).toContain("viewerStaffId: staffId");
    expect(source).toContain("staffIds: [staffId");
  });

  it("the composer filters bookings, staff, overrides, and waitlist by staffIds", () => {
    const source = read("src/lib/today-schedule.server.ts");
    expect(source).toContain('query = query.in("staff_id", options.staffIds)');
    expect(source).toContain('query = query.in("id", staffIds)');
    expect(source).toContain("staffIds.includes(entry.staffId)");
  });
});
