/**
 * Workspace calendar helpers — pure date math for the dashboard month grid.
 *
 * The calendar renders real bookings from `listMyBookings` (at most the 100
 * most recent rows, the sanctioned query bound). All grouping uses the
 * operator's LOCAL calendar day: a booking's `scheduled_at` is an absolute
 * timestamp, and the day it lands on is the day the operator sees on their
 * own clock. No events are invented — a day with no loaded bookings renders
 * empty, and a truncated load says so.
 */

/** The subset of a booking row the calendar reads. */
export interface CalendarBookingLike {
  id: string;
  scheduled_at: string;
  status: string;
  customer_name?: string | null;
  service?: { name?: string | null; duration_minutes?: number | null } | null;
  staff?: { display_name?: string | null } | null;
}

export const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Local `yyyy-mm-dd` key for a Date (operator-local day). */
export function dayKeyOf(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Local `yyyy-mm-dd` key for an ISO timestamp. */
export function dayKeyOfIso(iso: string): string {
  return dayKeyOf(new Date(iso));
}

/** "November 2026" for a month cursor. */
export function monthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

/** "Thursday, November 20, 2026" for a day key. */
export function dayTitle(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** Shift a {year, month} cursor by delta months (month is 0-based). */
export function addMonths(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const total = year * 12 + month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export interface MonthCell {
  date: Date;
  key: string;
  inMonth: boolean;
  isToday: boolean;
}

/**
 * Monday-first month grid. Returns 5 or 6 weeks of 7 cells; leading and
 * trailing cells belong to the adjacent months. Weeks start on Monday, the
 * working week's first day for appointment businesses.
 */
export function buildMonthGrid(year: number, month: number, today = new Date()): MonthCell[][] {
  const first = new Date(year, month, 1);
  // JS getDay: 0 = Sunday. Monday-first offset: Mon 0 … Sun 6.
  const leadDays = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((leadDays + daysInMonth) / 7) * 7;
  const todayKey = dayKeyOf(today);
  const cells: MonthCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const date = new Date(year, month, 1 - leadDays + i);
    const key = dayKeyOf(date);
    cells.push({ date, key, inMonth: date.getMonth() === month, isToday: key === todayKey });
  }
  const weeks: MonthCell[][] = [];
  for (let w = 0; w < cells.length; w += 7) weeks.push(cells.slice(w, w + 7));
  return weeks;
}

/**
 * Group bookings by their operator-local day. Rows inside a day sort by
 * scheduled time ascending. Rows with an unparseable timestamp are dropped
 * (they cannot be placed on a calendar honestly).
 */
export function groupBookingsByDay<T extends CalendarBookingLike>(
  rows: readonly T[],
): Map<string, T[]> {
  const byDay = new Map<string, T[]>();
  for (const row of rows) {
    if (!row || typeof row.scheduled_at !== "string") continue;
    const when = Date.parse(row.scheduled_at);
    if (Number.isNaN(when)) continue;
    const key = dayKeyOf(new Date(when));
    const list = byDay.get(key);
    if (list) list.push(row);
    else byDay.set(key, [row]);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  }
  return byDay;
}

/** Local short time for a booking timestamp, e.g. "2:00 PM". */
export function formatBookingTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
