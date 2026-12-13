/**
 * Workspace calendar helpers — pure date math for the dashboard month grid.
 *
 * The calendar renders bookings for the visible range. All grouping uses the
 * COMPANY calendar day: a booking's `scheduled_at` is an absolute
 * timestamp, and the day it lands on is the day in the company timezone —
 * the same company day the Today page reads, so the calendar default, the
 * today marker, and the run sheet can never disagree about which day
 * "today" is. No events are invented — a day with no loaded bookings renders
 * empty, and a truncated load says so.
 */

import { companyLocalDateString } from "./decision-deck";

/** The subset of a booking row the calendar reads. */
export interface CalendarBookingLike {
  id: string;
  scheduled_at: string;
  status: string;
  customer_name?: string | null;
  party_size?: number | null;
  staff_id?: string | null;
  assigned_staff?: { id: string; display_name: string | null }[];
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

/**
 * Company-timezone `yyyy-mm-dd` key for an instant — the company day, not
 * the UTC date and not the viewer's local date. One implementation shared
 * with the decision deck (companyLocalDateString), so the calendar and the
 * Today page can never disagree about which day "today" is.
 */
export const companyDayKey = companyLocalDateString;

/** Company-timezone `yyyy-mm-dd` key for an ISO timestamp. */
export function dayKeyOfIsoInTimezone(iso: string, timezone: string | null): string {
  return companyLocalDateString(timezone, new Date(iso));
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

/** Shift a day key by delta days (operator-local). */
export function addDays(key: string, delta: number): string {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return dayKeyOf(d);
}

/** Monday-first week containing a day key: 7 day keys, Mon-Sun. */
export function weekKeysOf(key: string): string[] {
  const d = new Date(`${key}T12:00:00`);
  const offset = (d.getDay() + 6) % 7; // Mon 0 … Sun 6
  const monday = new Date(d);
  monday.setDate(d.getDate() - offset);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return dayKeyOf(day);
  });
}

/** "Nov 16 – 22, 2026" for a week; a week spanning months reads both. */
export function weekTitle(keys: readonly string[]): string {
  const first = new Date(`${keys[0]}T12:00:00`);
  const last = new Date(`${keys[keys.length - 1]}T12:00:00`);
  const sameMonth =
    first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  const firstPart = first.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const lastPart = last.toLocaleDateString(
    undefined,
    sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" },
  );
  return `${firstPart} – ${lastPart}, ${last.getFullYear()}`;
}

export function bookingStaffNames(row: CalendarBookingLike): string[] {
  return bookingStaff(row).map((staff) => staff.name);
}

function bookingStaff(row: CalendarBookingLike) {
  if (row.assigned_staff?.length) {
    return row.assigned_staff.map((staff) => ({
      key: staff.id,
      name: staff.display_name?.trim() || "Name unavailable",
    }));
  }
  const name = row.staff?.display_name?.trim();
  return name ? [{ key: row.staff_id ?? name, name }] : [];
}

export interface StaffLane<T extends CalendarBookingLike> {
  staffKey: string;
  staffName: string;
  rows: T[];
}

/** Place a shared appointment in every assigned staff lane. */
export function staffLanes<T extends CalendarBookingLike>(rows: readonly T[]): StaffLane<T>[] {
  const lanes = new Map<string, StaffLane<T>>();
  for (const row of rows) {
    const assigned = bookingStaff(row);
    for (const { key, name } of assigned.length
      ? assigned
      : [{ key: "unassigned", name: "Unassigned" }]) {
      const lane = lanes.get(key);
      if (lane) lane.rows.push(row);
      else lanes.set(key, { staffKey: key, staffName: name, rows: [row] });
    }
  }
  for (const lane of lanes.values()) {
    lane.rows.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  }
  return [...lanes.values()].sort(
    (a, b) =>
      Number(a.staffKey === "unassigned") - Number(b.staffKey === "unassigned") ||
      a.staffName.localeCompare(b.staffName),
  );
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

/**
 * Group bookings by their COMPANY day (the booking's `scheduled_at` in the
 * company timezone). This is the dashboard grouping rule: the month grid,
 * the selected-day agenda, and the Today run sheet all read the same
 * company day. Rows inside a day sort by scheduled time ascending. Rows
 * with an unparseable timestamp are dropped (they cannot be placed on a
 * calendar honestly). The local-day variant (groupBookingsByDay) remains
 * for callers that genuinely need the viewer's own clock.
 */
export function groupBookingsByDayInTimezone<T extends CalendarBookingLike>(
  rows: readonly T[],
  timezone: string | null,
): Map<string, T[]> {
  const byDay = new Map<string, T[]>();
  for (const row of rows) {
    if (!row || typeof row.scheduled_at !== "string") continue;
    const when = Date.parse(row.scheduled_at);
    if (Number.isNaN(when)) continue;
    const key = dayKeyOfIsoInTimezone(row.scheduled_at, timezone);
    const list = byDay.get(key);
    if (list) list.push(row);
    else byDay.set(key, [row]);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  }
  return byDay;
}

/**
 * Company-local 24-hour time for a booking timestamp, e.g. "14:00".
 * The company timezone is required to place the instant on the business
 * clock honestly. A missing or invalid zone falls back to UTC — the same
 * fallback the calendar shell uses — never to the viewer-local 12-hour
 * clock, which is how month chips used to read ("9:37 PM" for a 20:37 UTC
 * booking seen from Berlin).
 */
export function formatBookingTime(iso: string, timezone?: string | null): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  try {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: tz,
    });
  } catch {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    });
  }
}

/** "Sun, Dec 13, 2026" — the compact period label in the date nav group. */
export function shortDayTitle(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Short timezone label for the day grid's time column ("CET", "UTC").
 * Derived from the company timezone at the selected day's noon UTC; a
 * missing/invalid zone falls back to UTC, matching formatBookingTime.
 */
export function timezoneAbbreviation(timezone: string | null, dayKey: string): string {
  const tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  const when = new Date(`${dayKey}T12:00:00Z`);
  try {
    const part = new Intl.DateTimeFormat([], {
      timeZone: tz,
      timeZoneName: "short",
    })
      .formatToParts(when)
      .find((entry) => entry.type === "timeZoneName");
    return part?.value ?? tz;
  } catch {
    return "UTC";
  }
}

/** Company-local start hour (0-23) of a booking, or null when unparseable. */
export function bookingStartHour(iso: string, timezone?: string | null): number | null {
  const time = formatBookingTime(iso, timezone);
  if (!time) return null;
  const hour = Number(time.slice(0, 2));
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null;
}

/**
 * Company-local end time label ("11:45") from the service duration, or
 * null when the duration is unknown — the grid then shows the start only
 * rather than inventing an end.
 */
export function bookingEndTimeLabel(
  row: CalendarBookingLike,
  timezone?: string | null,
): string | null {
  const duration = row.service?.duration_minutes;
  if (typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0) return null;
  const start = Date.parse(row.scheduled_at);
  if (Number.isNaN(start)) return null;
  return formatBookingTime(new Date(start + duration * 60_000).toISOString(), timezone) || null;
}

/**
 * Hour rows for the desktop day grid: every hour a booking starts in or
 * runs through, padded to at least six rows so a sparse day still reads
 * as a schedule. The range never invents business hours — it is bounded
 * by the day's real bookings. Rows are capped to the day.
 */
export function dayGridHours(
  rows: readonly CalendarBookingLike[],
  timezone: string | null,
): number[] {
  let first = 24;
  let lastExclusive = 0;
  for (const row of rows) {
    const startHour = bookingStartHour(row.scheduled_at, timezone);
    if (startHour === null) continue;
    first = Math.min(first, startHour);
    const duration = row.service?.duration_minutes;
    const endMs =
      Date.parse(row.scheduled_at) +
      (typeof duration === "number" && Number.isFinite(duration) && duration > 0
        ? duration * 60_000
        : 0);
    const endLabel = formatBookingTime(new Date(endMs).toISOString(), timezone);
    const endHour = endLabel ? Number(endLabel.slice(0, 2)) : startHour;
    const endMinute = endLabel ? Number(endLabel.slice(3, 5)) : 0;
    // A booking ending exactly on the hour does not claim the next row;
    // one running past midnight stays inside the selected day's grid.
    const rowEnd =
      endHour < startHour ? 24 : endMinute > 0 || endHour === startHour ? endHour + 1 : endHour;
    lastExclusive = Math.max(lastExclusive, Math.min(24, rowEnd));
  }
  if (first === 24) return [];
  // Pad to six rows, extending the end first, then the start.
  while (lastExclusive - first < 6 && lastExclusive < 24) lastExclusive += 1;
  while (lastExclusive - first < 6 && first > 0) first -= 1;
  return Array.from({ length: lastExclusive - first }, (_, index) => first + index);
}

/**
 * Order day lanes by the team roster (sort_order) when it is known, so
 * columns read in the business's own staff order; lanes absent from the
 * roster (unassigned, name-unavailable) keep their relative order after
 * roster staff. Without a roster the lane order is unchanged.
 */
export function orderLanesByRoster<T extends CalendarBookingLike>(
  lanes: readonly StaffLane<T>[],
  rosterIds: readonly string[],
): StaffLane<T>[] {
  if (rosterIds.length === 0) return [...lanes];
  const rank = new Map(rosterIds.map((id, index) => [id, index]));
  return [...lanes].sort(
    (a, b) =>
      (rank.get(a.staffKey) ?? rosterIds.length) - (rank.get(b.staffKey) ?? rosterIds.length),
  );
}
