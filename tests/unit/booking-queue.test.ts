/**
 * Booking queue summary — the counts behind the Bookings summary line.
 *
 * The summary derives from the same rows the list renders, so the counts
 * cannot disagree with the list in one render. These tests pin the counting
 * rules: pending and no-show count every visible row of that status;
 * "confirmed today" counts only confirmed rows scheduled on the given day.
 * Regression guard for the baseline "Awaiting confirmation 3 vs 2 pending
 * rows" read: the KPI strip read the same visibleRows as the list, so a
 * mismatch could only come from reading the two at different moments — the
 * helper makes the shared-source rule explicit and testable.
 */
import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { refreshBookingWorkspaces, summarizeBookingQueue } from "@/lib/booking-queue";

const row = (overrides: { status: string; scheduled_at: string }) => ({
  id: "x",
  ...overrides,
});

describe("summarizeBookingQueue", () => {
  it("counts pending and no-show rows across all days", () => {
    const summary = summarizeBookingQueue(
      [
        row({ status: "pending", scheduled_at: "2026-11-28T14:00:00.000Z" }),
        row({ status: "pending", scheduled_at: "2026-11-28T15:00:00.000Z" }),
        row({ status: "confirmed", scheduled_at: "2026-11-28T10:00:00.000Z" }),
        row({ status: "no_show", scheduled_at: "2026-11-27T10:00:00.000Z" }),
        row({ status: "cancelled", scheduled_at: "2026-11-27T09:00:00.000Z" }),
      ],
      "2026-11-28",
    );
    expect(summary).toEqual({ pending: 2, noShow: 1, confirmedToday: 1 });
  });

  it("confirmed today is day-scoped: a confirmed row on another day does not count", () => {
    const summary = summarizeBookingQueue(
      [
        row({ status: "confirmed", scheduled_at: "2026-11-27T10:00:00.000Z" }),
        row({ status: "confirmed", scheduled_at: "2026-11-28T10:00:00.000Z" }),
      ],
      "2026-11-28",
    );
    expect(summary.confirmedToday).toBe(1);
  });

  it("an empty list summarises to zeros", () => {
    expect(summarizeBookingQueue([], "2026-11-28")).toEqual({
      pending: 0,
      noShow: 0,
      confirmedToday: 0,
    });
  });

  it("ignores completed and cancelled rows for all three counts", () => {
    const summary = summarizeBookingQueue(
      [
        row({ status: "completed", scheduled_at: "2026-11-28T10:00:00.000Z" }),
        row({ status: "cancelled", scheduled_at: "2026-11-28T11:00:00.000Z" }),
      ],
      "2026-11-28",
    );
    expect(summary).toEqual({ pending: 0, noShow: 0, confirmedToday: 0 });
  });
});

it("counts confirmed bookings by company day across a UTC midnight boundary", () => {
  const bookings = [
    row({ status: "confirmed", scheduled_at: "2026-11-20T18:30:00Z" }),
    row({ status: "confirmed", scheduled_at: "2026-11-21T18:30:00Z" }),
    row({ status: "confirmed", scheduled_at: "2026-11-21T19:30:00Z" }),
  ];
  expect(summarizeBookingQueue(bookings, "2026-11-21", "Asia/Dhaka").confirmedToday).toBe(1);
  expect(summarizeBookingQueue(bookings, "2026-11-21", "UTC").confirmedToday).toBe(2);
});

it("invalidates cached booking views after an operator changes a booking", async () => {
  const client = new QueryClient();
  const affected = [
    ["my-bookings"],
    ["my-bookings", "calendar-range", "Asia/Dhaka", "2026-11-01", "2026-11-30"],
    ["booking-operations"],
    ["booking-history", "fixture-booking"],
    ["business-home", "owner-day", "2026-11-30"],
    ["decision-deck"],
    ["today-schedule", "home-rail"],
    ["staff-flow-view"],
    ["staff-today-schedule", "2026-11-30"],
    ["my-assigned-bookings"],
    ["recovery-queue"],
  ];
  for (const key of [...affected, ["my-permissions"]]) {
    client.setQueryData(key, "cached");
  }

  await refreshBookingWorkspaces(client);

  for (const key of affected) {
    expect(client.getQueryState(key)?.isInvalidated, key.join("/")).toBe(true);
  }
  expect(client.getQueryState(["my-permissions"])?.isInvalidated).toBe(false);
});
