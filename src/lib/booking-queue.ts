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
 * The counts are day-scoped by the caller: `todayKey` is YYYY-MM-DD and
 * the row day is the UTC date of the stored instant — the same day
 * definition the bookings page already uses to group days and to compute
 * its today key (`new Date().toISOString().slice(0, 10)`), so the helper
 * reproduces the page's existing counting exactly.
 */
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
): BookingQueueSummary {
  let pending = 0;
  let noShow = 0;
  let confirmedToday = 0;
  for (const row of rows) {
    if (row.status === "pending") pending += 1;
    else if (row.status === "no_show") noShow += 1;
    else if (row.status === "confirmed") {
      const day = new Date(row.scheduled_at).toISOString().slice(0, 10);
      if (day === todayKey) confirmedToday += 1;
    }
  }
  return { pending, noShow, confirmedToday };
}
