/**
 * Booking pre-check windows in the COMPANY timezone (G7/G9).
 *
 * The TypeScript pre-checks in createPublicBooking exist to give the customer
 * a specific refusal ("That date is closed", "Daily booking limit reached")
 * before the admission RPC answers with its generic "That time is no longer
 * available." They used to compute those windows in UTC — the holiday date
 * from toISOString(), the daily cap from a UTC midnight, the weekly cap from
 * a UTC Sunday week — while the SQL evaluator counts on the company-local
 * date and a Monday week. Near local midnight the two disagreed and the
 * customer was wrongly refused (or wrongly passed, then refused late by the
 * RPC). These windows are computed from the same helpers Today uses
 * (companyLocalDateString / companyDayBoundsForDate), so the pre-checks and
 * the evaluator can never disagree about which day or week a slot is in.
 *
 * This is window math only, not a re-implementation of the availability
 * rules: hours, overrides, busy blocks, overlap, and caps are still decided
 * by the evaluator at admission. The buffered window is the evaluator's
 * occupied window [slot − buffer_before, slot + duration + buffer_after],
 * so the time-off pre-check now applies buffers exactly as the evaluator
 * does (a booking whose buffer overlaps time off is refused here, not
 * admitted and then contradicted by slot discovery).
 */
import {
  addCompanyDays,
  companyDayBoundsForDate,
  companyLocalDateString,
} from "./decision-deck";

export interface BookingPrecheckWindows {
  /** Company-local YYYY-MM-DD date of the slot start. */
  localDate: string;
  /** Buffered window start (slot − buffer_before) as an ISO instant. */
  bufferedStartIso: string;
  /** Buffered window end (slot + duration + buffer_after) as an ISO instant. */
  bufferedEndIso: string;
  /** [start, end) of the company-local day containing the slot. */
  dayFromIso: string;
  dayToIso: string;
  /** [start, end) of the Monday-start company-local week containing the slot. */
  weekFromIso: string;
  weekToIso: string;
}

export function bookingPrecheckWindows(
  timezone: string | null | undefined,
  slotStartMs: number,
  durationMinutes: number,
  bufferBeforeMin: number,
  bufferAfterMin: number,
): BookingPrecheckWindows {
  const tz = timezone ?? "UTC";
  const localDate = companyLocalDateString(tz, new Date(slotStartMs));
  const day = companyDayBoundsForDate(tz, localDate);
  // Monday-start week: Postgres date_trunc('week', …) is Monday-based, and
  // the weekday of a YYYY-MM-DD date is its UTC weekday (the date itself is
  // already company-local). Sunday (0) shifts back 6 days, Monday (1) 0.
  const weekday = new Date(`${localDate}T12:00:00.000Z`).getUTCDay();
  const monday = addCompanyDays(localDate, -((weekday + 6) % 7));
  const weekStart = companyDayBoundsForDate(tz, monday);
  const weekEnd = companyDayBoundsForDate(tz, addCompanyDays(monday, 7));
  return {
    localDate,
    bufferedStartIso: new Date(slotStartMs - bufferBeforeMin * 60_000).toISOString(),
    bufferedEndIso: new Date(
      slotStartMs + (durationMinutes + bufferAfterMin) * 60_000,
    ).toISOString(),
    dayFromIso: day.startIso,
    dayToIso: day.endIso,
    weekFromIso: weekStart.startIso,
    weekToIso: weekEnd.startIso,
  };
}
