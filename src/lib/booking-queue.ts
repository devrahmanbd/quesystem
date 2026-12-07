/**
 * Booking queue summary — the counts behind the Bookings summary line.
 *
 * Pure: given the rows the operator can already see (`visibleRows` on the
 * bookings page — same list the table renders) and the company-local
 * "today" key, it returns the three queue counts. The summary line and the
 * list derive from the same rows, so the counts cannot disagree with the
 * list in one render: "awaiting confirmation" is the count of pending rows
 * in the visible list, "confirmed today" the confirmed rows scheduled
 * today, "no-shows" the no-show rows.
 *
 * The caller supplies its company-local date and timezone so the summary
 * uses the same day boundary as the workbench.
 */
import type { QueryClient } from "@tanstack/react-query";
import { dayKeyOfIsoInTimezone } from "./workspace-calendar";

export interface BookingQueueRow {
  status: string;
  scheduled_at: string;
}

export interface BookingQueueSummary {
  /** Rows awaiting confirmation (status pending). */
  pending: number;
  /** No-show rows awaiting review. */
  noShow: number;
  /** Confirmed rows scheduled today. */
  confirmedToday: number;
}

export function summarizeBookingQueue(
  rows: ReadonlyArray<BookingQueueRow>,
  todayKey: string,
  timezone: string | null = null,
): BookingQueueSummary {
  let pending = 0;
  let noShow = 0;
  let confirmedToday = 0;
  for (const row of rows) {
    if (row.status === "pending") pending += 1;
    else if (row.status === "no_show") noShow += 1;
    else if (row.status === "confirmed") {
      const day = dayKeyOfIsoInTimezone(row.scheduled_at, timezone);
      if (day === todayKey) confirmedToday += 1;
    }
  }
  return { pending, noShow, confirmedToday };
}

// The same server-confirmed change can affect the owner, staff and calendar reads.
export async function refreshBookingWorkspaces(client: QueryClient) {
  const queries = [
    "my-bookings",
    "booking-operations",
    "booking-history",
    "owner-workspace-pulse",
    "staff-workspace-pulse",
    "workspace-workline",
    "business-home",
    "decision-deck",
    "today-schedule",
    "staff-flow-view",
    "staff-today-schedule",
    "my-assigned-bookings",
    "my-staff-day",
    "my-staff-calendar",
    "recovery-queue",
    "operator-waitlist",
  ];
  await Promise.all(queries.map((query) => client.invalidateQueries({ queryKey: [query] })));
}
