/**
 * QUE Step 3 — Today as a real time-based schedule.
 *
 * TODAY_SCHEDULE_CONTRACT_VERSION "1.0.0"
 *
 * Step 2's Today was a vertical run-sheet list; the workspace directive
 * supersedes that composition with a real schedule: a chronological time
 * axis, time-scaled appointment blocks, a current-time indicator, available
 * capacity from the authoritative availability logic, non-bookable periods,
 * scheduling conflicts, and released slots as recovery opportunities.
 *
 * Honesty rules (the same discipline as the decision deck, applied to time):
 *
 *   1. The schedule axis is COMPANY-LOCAL time. A schedule is a business
 *      instrument: staff work company hours, and the axis must read in the
 *      hours the business keeps. The caption names the timezone, so a
 *      viewer in another zone is never misled about which clock the axis
 *      is. (Step 2's list rendered times viewer-local; a time axis cannot
 *      do that and stay a schedule.)
 *
 *   2. Capacity comes only from queryAuthoritativeSlots — the same
 *      evaluator the public booking flow uses — called per (service, staff)
 *      for the viewed day and merged into free intervals. No slot is ever
 *      invented. When the authority returns nothing, the lane says so
 *      (none-configured / past-day / partial), never "open all day".
 *
 *   3. A past day has no capacity: the authority offers no slots for it,
 *      so no slot query runs and the lane carries capacityState "past-day".
 *      Booked and cancelled blocks still render — history stays visible.
 *
 *   4. Non-bookable time is derived, not asserted: inside a working
 *      window, whatever is neither a free interval nor a booked block is
 *      non-bookable (too short for any service, buffered, or otherwise
 *      closed to booking). Outside working hours the lane is closed.
 *
 *   5. Conflicts are genuine overlaps only: confirmed bookings on the SAME
 *      staff whose [start, start+duration) windows intersect, via the
 *      deck's findOverlappingCandidates. Adjacent slots never conflict.
 *
 *   6. Released slots are cancelled bookings rendered as recovery
 *      opportunities. A released block is waitlist-eligible only when a
 *      waiting entry's preferred window touches the day and its service /
 *      staff preference (when set) matches the released block. When
 *      several cancelled bookings released the SAME slot (same staff,
 *      same window, same service), they render as ONE released-slot
 *      block with the count — never as side-by-side duplicates, and
 *      never as a conflict: sequential cancellations of one slot are
 *      not two bookings claiming the same time. The drill-down lists
 *      every underlying cancellation. "Open opportunities" counts
 *      DISTINCT free slots, not cancelled rows.
 *
 *   7. The Workline (In progress / Coming up / Needs attention) is
 *      derived server-side from the SAME booking rows the schedule
 *      renders, so the two can never disagree about the day. In
 *      progress is what is happening or about to happen; Coming up is
 *      what comes after (confirmed appointments first, recovery work
 *      second); Needs attention is what needs a human: genuine
 *      conflicts, pending confirmations, failed reminders, released
 *      slots nobody is waiting for. A booking appears in exactly ONE
 *      section — a pending appointment lives in Needs attention with
 *      its confirmation status and action, not also in Coming up.
 *      Empty sections are omitted entirely: no zero counts, no generic
 *      "nothing here" sentence. There is no payment-exception item:
 *      bookings carries no payment status, and the deck's rule stands.
 *
 *   8. Times, booking references, and counts render in JetBrains Mono
 *      (typography contract 2.2.0). State is never colour alone: every
 *      block and event carries a text label.
 *
 * @module src/lib/today-schedule
 */

import {
  companyDayBoundsForDate,
  findOverlappingCandidates,
  shortBookingReference,
  type DecisionRunSheetRow,
} from "./decision-deck";

export const TODAY_SCHEDULE_CONTRACT_VERSION = "1.0.0";

/** One hour of schedule renders at this height (2px per minute). A
 *  30-minute appointment is 60px tall — room for time, name, and service
 *  at readable sizes, above the 44px minimum target. */
export const SCHEDULE_HOUR_PX = 96;

/** How far ahead "starting soon" reaches in the NOW section. */
export const SCHEDULE_STARTING_SOON_MS = 30 * 60 * 1000;

/** The governed pending-at-risk window, shared with the pulse module so
 *  the schedule and the deck never disagree about what "at risk" means. */
export const SCHEDULE_PENDING_AT_RISK_MS = 4 * 60 * 60 * 1000;

/** Maximum (service, staff) authority calls per schedule feed. Acme runs
 *  2 staff x 2 active services; the cap keeps a large catalogue from
 *  fanning out into dozens of RPCs — past the cap the lane degrades to
 *  capacityState "partial" instead of silently dropping services. */
export const SCHEDULE_MAX_SLOT_QUERIES = 16;

/** A lane's capacity provenance — rendered as text, never guessed. */
export type ScheduleCapacityState =
  | "available"
  | "none-configured"
  | "past-day"
  | "partial";

export interface ScheduleTimeWindow {
  /** Minutes since company-local midnight. */
  startMinutes: number;
  endMinutes: number;
}

export type ScheduleBlockStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show";

/** One cancelled booking inside an aggregated released slot. The
 *  cancellation reason is the recorded audit text; it is shown only in
 *  the drill-down, never as a customer-facing label. */
export interface ReleasedGroupEntry {
  id: string;
  reference: string;
  customerName: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
}

/** Several cancelled bookings that released the SAME bookable slot
 *  (same staff, same window, same service). The slot renders once, with
 *  the count; the entries list in the drill-down. Null for a lone
 *  released block and for every live block. */
export interface ReleasedGroup {
  count: number;
  releases: ReleasedGroupEntry[];
}

export interface ScheduleBlock {
  id: string;
  reference: string;
  customerName: string | null;
  serviceId: string | null;
  serviceName: string | null;
  staffId: string | null;
  staffDisplayName: string | null;
  /** ISO instant of the appointment start. */
  startIso: string;
  /** ISO instant of the appointment end (start + duration). */
  endIso: string;
  /** Company-local minutes since midnight, start / end. */
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number | null;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  status: ScheduleBlockStatus;
  operationVersion: number | null;
  /** ISO instant the customer must confirm by, or null. */
  confirmDeadline: string | null;
  /** ISO instant the booking row was last updated, or null. */
  updatedAt: string | null;
  /** Recorded cancellation reason, or null (cancelled blocks only). */
  cancelReason: string | null;
  /** ISO instant the booking was cancelled, or null. */
  cancelledAt: string | null;
  /** True when this confirmed block genuinely overlaps another on the
   *  same staff lane. */
  isConflict: boolean;
  /** True when this block is a cancelled booking (a released slot). */
  isReleased: boolean;
  /** True when a waiting waitlist entry could take this released slot. */
  waitlistEligible: boolean;
  /** True when the block has already ended (today only). */
  isPast: boolean;
  /** The grouped cancellations behind this released slot, or null.
   *  Set only when two or more cancelled bookings released the same
   *  slot — the block then represents the slot, not one booking. */
  releasedGroup: ReleasedGroup | null;
}

export interface ScheduleLane {
  staffId: string;
  staffDisplayName: string;
  /** Working windows for the viewed day (availability rows, or the day's
   *  override when one exists). Empty when the staff member is off duty. */
  workingWindows: ScheduleTimeWindow[];
  /** Time-off spans overlapping the viewed day, clipped to it. */
  timeOffSpans: ScheduleTimeWindow[];
  /** True when an override closes the day for this staff member. */
  closedByOverride: boolean;
  capacityState: ScheduleCapacityState;
  /** Free intervals from the availability authority, merged across the
   *  staff member's eligible services. Empty when capacity is unknown. */
  freeIntervals: ScheduleTimeWindow[];
  blocks: ScheduleBlock[];
}

export type WorklineSection = "now" | "next" | "at-risk";

export interface WorklineEvent {
  id: string;
  section: WorklineSection;
  kind:
    | "in-progress"
    | "starting-soon"
    | "upcoming"
    | "recovery-opportunity"
    | "waitlist-waiting"
    | "conflict"
    | "pending-confirmation"
    | "reminder-failed"
    | "released-unfilled";
  title: string;
  detail: string;
  /** Booking to open in the detail drawer, or null. */
  bookingId: string | null;
  severity: "high" | "medium" | "low";
  /** Company-local minutes since midnight, for ordering within a section. */
  timeMinutes: number | null;
  /** Human time label (company-local clock), or null. */
  timeLabel: string | null;
}

export interface ScheduleNextUpcoming {
  id: string;
  /** ISO instant of the appointment start. */
  scheduledAt: string;
  customerName: string | null;
  serviceName: string | null;
  staffDisplayName: string | null;
  status: ScheduleBlockStatus;
}

export interface ScheduleNextWorkingDay {
  /** Company-local YYYY-MM-DD of the next day with working hours. */
  date: string;
  staff: {
    staffDisplayName: string;
    startMinutes: number;
    endMinutes: number;
  }[];
}

export interface ScheduleFeed {
  companyName: string | null;
  companySlug: string | null;
  companyTimezone: string | null;
  viewedDay: string;
  isToday: boolean;
  isPastDay: boolean;
  /** Rendered day range, company-local minutes since midnight. */
  rangeStartMinutes: number;
  rangeEndMinutes: number;
  /** "windows" when lanes carry working hours, "bookings" when the range
   *  comes from booked blocks alone, "default" when neither exists. */
  rangeSource: "windows" | "bookings" | "default";
  lanes: ScheduleLane[];
  /** Cancelled bookings on the viewed day, as released blocks. */
  releasedBlocks: ScheduleBlock[];
  /** Next pending/confirmed booking at or after now, any day — the
   *  empty-day context (D4). Null when no upcoming booking exists, or
   *  when the lookup failed (never invented). */
  nextUpcoming: ScheduleNextUpcoming | null;
  /** Next day after the viewed day with working hours, within 14 days —
   *  the empty-day capacity context (D4). Null when none was found. */
  nextWorkingDay: ScheduleNextWorkingDay | null;
  /** True when the company has at least one booking (any status, any day)
   *  — distinguishes a new business (guided setup) from an empty day. */
  hasAnyBookings: boolean;
  /** Server-side generation instant, for the now-line. */
  nowIso: string;
  workline: WorklineEvent[];
  /** True when a secondary query only partially recovered. */
  partial: boolean;
  /** True when the capacity (slot) queries partially failed. */
  capacityPartial: boolean;
  /** True when a capped secondary read returned exactly its limit, so
   * the feed may be incomplete even though nothing failed (P8,
   * 2026-11-25): the 200/day booking cap, staff > 50, services > 100,
   * overrides > 100, availability > 200, or time-off > 100. A read
   * returning exactly its limit may genuinely hold exactly that many
   * rows — the flag means "may be truncated", the same honesty rule as
   * capacityPartial. Staff past 50 fall into the "Unassigned" lane and
   * services past 100 get no capacity, so a set flag means lanes or
   * capacity may be misattributed, not merely short. */
  secondaryTruncated: boolean;
  /** True when the booking read failed — the schedule must show an error,
   *  not "empty". */
  sheetFailed: boolean;
  fetchedAt: string;
}

/** Booking history for the appointment detail drawer — lifecycle events
 *  plus reminder attempts, both genuinely recorded, never synthesized. */
export interface BookingHistoryEntry {
  id: string;
  previousStatus: string;
  nextStatus: string;
  previousVersion: number;
  nextVersion: number;
  createdAt: string;
  actorKind: "owner" | "staff" | "other";
  actorLabel: string;
}

export interface BookingReminderEntry {
  id: string;
  channel: string;
  waveKey: string;
  status: string;
  scheduledAt: string;
  sentAt: string | null;
  error: string | null;
  provider: string | null;
}

export interface BookingHistory {
  bookingId: string;
  events: BookingHistoryEntry[];
  reminders: BookingReminderEntry[];
}

// ---------------------------------------------------------------------------
// Time math — company-local, pure, unit-tested.
// ---------------------------------------------------------------------------

const MINUTES_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function minutesFormatter(timezone: string): Intl.DateTimeFormat {
  let formatter = MINUTES_FORMATTER_CACHE.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    MINUTES_FORMATTER_CACHE.set(timezone, formatter);
  }
  return formatter;
}

/**
 * Company-local minutes since midnight for an ISO instant. Invalid input
 * returns null — the caller must not place the block, never guess a time.
 */
export function minutesInTimezone(iso: string, timezone: string): number | null {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  let tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  try {
    const parts = minutesFormatter(tz).formatToParts(date);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "NaN");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "NaN");
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
    return hour * 60 + minute;
  } catch {
    tz = "UTC";
    const parts = minutesFormatter(tz).formatToParts(date);
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "NaN");
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "NaN");
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
    return hour * 60 + minute;
  }
}

/** "09:30" for 570 company-local minutes. Clamped to the day. */
export function minutesToClock(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.floor(minutes)));
  const hour = Math.floor(clamped / 60);
  const minute = clamped % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * ISO instant for company-local minutes on a company-local calendar day.
 * Built from the day's company-midnight instant with one DST correction
 * pass, so a spring-forward / fall-back day still lands on the right
 * wall time. Returns null for an invalid day.
 */
export function companyMinutesToIso(
  dateString: string,
  minutes: number,
  timezone: string | null,
): string | null {
  const bounds = companyDayBoundsForDate(timezone, dateString);
  const startMs = Date.parse(bounds.startIso);
  if (!Number.isFinite(startMs)) return null;
  const tz = bounds.timezone;
  let candidateMs = startMs + Math.round(minutes) * 60_000;
  const actual = minutesInTimezone(new Date(candidateMs).toISOString(), tz);
  if (actual !== null && actual !== Math.round(minutes)) {
    candidateMs += (Math.round(minutes) - actual) * 60_000;
  }
  return new Date(candidateMs).toISOString();
}

/** Company-local weekday (0 = Sunday) for a YYYY-MM-DD calendar date. */
export function weekdayOfDayString(dateString: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(date.getTime())) return null;
  return date.getUTCDay();
}

/** "HH:MM" (time without timezone) to minutes since midnight, or null. */
export function timeOfDayToMinutes(value: string | null | undefined): number | null {  if (typeof value !== "string") return null;
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

/** Sort windows by start, then merge overlapping or touching intervals. */
export function mergeWindows(windows: ScheduleTimeWindow[]): ScheduleTimeWindow[] {
  const sorted = [...windows]
    .filter((window) => window.endMinutes > window.startMinutes)
    .sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);
  const merged: ScheduleTimeWindow[] = [];
  for (const window of sorted) {
    const last = merged[merged.length - 1];
    if (last && window.startMinutes <= last.endMinutes) {
      last.endMinutes = Math.max(last.endMinutes, window.endMinutes);
    } else {
      merged.push({ ...window });
    }
  }
  return merged;
}

/**
 * Gaps inside `base` windows that `covered` does not reach — the
 * non-bookable time. Gaps shorter than `minGapMinutes` are dropped (a
 * 5-minute sliver between bookings is not a segment worth labelling).
 */
export function subtractWindows(
  base: ScheduleTimeWindow[],
  covered: ScheduleTimeWindow[],
  minGapMinutes = 15,
): ScheduleTimeWindow[] {
  const gaps: ScheduleTimeWindow[] = [];
  const mergedCovered = mergeWindows(covered);
  for (const window of base) {
    let cursor = window.startMinutes;
    for (const cover of mergedCovered) {
      if (cover.endMinutes <= cursor) continue;
      if (cover.startMinutes >= window.endMinutes) break;
      if (cover.startMinutes > cursor) {
        gaps.push({ startMinutes: cursor, endMinutes: cover.startMinutes });
      }
      cursor = Math.max(cursor, cover.endMinutes);
    }
    if (cursor < window.endMinutes) {
      gaps.push({ startMinutes: cursor, endMinutes: window.endMinutes });
    }
  }
  return gaps.filter((gap) => gap.endMinutes - gap.startMinutes >= minGapMinutes);
}

/** Vertical placement of a block inside the rendered day range, in %. */
export function layoutInRange(
  startMinutes: number,
  endMinutes: number,
  rangeStartMinutes: number,
  rangeEndMinutes: number,
): { topPct: number; heightPct: number } {
  const span = Math.max(1, rangeEndMinutes - rangeStartMinutes);
  const topPct = Math.max(
    0,
    Math.min(100, ((startMinutes - rangeStartMinutes) / span) * 100),
  );
  const heightPct = Math.max(
    0,
    Math.min(100 - topPct, ((endMinutes - startMinutes) / span) * 100),
  );
  return { topPct, heightPct };
}

/**
 * The rendered day range: working windows first, booked blocks second,
 * 09:00–17:00 when neither exists. Clamped to 06:00–22:00, minimum span
 * four hours (expanded around the centre, clamped to the day).
 */
export function deriveDayRange(
  windows: ScheduleTimeWindow[],
  blocks: Pick<ScheduleBlock, "startMinutes" | "endMinutes">[],
): { startMinutes: number; endMinutes: number; source: ScheduleFeed["rangeSource"] } {
  const DAY_MIN = 6 * 60;
  const DAY_MAX = 22 * 60;
  const DEFAULT_START = 9 * 60;
  const DEFAULT_END = 17 * 60;
  let start: number | null = null;
  let end: number | null = null;
  let source: ScheduleFeed["rangeSource"] = "default";
  if (windows.length > 0) {
    start = Math.min(...windows.map((window) => window.startMinutes));
    end = Math.max(...windows.map((window) => window.endMinutes));
    source = "windows";
  } else if (blocks.length > 0) {
    start = Math.min(...blocks.map((block) => block.startMinutes));
    end = Math.max(...blocks.map((block) => block.endMinutes));
    source = "bookings";
  } else {
    start = DEFAULT_START;
    end = DEFAULT_END;
  }
  start = Math.max(DAY_MIN, Math.min(start, DAY_MAX - 60));
  end = Math.min(DAY_MAX, Math.max(end, start + 60));
  if (end - start < 240) {
    const centre = (start + end) / 2;
    start = Math.max(DAY_MIN, Math.floor(centre - 120));
    end = Math.min(DAY_MAX, start + 240);
    start = Math.max(DAY_MIN, end - 240);
  }
  return { startMinutes: start, endMinutes: end, source };
}

/** Shape a deck run-sheet row into a schedule block (same row, plus time). */
export function blockFromRow(
  row: DecisionRunSheetRow & {
    serviceId?: string | null;
    staffId?: string | null;
    bufferBeforeMin?: number | null;
    bufferAfterMin?: number | null;
    confirmDeadline?: string | null;
    updatedAt?: string | null;
    cancelReason?: string | null;
    cancelledAt?: string | null;
  },
  timezone: string,
  nowMs: number,
): ScheduleBlock | null {
  const startMinutes = minutesInTimezone(row.scheduledAt, timezone);
  if (startMinutes === null) return null;
  const duration = typeof row.durationMinutes === "number" ? row.durationMinutes : 30;
  const endMinutes = startMinutes + duration;
  const startMs = Date.parse(row.scheduledAt);
  const endMs = startMs + duration * 60_000;
  const endIso = Number.isFinite(endMs) ? new Date(endMs).toISOString() : row.scheduledAt;
  return {
    id: row.id,
    reference: shortBookingReference(row.id),
    customerName: row.customerName,
    serviceId: typeof row.serviceId === "string" ? row.serviceId : null,
    serviceName: row.serviceName,
    staffId: typeof row.staffId === "string" ? row.staffId : null,
    staffDisplayName: row.staffDisplayName,
    startIso: row.scheduledAt,
    endIso,
    startMinutes,
    endMinutes,
    durationMinutes: typeof row.durationMinutes === "number" ? row.durationMinutes : null,
    bufferBeforeMin:
      typeof row.bufferBeforeMin === "number" ? row.bufferBeforeMin : 0,
    bufferAfterMin: typeof row.bufferAfterMin === "number" ? row.bufferAfterMin : 0,
    status: row.status,
    operationVersion: row.operationVersion,
    confirmDeadline: typeof row.confirmDeadline === "string" ? row.confirmDeadline : null,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
    cancelReason: typeof row.cancelReason === "string" ? row.cancelReason : null,
    cancelledAt: typeof row.cancelledAt === "string" ? row.cancelledAt : null,
    isConflict: false,
    isReleased: row.status === "cancelled",
    waitlistEligible: false,
    isPast: Number.isFinite(endMs) && endMs <= nowMs,
    releasedGroup: null,
  };
}

/** A service is bookable by a staff member when its assigned list is empty
 *  (unassigned — any staff can take it) or contains that staff member. */
export interface ServiceEligibilityRow {
  id: string;
  assigned_staff_ids: string[] | null;
}

export function eligibleServicesForStaff<T extends ServiceEligibilityRow>(
  services: T[],
  staffId: string,
): T[] {
  return services.filter((service) => {
    const team = Array.isArray(service.assigned_staff_ids)
      ? service.assigned_staff_ids
      : [];
    return team.length === 0 || team.includes(staffId);
  });
}

/** Mark the confirmed blocks that genuinely overlap on the same staff. */
export function markConflicts(blocks: ScheduleBlock[]): ScheduleBlock[] {  const candidates = blocks
    .filter((block) => block.status === "confirmed")
    .map((block) => ({
      id: block.id,
      scheduledAt: block.startIso,
      durationMinutes: block.durationMinutes,
      staffKey: block.staffId,
    }));
  const involved = new Set(findOverlappingCandidates(candidates).map((c) => c.id));
  return blocks.map((block) => ({
    ...block,
    isConflict: involved.has(block.id) && involved.size > 1,
  }));
}

export interface OverlapColumnLayout {
  /** Zero-based column inside the block's overlap cluster. */
  column: number;
  /** Number of side-by-side columns in the block's overlap cluster. */
  columns: number;
}

/**
 * Side-by-side layout for blocks that overlap in time within one lane.
 * Blocks sharing a time used to stack pixel-exactly, so only the topmost
 * was clickable (D6). Overlapping blocks are clustered (transitively, by
 * intersecting windows) and given greedy columns inside their cluster, so
 * every block keeps its own clickable strip. Non-overlapping blocks get
 * column 0 of 1 — full lane width, unchanged.
 */
export function layoutOverlappingColumns(
  blocks: Pick<ScheduleBlock, "id" | "startMinutes" | "endMinutes">[],
): Map<string, OverlapColumnLayout> {
  const sorted = [...blocks].sort(
    (a, b) =>
      a.startMinutes - b.startMinutes ||
      a.endMinutes - b.endMinutes ||
      a.id.localeCompare(b.id),
  );
  const layout = new Map<string, OverlapColumnLayout>();
  let cluster: typeof sorted = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    if (cluster.length === 0) return;
    const columnEnds: number[] = [];
    const assigned = new Map<string, number>();
    for (const block of cluster) {
      let column = columnEnds.findIndex((end) => end <= block.startMinutes);
      if (column === -1) {
        column = columnEnds.length;
        columnEnds.push(block.endMinutes);
      } else {
        columnEnds[column] = block.endMinutes;
      }
      assigned.set(block.id, column);
    }
    const columns = columnEnds.length;
    for (const block of cluster) {
      layout.set(block.id, { column: assigned.get(block.id) ?? 0, columns });
    }
    cluster = [];
    clusterEnd = -Infinity;
  };
  for (const block of sorted) {
    if (cluster.length > 0 && block.startMinutes >= clusterEnd) flush();
    cluster.push(block);
    clusterEnd = Math.max(clusterEnd, block.endMinutes);
  }
  flush();
  return layout;
}

/**
 * A released (cancelled) block whose window intersects a live booking on
 * the same staff is refilled: the released slot no longer exists, so the
 * released block clears instead of persisting under (or over) the booking
 * that took its time (D6). A released block with no live overlap stays —
 * it is still a genuine recovery opportunity.
 */
export function dropRefilledReleasedBlocks(blocks: ScheduleBlock[]): ScheduleBlock[] {
  const live = blocks.filter((block) => block.status !== "cancelled");
  return blocks.filter((block) => {
    if (!block.isReleased) return true;
    return !live.some(
      (other) =>
        other.staffId === block.staffId &&
        other.startMinutes < block.endMinutes &&
        block.startMinutes < other.endMinutes,
    );
  });
}

/**
 * Aggregate released slots: several cancelled bookings that released the
 * SAME bookable slot (same staff, same window, same service) collapse
 * into ONE block carrying the count and every underlying cancellation.
 * A lone released block passes through unchanged (releasedGroup stays
 * null). Live blocks pass through untouched, in order.
 *
 * Why: sequential cancellations of one slot are history, not capacity —
 * four cancelled probes of the 09:00 slot are one free slot, not four
 * side-by-side blocks and not a conflict. The merged block's id is a
 * synthetic group id (it is not a booking, so it must never reach a
 * booking-id lookup); its customer name is null (it represents the slot,
 * not one customer); its operation version is null (no booking action
 * applies to a group). The entries sort by cancellation time, earliest
 * first, so the drill-down reads chronologically.
 */
export function aggregateReleasedBlocks(blocks: ScheduleBlock[]): ScheduleBlock[] {
  const groups = new Map<string, ScheduleBlock[]>();
  const order: string[] = [];
  for (const block of blocks) {
    if (!block.isReleased) continue;
    const key = [
      block.staffId ?? "",
      block.startMinutes,
      block.endMinutes,
      block.serviceId ?? "",
    ].join("|");
    const list = groups.get(key);
    if (list) {
      list.push(block);
    } else {
      groups.set(key, [block]);
      order.push(key);
    }
  }
  if (groups.size === 0) return [...blocks];
  const merged = new Map<string, ScheduleBlock>();
  for (const key of order) {
    const list = groups.get(key) ?? [];
    if (list.length === 1) {
      merged.set((list[0] as ScheduleBlock).id, list[0] as ScheduleBlock);
      continue;
    }
    const sorted = [...list].sort(
      (a, b) =>
        (a.cancelledAt ?? "").localeCompare(b.cancelledAt ?? "") ||
        a.id.localeCompare(b.id),
    );
    const first = sorted[0] as ScheduleBlock;
    const groupBlock: ScheduleBlock = {
      ...first,
      id: `released-group:${first.staffId ?? "unassigned"}:${first.startMinutes}:${first.endMinutes}:${first.serviceId ?? "any"}`,
      customerName: null,
      operationVersion: null,
      confirmDeadline: null,
      waitlistEligible: sorted.some((entry) => entry.waitlistEligible),
      releasedGroup: {
        count: sorted.length,
        releases: sorted.map((entry) => ({
          id: entry.id,
          reference: entry.reference,
          customerName: entry.customerName,
          cancelReason: entry.cancelReason,
          cancelledAt: entry.cancelledAt,
        })),
      },
    };
    merged.set(groupBlock.id, groupBlock);
    for (const entry of sorted) merged.set(entry.id, groupBlock);
  }
  // Preserve the input order: a merged group takes the position of its
  // earliest member; duplicates collapse to that one position.
  const seen = new Set<string>();
  const out: ScheduleBlock[] = [];
  for (const block of blocks) {
    const replacement = merged.get(block.id);
    if (!replacement) {
      out.push(block);
      continue;
    }
    if (seen.has(replacement.id)) continue;
    seen.add(replacement.id);
    out.push(replacement);
  }
  return out;
}

/**
 * Distinct free slots among released blocks: the number of bookable
 * slots that opened up, not the number of cancelled rows. Two cancelled
 * bookings of the same slot count once. Pure; released blocks are
 * expected to be aggregated already, but the key count is exact either
 * way.
 */
export function countDistinctReleasedSlots(blocks: ScheduleBlock[]): number {
  const keys = new Set<string>();
  for (const block of blocks) {
    if (!block.isReleased) continue;
    keys.add(
      [
        block.staffId ?? "",
        block.startMinutes,
        block.endMinutes,
        block.serviceId ?? "",
      ].join("|"),
    );
  }
  return keys.size;
}

/** Short company-local date ("Nov 27") for an ISO instant, or null. */
export function formatCompanyShortDate(iso: string, timezone: string): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "short",
      day: "numeric",
    }).format(new Date(ms));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Workline derivation — pure, from the same rows the schedule renders.
// ---------------------------------------------------------------------------

export interface WorklineInput {
  blocks: ScheduleBlock[];
  releasedBlocks: ScheduleBlock[];
  /** Waiting waitlist entries touching the viewed day (name + window only). */
  waiting: { id: string; customerName: string; preferredFrom: string | null; preferredTo: string | null }[];
  /** Failed reminder attempts for the viewed day's bookings. */
  reminderFailures: { id: string; bookingId: string; channel: string; waveKey: string; error: string | null }[];
  nowMs: number;
  isToday: boolean;
  isPastDay: boolean;
  timezone: string;
  /** True when the surface may show customer names (owner). Staff see
   *  "Customer booking" instead. */
  showCustomerNames: boolean;
}

/**
 * D7 — own-customers-only name rule. A staff member sees a customer's
 * identifiable name only for appointments assigned to that staff member.
 * The owner (includeCustomerNames) sees every name. A staff feed passes
 * its viewerStaffId; a row matches only when its staff assignment is the
 * viewer. Anything else — including a viewer whose staff identity could
 * not be resolved — is masked to null (fail closed). Pure, so the rule
 * is unit-testable without the server composer.
 */
export function scheduleCustomerNameForRow(args: {
  includeCustomerNames: boolean;
  viewerStaffId?: string | null;
  rowStaffId?: string | null;
  rowAssignedStaffIds?: string[] | null;
  customerName?: string | null;
}): string | null {
  if (args.includeCustomerNames) return args.customerName ?? null;
  if (args.viewerStaffId != null && args.rowStaffId != null && args.viewerStaffId === args.rowStaffId) {
    return args.customerName ?? null;
  }
  // Complete assignment model (D7 / WS33 parity): a secondary assignee
  // is an assignee — the name rule matches on assigned_staff_ids too.
  if (
    args.viewerStaffId != null &&
    Array.isArray(args.rowAssignedStaffIds) &&
    args.rowAssignedStaffIds.includes(args.viewerStaffId)
  ) {
    return args.customerName ?? null;
  }
  return null;
}

function blockTitle(block: ScheduleBlock, showCustomerNames: boolean): string {
  const who = showCustomerNames
    ? block.customerName || "Customer booking"
    : "Customer booking";
  const what = block.serviceName || "Appointment";
  return `${who} · ${what}`;
}

export function deriveWorkline(input: WorklineInput): WorklineEvent[] {
  const { blocks, releasedBlocks, waiting, reminderFailures, nowMs, isToday, isPastDay } = input;
  const events: WorklineEvent[] = [];
  const active = blocks.filter(
    (block) => block.status === "pending" || block.status === "confirmed",
  );
  const timeLabel = (minutes: number): string => minutesToClock(minutes);
  // A booking appears in exactly ONE Workline section. The ids shown in
  // In progress are remembered so a pending appointment happening now is
  // not repeated in Needs attention.
  const shownInProgress = new Set<string>();

  if (isToday && !isPastDay) {
    for (const block of active) {
      const startMs = Date.parse(block.startIso);
      const endMs = startMs + (block.durationMinutes ?? 30) * 60_000;
      if (Number.isFinite(startMs) && startMs <= nowMs && nowMs < endMs) {
        shownInProgress.add(block.id);
        events.push({
          id: `now-${block.id}`,
          section: "now",
          kind: "in-progress",
          title: blockTitle(block, input.showCustomerNames),
          detail: `In progress now · ends ${timeLabel(block.endMinutes)}`,
          bookingId: block.id,
          severity: "medium",
          timeMinutes: block.startMinutes,
          timeLabel: timeLabel(block.startMinutes),
        });
      } else if (
        Number.isFinite(startMs) &&
        startMs > nowMs &&
        startMs - nowMs <= SCHEDULE_STARTING_SOON_MS
      ) {
        shownInProgress.add(block.id);
        events.push({
          id: `soon-${block.id}`,
          section: "now",
          kind: "starting-soon",
          title: blockTitle(block, input.showCustomerNames),
          detail: `Starts in ${Math.max(1, Math.round((startMs - nowMs) / 60_000))} min · ${block.staffDisplayName ?? "Unassigned"}`,
          bookingId: block.id,
          severity: "medium",
          timeMinutes: block.startMinutes,
          timeLabel: timeLabel(block.startMinutes),
        });
      }
    }
  }

  // NEXT — confirmed appointments coming up (after now on today, from the
  // day start on a future day), then recovery work. A pending appointment
  // is NOT listed here: it lives once, in Needs attention, with its
  // confirmation status and action. A block already in NOW as in-progress
  // or starting-soon is not repeated here.
  const upcoming = active
    .filter((block) => block.status === "confirmed" && !shownInProgress.has(block.id))
    .filter((block) => {
      if (isPastDay) return false;
      const startMs = Date.parse(block.startIso);
      if (!Number.isFinite(startMs)) return false;
      if (!isToday) return true;
      return startMs > nowMs + SCHEDULE_STARTING_SOON_MS;
    })
    .sort((a, b) => a.startMinutes - b.startMinutes)
    .slice(0, 3);
  for (const block of upcoming) {
    events.push({
      id: `next-${block.id}`,
      section: "next",
      kind: "upcoming",
      title: blockTitle(block, input.showCustomerNames),
      detail: `${block.serviceName ?? "Appointment"} · ${block.staffDisplayName ?? "Unassigned"}`,
      bookingId: block.id,
      severity: "low",
      timeMinutes: block.startMinutes,
      timeLabel: timeLabel(block.startMinutes),
    });
  }

  // Recovery: a released slot somebody is waiting for is upcoming work,
  // not a risk.
  const eligibleReleased = releasedBlocks.filter((block) => block.waitlistEligible);
  for (const block of eligibleReleased) {
    const count = block.releasedGroup?.count ?? 1;
    events.push({
      id: `recover-${block.id}`,
      section: "next",
      kind: "recovery-opportunity",
      title: `Released slot can be refilled`,
      detail:
        count > 1
          ? `${timeLabel(block.startMinutes)}–${timeLabel(block.endMinutes)} · ${block.serviceName ?? "Appointment"} · ${count} cancellations released this slot — someone is waiting for this day`
          : `${timeLabel(block.startMinutes)}–${timeLabel(block.endMinutes)} · ${block.serviceName ?? "Appointment"} · someone is waiting for this day`,
      bookingId: block.id,
      severity: "medium",
      timeMinutes: block.startMinutes,
      timeLabel: timeLabel(block.startMinutes),
    });
  }

  // Waiting entries with no released slot yet — unmet demand, stated once.
  if (waiting.length > 0 && eligibleReleased.length === 0) {
    events.push({
      id: "waitlist-waiting",
      section: "next",
      kind: "waitlist-waiting",
      title:
        waiting.length === 1
          ? "1 person waiting for an opening"
          : `${waiting.length} people waiting for an opening`,
      detail: "No released slot on this day yet — the next cancellation can refill from the waitlist.",
      bookingId: null,
      severity: "low",
      timeMinutes: null,
      timeLabel: null,
    });
  }

  // AT RISK — conflicts first, then pending confirmations (at-risk first),
  // then failed reminders, then released slots nobody is waiting for.
  const conflictBlocks = blocks.filter((block) => block.isConflict);
  if (conflictBlocks.length > 1) {
    const first = [...conflictBlocks].sort((a, b) => a.startMinutes - b.startMinutes);
    events.push({
      id: "conflict",
      section: "at-risk",
      kind: "conflict",
      title: `${conflictBlocks.length} overlapping bookings`,
      detail: `${first.map((block) => `${block.staffDisplayName ?? "Unassigned"} ${timeLabel(block.startMinutes)}`).join(", ")} — two appointments claim the same time`,
      bookingId: first[0]?.id ?? null,
      severity: "high",
      timeMinutes: first[0]?.startMinutes ?? null,
      timeLabel: first[0] ? timeLabel(first[0].startMinutes) : null,
    });
  }

  const pending = blocks
    .filter((block) => block.status === "pending" && !shownInProgress.has(block.id))
    .map((block) => {
      const deadlineMs = block.confirmDeadline ? Date.parse(block.confirmDeadline) : NaN;
      const updatedMs = block.updatedAt ? Date.parse(block.updatedAt) : NaN;
      const deadlinePassed = Number.isFinite(deadlineMs) && deadlineMs <= nowMs;
      const waitingTooLong =
        Number.isFinite(updatedMs) && nowMs - updatedMs > SCHEDULE_PENDING_AT_RISK_MS;
      return { block, deadlineMs, deadlinePassed, waitingTooLong };
    })
    .sort((a, b) => {
      const rank = (entry: (typeof a)): number =>
        entry.deadlinePassed || entry.waitingTooLong ? 0 : 1;
      return rank(a) - rank(b) || a.block.startMinutes - b.block.startMinutes;
    });
  for (const { block, deadlineMs, deadlinePassed } of pending) {
    const deadlineMinutes =
      Number.isFinite(deadlineMs) && block.confirmDeadline
        ? minutesInTimezone(block.confirmDeadline, input.timezone)
        : null;
    // The deadline carries its own date: a deadline from a previous day
    // must say so, and a passed deadline must say it is overdue (D3).
    // The appointment start time is NOT repeated here — the workline
    // already renders it as the event's time label, which is what
    // produced "Confirm by 14:00 · 14:00".
    const deadlineDate =
      block.confirmDeadline !== null
        ? formatCompanyShortDate(block.confirmDeadline, input.timezone)
        : null;
    const deadlineClock = deadlineMinutes !== null ? minutesToClock(deadlineMinutes) : null;
    const deadlineLabel =
      deadlineDate !== null && deadlineClock !== null
        ? `${deadlineDate}, ${deadlineClock}`
        : deadlineClock;
    // Every pending item states what happened AND what the business can
    // do. A deadline that was never set is stated as absent — never
    // invented — and the next action is still the booking itself: open
    // it to confirm or follow up with the customer.
    const detail = deadlinePassed
      ? deadlineLabel
        ? `Confirmation deadline passed · ${deadlineLabel} — open the booking to confirm it or follow up with the customer.`
        : `Confirmation deadline passed — open the booking to confirm it or follow up with the customer.`
      : deadlineLabel
        ? `Confirm by ${deadlineLabel} — open the booking to confirm it.`
        : `Awaiting confirmation — no deadline was set. Open the booking to confirm it or follow up with the customer.`;
    events.push({
      id: `pending-${block.id}`,
      section: "at-risk",
      kind: "pending-confirmation",
      title: blockTitle(block, input.showCustomerNames),
      detail,
      bookingId: block.id,
      severity: deadlinePassed ? "high" : "medium",
      timeMinutes: block.startMinutes,
      timeLabel: timeLabel(block.startMinutes),
    });
  }

  for (const failure of reminderFailures) {
    const block = blocks.find((candidate) => candidate.id === failure.bookingId);
    const channelWord =
      failure.channel === "sms"
        ? "text message"
        : failure.channel === "email"
          ? "email"
          : failure.channel || "message";
    events.push({
      id: `reminder-${failure.id}`,
      section: "at-risk",
      kind: "reminder-failed",
      title: `Reminder failed`,
      detail: `${block ? blockTitle(block, input.showCustomerNames) : "Booking"} · the ${channelWord} reminder could not be sent. Open the booking to follow up.${failure.error ? ` (${failure.error.slice(0, 120)})` : ""}`,
      bookingId: failure.bookingId,
      severity: "medium",
      timeMinutes: block?.startMinutes ?? null,
      timeLabel: block ? timeLabel(block.startMinutes) : null,
    });
  }

  for (const block of releasedBlocks.filter((candidate) => !candidate.waitlistEligible)) {
    const count = block.releasedGroup?.count ?? 1;
    events.push({
      id: `released-${block.id}`,
      section: "at-risk",
      kind: "released-unfilled",
      title: `Slot open again`,
      detail:
        count > 1
          ? `${timeLabel(block.startMinutes)}–${timeLabel(block.endMinutes)} · ${block.serviceName ?? "Appointment"} · ${count} cancellations released this slot — it can be booked again.`
          : `${timeLabel(block.startMinutes)}–${timeLabel(block.endMinutes)} · ${block.serviceName ?? "Appointment"} — the booking was cancelled and the slot can be booked again.`,
      bookingId: block.id,
      severity: "low",
      timeMinutes: block.startMinutes,
      timeLabel: timeLabel(block.startMinutes),
    });
  }

  return events;
}

// ---------------------------------------------------------------------------
// Local visual fixture — DEV-only preview feed from deck rows.
// ---------------------------------------------------------------------------

/**
 * Build a schedule feed from deck rows for the DEV-only local visual
 * fixture (no server, no authority data). Lanes group by staff display
 * name, working windows span each lane's blocks, and capacity is honestly
 * "none-configured" — the fixture has no authority to speak for it.
 */
export function scheduleFeedFromDeckRows(
  deck: {
    companyName: string | null;
    companySlug: string | null;
    companyTimezone: string | null;
    viewedDay: string;
    isToday: boolean;
    hasAnyBookings: boolean;
    runSheet: DecisionRunSheetRow[];
    cancelledRows: DecisionRunSheetRow[];
    fetchedAt: string;
  },
  nowMs: number,
): ScheduleFeed {
  const timezone = deck.companyTimezone ?? "UTC";
  const rows = [...deck.runSheet, ...deck.cancelledRows];
  const blocks = rows
    .map((row) => blockFromRow(row, timezone, nowMs))
    .filter((block): block is ScheduleBlock => block !== null);
  const conflicted = aggregateReleasedBlocks(dropRefilledReleasedBlocks(markConflicts(blocks)));
  const byStaff = new Map<string, ScheduleBlock[]>();
  for (const block of conflicted) {
    const key = block.staffDisplayName ?? "Unassigned";
    const list = byStaff.get(key) ?? [];
    list.push(block);
    byStaff.set(key, list);
  }
  const lanes: ScheduleLane[] = [...byStaff.entries()].map(([name, laneBlocks]) => {
    const start = Math.min(...laneBlocks.map((block) => block.startMinutes));
    const end = Math.max(...laneBlocks.map((block) => block.endMinutes));
    return {
      staffId: `fixture-${name}`,
      staffDisplayName: name,
      workingWindows: [{ startMinutes: start, endMinutes: end }],
      timeOffSpans: [],
      closedByOverride: false,
      capacityState: "none-configured" as const,
      freeIntervals: [],
      blocks: laneBlocks,
    };
  });
  const releasedBlocks = conflicted.filter((block) => block.isReleased);
  const range = deriveDayRange(
    lanes.flatMap((lane) => lane.workingWindows),
    conflicted,
  );
  return {
    companyName: deck.companyName,
    companySlug: deck.companySlug,
    companyTimezone: deck.companyTimezone,
    viewedDay: deck.viewedDay,
    isToday: deck.isToday,
    isPastDay: false,
    rangeStartMinutes: range.startMinutes,
    rangeEndMinutes: range.endMinutes,
    rangeSource: range.source,
    lanes,
    releasedBlocks,
    nextUpcoming: null,
    nextWorkingDay: null,
    hasAnyBookings: deck.hasAnyBookings,
    nowIso: new Date(nowMs).toISOString(),
    workline: deriveWorkline({
      blocks: conflicted,
      releasedBlocks,
      waiting: [],
      reminderFailures: [],
      nowMs,
      isToday: deck.isToday,
      isPastDay: false,
      timezone,
      showCustomerNames: true,
    }),
    partial: false,
    capacityPartial: false,
    secondaryTruncated: false,
    sheetFailed: false,
    fetchedAt: deck.fetchedAt,
  };
}
