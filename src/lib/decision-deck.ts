/**
 * QUE Step 2 — Today run sheet contract.
 *
 * DECISION_DECK_CONTRACT_VERSION "6.1.0"
 *
 * The owner's home page is a live business run sheet, not a metrics
 * homepage (QUE dashboard visual/UX plan §2). One composition, in order:
 *
 *   1. Header — "Today", the viewed day in the company timezone, business
 *      context, date navigation (previous / next / back to today), and ONE
 *      primary action: New booking.
 *   2. Day summary — ONE compact line of real, day-scoped counts:
 *      appointments · awaiting confirmation · open opportunities. The
 *      counts are the same bookings the schedule below shows, so the line
 *      and the sheet can never disagree. No KPI cards.
 *   3. Schedule (65–70%) — chronological run sheet: time, customer,
 *      service, staff, state, next action.
 *   4. Needs attention (30–35%) — a short queue ordered by urgency:
 *      capacity conflict, pending confirmations, released slots, waitlist
 *      recovery. Every item explains what happened and offers one useful
 *      next action on a sanctioned route.
 *
 * Honesty rules, in plain language:
 *
 *   1. Every count is scoped to ONE company calendar day — the viewed day,
 *      navigable with the date controls. "Today" is the company's today;
 *      any other viewed day is that date in the company timezone. The
 *      summary, the schedule, the conflict probe, and the attention queue
 *      all read the same viewed-day bounds.
 *
 *   2. Exactly three decision priorities exist, and all three are backed by
 *      verified sources. "awaiting-confirmation" comes from the pending
 *      bookings count on the viewed day. "capacity-conflict" comes from
 *      genuinely overlapping confirmed bookings in the viewed company day:
 *      same staff, intersecting [start, start+duration) windows, more than
 *      one booking involved. "calm" is the residual state — it only renders
 *      when both real counts are clear, never as a decorative default.
 *
 *   3. Two TODO-listed kinds are deliberately absent: "unanswered customer
 *      inquiry" and "payment exception". There is no owner-level source for
 *      either (the support inbox is super-admin-scoped; bookings carries no
 *      payment status). Until a verified source exists, inventing the kind
 *      is a contract violation — the audit enforces this by rejecting any
 *      fourth priority and any payment item without a source.
 *
 *   4. "Open opportunities" means released slots: cancelled bookings on the
 *      viewed day, counted as DISTINCT free slots. Several cancelled
 *      bookings of the same slot (same staff, same time, same service)
 *      are one open slot, not several — the count is the number of
 *      distinct slots that opened up and can still be recovered. A slot
 *      a live booking has already refilled is not open. It is never an
 *      availability estimate and never counts a slot twice.
 *
 *   5. The waitlist item names a real waiting entry and its preferred
 *      window. Offers are recorded by the confirm/release sweep or
 *      manually from Recovery; an offer expires after the business hold
 *      setting but never reserves the slot, and delivery depends on
 *      enabled channels (off in beta) — the copy must say exactly that,
 *      never that QUE "holds" the slot for the waiter.
 *
 *   6. Vanity metrics are forbidden from the Today surface: revenue,
 *      growth, ratings, income, profit, and any performance number that
 *      does not change today's decision. The forbidden-token audit pins
 *      this — the component source that renders Today must not contain
 *      them.
 *
 *   7. Run sheet rows carry the booking's real customer name and booking id
 *      (owner surface only: the deck is owner-authenticated, and the owner
 *      already sees every customer name on the bookings page and the
 *      calendar day panel). Email, phone, and question answers stay off
 *      the wire — a name and a short reference identify the work; a contact
 *      list is not the schedule's job. A row whose booking carries no name
 *      renders the "Customer booking" fallback, never a fabricated name.
 *
 *   8. Times, booking references, currency, and counts render in
 *      JetBrains Mono 14/500 tabular (typography contract 2.3.0) on Today
 *      surfaces.
 *
 *   9. Today renders in the brand contract tokens (brand.ts 2.1.0):
 *      --que-* values from src/styles.css :root. The --ds-/--ws- token
 *      layers were retired by the Workspace Design contract build.
 *
 *   10. Selecting a run sheet row opens its appointment detail in a drawer
 *      over the schedule (plan section 4: detail without losing schedule
 *      context), never by navigating away. The drawer shows the real
 *      booking state and only the actions the governed transitions allow
 *      (drawerActionsFor): the operator transitions from booking-lifecycle
 *      plus the reason-required operator cancel — and only when the row
 *      carries its operation version, so a version the server cannot vouch
 *      for can never be acted on. No action is shown that the backend
 *      cannot perform.
 *
 * @module src/lib/decision-deck
 */

// The deck shares the governed signal palette with the Workline so the two
// surfaces speak in one color language — coral/aqua/amber/blue, closed.
export { WORKLINE_TONES } from "./workline-signature";

import { DEFAULT_WAITLIST_HOLD_MINUTES } from "./confirm-release-config";
import { operatorNextStatuses, type BookingLifecycleStatus } from "./booking-lifecycle";
import { canAuthorizedOperatorCancelBooking } from "./booking-cancellation";

export const DECISION_DECK_CONTRACT_VERSION = "6.1.0";

// Contract 6.1.0 (Step 2 — Today run sheet): the decision-first composition
// is replaced by the plan §2 composition. The lead decision, the KPI strip,
// the Tomorrow preview, the breakdowns, the quick-action row, and the
// content-operations footer are gone. The deck is now day-navigable
// (optional `day` input, YYYY-MM-DD in the company timezone); the counts
// are scoped to the viewed day; the attention queue is built by
// buildAttentionItems from verified counts and rows; the summary line is
// built by buildDaySummary. The priority model (conflict outranks awaiting,
// calm is the residual) still governs attention order. The 6.1.0 fix-up
// adds the appointment detail drawer (F1) and the row operation version.

// ---------------------------------------------------------------------------
// 1. Decision priorities — closed set of three, all source-backed.
// ---------------------------------------------------------------------------

/**
 * The complete set of owner decision priorities. Closed by design: a fourth
 * kind is only permitted when a verified data source and a copy entry both
 * exist in this module. See the honesty rules above.
 */
export const DECISION_PRIORITIES = ["awaiting-confirmation", "capacity-conflict", "calm"] as const;

export type DecisionPriority = (typeof DECISION_PRIORITIES)[number];

/**
 * Priority evaluation order. The deck leads with the FIRST kind that has
 * real signal; "calm" is the residual and always evaluates last. Conflict
 * outranks awaiting confirmation: two confirmed bookings colliding in the
 * same window is a scheduling problem that a simple confirmation cannot fix.
 */
export const DECISION_PRIORITY_ORDER = [
  "capacity-conflict",
  "awaiting-confirmation",
  "calm",
] as const satisfies readonly DecisionPriority[];

/** The verified inputs the priority model consumes — counts and booleans only. */
export interface DecisionInput {
  /** Exact count of bookings with status "pending" for the owner's company on the viewed day. */
  awaitingCount: number;
  /** True when two or more confirmed bookings genuinely overlap on the viewed day (same staff, intersecting windows). */
  hasConflict: boolean;
  /** True when no bookings exist at all on the viewed day (the genuinely empty surface). */
  isEmpty: boolean;
}

/**
 * Governs which priority the deck leads with. Pure: no I/O, no randomness.
 * Returns the highest-ranked priority with real signal; "calm" only when
 * neither real signal exists. `isEmpty` suppresses "awaiting-confirmation"
 * (there is nothing awaiting when there is nothing scheduled) but does not
 * suppress conflict — an empty schedule cannot conflict either, so the
 * result resolves to "calm" with the empty-surface rendering path.
 *
 * Defence-in-depth note: the server computes `isEmpty` with
 * isDeckDayEmpty, which is false whenever `awaitingCount > 0`, so this
 * guard cannot fire from a server-produced input — it exists for
 * inconsistent inputs (a caller passing awaiting work on an "empty" day),
 * where suppressing the wait is the conservative reading. Pinned by test.
 */
export function deriveTopDecision(input: DecisionInput): DecisionPriority {
  if (!input || typeof input !== "object") return "calm";
  const awaiting = typeof input.awaitingCount === "number" ? input.awaitingCount : 0;
  const conflict = Boolean(input.hasConflict);
  const isEmpty = Boolean(input.isEmpty);

  if (conflict) return "capacity-conflict";
  if (awaiting > 0 && !isEmpty) return "awaiting-confirmation";
  return "calm";
}

/**
 * The server's empty-day rule: no active bookings on the viewed day, no
 * pending work on it, and no run-sheet rows. The three terms are one
 * predicate so the `isEmpty` wire field and the deriveTopDecision guard
 * can never disagree about what "empty" means — in particular, a day
 * with awaiting work is never empty, which is what makes the guard in
 * deriveTopDecision unreachable from server inputs (see above).
 */
export function isDeckDayEmpty(input: {
  appointmentsCount: number;
  awaitingCount: number;
  rowCount: number;
}): boolean {
  if (!input || typeof input !== "object") return true;
  const appointments = typeof input.appointmentsCount === "number" ? input.appointmentsCount : 0;
  const awaiting = typeof input.awaitingCount === "number" ? input.awaitingCount : 0;
  const rows = typeof input.rowCount === "number" ? input.rowCount : 0;
  return appointments === 0 && awaiting === 0 && rows === 0;
}

/**
 * Pins the inputs a caller may pass. Anything not shaped like DecisionInput
 * is a programming error, not a data case — the deck must not render a
 * decision on unverifiable inputs.
 */
export function validateDecisionInput(value: unknown): value is DecisionInput {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (typeof record.awaitingCount !== "number") return false;
  if (!Number.isFinite(record.awaitingCount)) return false;
  if (record.awaitingCount < 0) return false;
  if (typeof record.hasConflict !== "boolean") return false;
  if (typeof record.isEmpty !== "boolean") return false;
  return true;
}

// ---------------------------------------------------------------------------
// 2. Attention queue — ordered by urgency, built from verified data only.
// ---------------------------------------------------------------------------

/**
 * The attention queue's closed set of kinds, in urgency order: a scheduling
 * failure first, then customers waiting on the owner, then a delivery
 * failure on today's work (a reminder that failed to send — the
 * reminders table is a verified source), then recoverable capacity, then
 * waitlist recovery. Payment exceptions are deliberately absent:
 * bookings carries no payment status, so there is no verified source —
 * see honesty rule 3.
 */
export const ATTENTION_ITEM_KINDS = [
  "capacity-conflict",
  "awaiting-confirmation",
  "reminder-failed",
  "released-slots",
  "waitlist-recovery",
] as const;

export type AttentionItemKind = (typeof ATTENTION_ITEM_KINDS)[number];

/** A waitlist entry waiting for a slot. Name + preferred window only —
 * email, phone, and notify tokens stay off the wire. */
export interface WaitlistWaitingRow {
  id: string;
  customerName: string;
  preferredFrom: string | null;
  preferredTo: string | null;
}

/** A reminder that failed to send for one of the viewed day's bookings.
 * The booking is named by its scheduled time and customer name (both
 * from the day's rows); the channel and the recorded delivery error say
 * what failed. No contact detail rides along. */
export interface ReminderFailedRow {
  bookingId: string;
  scheduledAt: string | null;
  customerName: string | null;
  channel: string;
  error: string | null;
}

/** The verified inputs the attention queue consumes — counts and rows only. */
export interface AttentionItemInput {
  hasConflict: boolean;
  conflictRows: DecisionRunSheetRow[];
  awaitingCount: number;
  /** Oldest pending booking's updated_at on the viewed day, or null when none is pending. */
  oldestPendingAt: string | null;
  /** Failed reminders on the viewed day's bookings. */
  reminderFailedCount?: number;
  reminderFailedRows?: ReminderFailedRow[];
  /** Cancelled bookings on the viewed day — the released slots. */
  releasedCount: number;
  releasedRows: DecisionRunSheetRow[];
  /**
   * Distinct cancelled-slot groups among ALL of the viewed day's
   * cancelled bookings (the uncapped set), used for the released detail's
   * remainder math — the capped display rows alone understate how many
   * slots the detail has not listed. Absent for callers that only carry
   * the capped rows; the detail then falls back to the count.
   */
  releasedGroupCount?: number;
  /** Waiting waitlist entries whose preferred window touches the viewed day. */
  waitingCount: number;
  waitingRows: WaitlistWaitingRow[];
  /**
   * Company timezone (IANA name). When present, the times inside attention
   * details render company-local 24-hour, agreeing with the schedule axis
   * (D2); when absent the legacy viewer-local 12-hour form is kept so
   * callers without a zone do not break.
   */
  companyTimezone?: string | null;
}

/** One attention item: what happened, in plain language, plus one useful next action. */
export interface AttentionItem {
  kind: AttentionItemKind;
  title: string;
  detail: string;
  actionLabel: string;
  actionPath: (typeof ATTENTION_ACTION_PATHS)[number];
}

/** Sanctioned attention destinations — closed set, no invented routes. */
export const ATTENTION_ACTION_PATHS = ["/dashboard/bookings", "/dashboard/calendar"] as const;

export function isValidAttentionActionPath(
  value: string,
): value is (typeof ATTENTION_ACTION_PATHS)[number] {
  return (ATTENTION_ACTION_PATHS as readonly string[]).includes(value);
}

/**
 * The clock for a time inside an attention detail: company-local 24-hour
 * when the zone is known, the legacy viewer-local 12-hour form otherwise.
 * One place, so the three detail builders cannot drift apart.
 */
function detailTime(iso: string, companyTimezone?: string | null): string {
  if (companyTimezone) return formatCompanyWhen(iso, companyTimezone).time;
  return formatWhen(iso).time;
}

/**
 * Names the conflicting bookings, e.g.
 * "Staff A — Consultation 4:00 PM overlaps Consultation 4:30 PM".
 * The server returns the involved rows chronologically, and the first two
 * always overlap each other (see findOverlappingCandidates), so they are
 * the pair to name; further involved rows are counted, not listed.
 * With a company timezone the times are company-local 24-hour
 * ("Consultation 14:00 overlaps Consultation 14:30").
 */
export function conflictSummary(
  rows: DecisionRunSheetRow[],
  companyTimezone?: string | null,
): string | null {
  if (rows.length < 2) return null;
  const [first, second] = rows;
  const label = (row: DecisionRunSheetRow) =>
    `${row.serviceName || "Customer booking"} ${detailTime(row.scheduledAt, companyTimezone)}`;
  const staff = first.staffDisplayName || second.staffDisplayName;
  const extra = rows.length > 2 ? ` · +${rows.length - 2} more` : "";
  return `${staff ? `${staff} — ` : ""}${label(first)} overlaps ${label(second)}${extra}`;
}

/**
 * How long the oldest pending booking has been waiting, in plain language.
 * Pure: `nowMs` is a parameter so tests can pin the wording. Null when the
 * stamp is missing or unparseable — the item then carries no waiting claim.
 */
export function waitingDurationLabel(oldestPendingAt: string | null, nowMs: number): string | null {
  if (!oldestPendingAt) return null;
  const at = Date.parse(oldestPendingAt);
  if (!Number.isFinite(at)) return null;
  const hours = Math.floor(Math.max(0, nowMs - at) / 3_600_000);
  if (hours < 1) return "less than an hour";
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

const compactDayFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

/** "Nov 20, 1:30 PM – 2:30 PM" for a same-day preferred window; falls back
 * to the long form when the window spans days or the end is unknown. With
 * a company timezone the window is company-local 24-hour
 * ("Nov 20, 13:30 – 14:30"), agreeing with the schedule axis (D2). */
function formatPreferredWindow(
  row: WaitlistWaitingRow,
  companyTimezone?: string | null,
): string | null {
  if (!row.preferredFrom) return null;
  const from = new Date(row.preferredFrom);
  if (Number.isNaN(from.getTime())) return null;
  // An invalid zone falls back to the legacy viewer-local form, never a
  // throw inside the attention queue (same rule as formatCompanyWhen).
  let tz: string | null = null;
  if (companyTimezone) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: companyTimezone }).format(from);
      tz = companyTimezone;
    } catch {
      tz = null;
    }
  }
  if (tz) {
    const fmtDay = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: tz,
    });
    const fmtTime = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: tz,
    });
    if (!row.preferredTo) return `${fmtDay.format(from)} ${fmtTime.format(from)}`;
    const to = new Date(row.preferredTo);
    if (Number.isNaN(to.getTime())) return `${fmtDay.format(from)} ${fmtTime.format(from)}`;
    if (fmtDay.format(from) === fmtDay.format(to)) {
      return `${fmtDay.format(from)}, ${fmtTime.format(from)} – ${fmtTime.format(to)}`;
    }
    return `${fmtDay.format(from)} ${fmtTime.format(from)} – ${fmtDay.format(to)} ${fmtTime.format(to)}`;
  }
  const fromWhen = formatWhen(row.preferredFrom);
  if (!row.preferredTo) return `${fromWhen.day} ${fromWhen.time}`;
  const to = new Date(row.preferredTo);
  if (Number.isNaN(to.getTime())) return `${fromWhen.day} ${fromWhen.time}`;
  const toWhen = formatWhen(row.preferredTo);
  const sameDay = compactDayFormatter.format(from) === compactDayFormatter.format(to);
  if (sameDay) return `${compactDayFormatter.format(from)}, ${fromWhen.time} – ${toWhen.time}`;
  return `${fromWhen.day} ${fromWhen.time} – ${toWhen.day} ${toWhen.time}`;
}

function releasedDetail(
  rows: DecisionRunSheetRow[],
  count: number,
  companyTimezone?: string | null,
  releasedGroupCount?: number,
): string {
  const groups = groupReleasedRows(rows);
  const shown = groups.slice(0, 3).map((group) => {
    const time = detailTime(group.scheduledAt, companyTimezone);
    if (group.rows.length === 1) {
      const name = group.rows[0]?.customerName || "Customer booking";
      return `${time} · ${name} cancelled`;
    }
    return `${time} · ${group.rows.length} cancellations`;
  });
  // The remainder is the free slots beyond the ones listed: `count` is
  // the uncapped free-slot total, and the uncapped group count bounds it
  // by the distinct cancelled slots (a refilled slot is a group but not
  // a free slot). The old math subtracted the CAPPED group count, so past
  // 10 cancellations it overstated the remainder — the capped rows are
  // not the total.
  const total =
    typeof releasedGroupCount === "number" && Number.isFinite(releasedGroupCount)
      ? Math.min(count, Math.max(0, Math.floor(releasedGroupCount)))
      : count;
  const extraSlots = Math.max(0, total - shown.length);
  const parts = [...shown];
  if (extraSlots > 0) {
    parts.push(`and ${extraSlots} more slot${extraSlots === 1 ? "" : "s"}`);
  }
  const list = parts.join("; ");
  return `${list} — ${count === 1 ? "the slot is" : "the slots are"} open again.`;
}

/**
 * Groups cancelled rows by the slot they released (staff + start +
 * duration). Several cancellations of one slot form one group; a lone
 * cancellation is a group of one. The key is the staff ID — two staff
 * sharing a display name, or a renamed staff member, must never merge
 * or split groups the count disagrees with (the count helper keys on
 * staff id too). Rows without an id fall back to the display name so
 * older callers still group deterministically. Pure.
 */
export function groupReleasedRows(rows: DecisionRunSheetRow[]): {
  staffId: string | null;
  staffDisplayName: string | null;
  scheduledAt: string;
  durationMinutes: number | null;
  rows: DecisionRunSheetRow[];
}[] {
  const groups = new Map<
    string,
    {
      staffId: string | null;
      staffDisplayName: string | null;
      scheduledAt: string;
      durationMinutes: number | null;
      rows: DecisionRunSheetRow[];
    }
  >();
  for (const row of rows) {
    const key = [
      row.staffId ?? row.staffDisplayName ?? "",
      row.scheduledAt,
      typeof row.durationMinutes === "number" ? row.durationMinutes : 30,
    ].join("|");
    const group = groups.get(key);
    if (group) {
      group.rows.push(row);
    } else {
      groups.set(key, {
        staffId: row.staffId ?? null,
        staffDisplayName: row.staffDisplayName,
        scheduledAt: row.scheduledAt,
        durationMinutes: row.durationMinutes,
        rows: [row],
      });
    }
  }
  return [...groups.values()].sort((a, b) => {
    const ta = Date.parse(a.scheduledAt);
    const tb = Date.parse(b.scheduledAt);
    if (ta !== tb) return ta - tb;
    return (a.staffDisplayName ?? "").localeCompare(b.staffDisplayName ?? "");
  });
}

/**
 * Distinct cancelled-slot groups among a set of cancelled bookings —
 * the uncapped group total the released detail's remainder math needs.
 * Same key rule as groupReleasedRows (staff id, start, duration with the
 * 30-minute default), without the refilled-slot exclusion
 * countDistinctReleasedSlots applies. Pure.
 */
export function countDistinctSlotGroups(
  rows: {
    scheduledAt: string;
    durationMinutes: number | null;
    staffKey: string | null;
  }[],
): number {
  const keys = new Set<string>();
  for (const row of rows) {
    if (typeof row.scheduledAt !== "string" || row.scheduledAt.length === 0) continue;
    keys.add(
      [
        typeof row.staffKey === "string" ? row.staffKey : "",
        row.scheduledAt,
        typeof row.durationMinutes === "number" ? row.durationMinutes : 30,
      ].join("|"),
    );
  }
  return keys.size;
}

/**
 * Distinct free slots among cancelled bookings: the number of bookable
 * slots that opened up, not the number of cancelled rows. A cancelled
 * booking whose window a live booking on the same staff already
 * occupies is refilled — it is not open. Pure: instants compare as
 * absolute time, so no timezone math is needed. A cancelled row with no
 * staff or no duration falls back to the 30-minute default window and
 * still groups with an identical row.
 */
export function countDistinctReleasedSlots(
  cancelled: {
    scheduledAt: string;
    durationMinutes: number | null;
    staffKey: string | null;
  }[],
  live: {
    scheduledAt: string;
    durationMinutes: number | null;
    staffKey: string | null;
  }[],
): number {
  const windowOf = (row: {
    scheduledAt: string;
    durationMinutes: number | null;
  }): { start: number; end: number } | null => {
    const start = Date.parse(row.scheduledAt);
    if (!Number.isFinite(start)) return null;
    const duration =
      typeof row.durationMinutes === "number" && row.durationMinutes > 0 ? row.durationMinutes : 30;
    return { start, end: start + duration * 60_000 };
  };
  const liveWindows = live
    .map((row) => ({ staffKey: row.staffKey, window: windowOf(row) }))
    .filter(
      (entry): entry is { staffKey: string; window: { start: number; end: number } } =>
        typeof entry.staffKey === "string" && entry.staffKey.length > 0 && entry.window !== null,
    );
  const keys = new Set<string>();
  for (const row of cancelled) {
    const window = windowOf(row);
    if (!window) continue;
    const staffKey = typeof row.staffKey === "string" ? row.staffKey : "";
    const refilled = liveWindows.some(
      (liveEntry) =>
        liveEntry.staffKey === staffKey &&
        liveEntry.window.start < window.end &&
        window.start < liveEntry.window.end,
    );
    if (refilled) continue;
    keys.add(
      [
        staffKey,
        row.scheduledAt,
        typeof row.durationMinutes === "number" ? row.durationMinutes : 30,
      ].join("|"),
    );
  }
  return keys.size;
}

/**
 * Names the failed reminders: the first failure's booking (customer +
 * company-local time) and channel, the recorded delivery error when one
 * exists, and the count beyond the first. A failure with no booking time
 * on file still counts — it is never dropped from the count for lacking
 * a displayable row.
 */
function reminderFailedDetail(
  rows: ReminderFailedRow[],
  count: number,
  companyTimezone?: string | null,
): string {
  const first = rows[0];
  const others = Math.max(0, count - 1);
  let head: string;
  if (first) {
    const who = first.customerName || "Customer booking";
    const when = first.scheduledAt ? detailTime(first.scheduledAt, companyTimezone) : null;
    const channel = first.channel ? ` ${first.channel} reminder` : " reminder";
    head =
      others > 0
        ? `The${channel} for ${who}${when ? ` at ${when}` : ""} failed to send, and ${others} more failed`
        : `The${channel} for ${who}${when ? ` at ${when}` : ""} failed to send`;
  } else {
    head = count === 1 ? "1 reminder failed to send" : `${count} reminders failed to send`;
  }
  const error = first?.error;
  const tail = error ? ` The recorded error was: ${error}.` : " The customer was not notified.";
  return `${head}.${tail} Send it again from the booking.`;
}

function waitlistDetail(
  rows: WaitlistWaitingRow[],
  count: number,
  companyTimezone?: string | null,
): string {
  const first = rows[0];
  const others = Math.max(0, count - 1);
  let head: string;
  if (first) {
    head =
      others > 0
        ? `${first.customerName} and ${others} more are waiting for a slot`
        : `${first.customerName} is waiting for a slot`;
  } else {
    head =
      count === 1 ? "1 person is waiting for a slot" : `${count} people are waiting for a slot`;
  }
  const when = first ? formatPreferredWindow(first, companyTimezone) : null;
  if (when) head += ` (${when})`;
  return (
    `${head}. When a matching slot opens, an offer can be recorded from Recovery; ` +
    `it expires after ${DEFAULT_WAITLIST_HOLD_MINUTES} minutes, does not reserve the slot, ` +
    `and is only delivered if a notification channel is enabled.`
  );
}

/**
 * Builds the Needs attention queue from verified counts and rows, in
 * urgency order. Pure: no I/O, no randomness. An item appears only when its
 * count is real and positive; an empty queue is an empty array, and the
 * component renders a quiet confirmation instead of a banner. `nowMs` is a
 * parameter so the waiting-duration wording is testable.
 */
export function buildAttentionItems(
  input: AttentionItemInput,
  nowMs: number = Date.now(),
): AttentionItem[] {
  if (!input || typeof input !== "object") return [];
  const items: AttentionItem[] = [];

  if (input.hasConflict && input.conflictRows.length > 1) {
    const n = input.conflictRows.length;
    items.push({
      kind: "capacity-conflict",
      title: n === 2 ? "Two bookings overlap" : `${n} bookings overlap`,
      detail:
        conflictSummary(input.conflictRows, input.companyTimezone) ??
        "A scheduling conflict needs review.",
      actionLabel: "Review the schedule",
      actionPath: "/dashboard/calendar",
    });
  }

  const awaiting = typeof input.awaitingCount === "number" ? input.awaitingCount : 0;
  if (awaiting > 0) {
    const waiting = waitingDurationLabel(input.oldestPendingAt ?? null, nowMs);
    items.push({
      kind: "awaiting-confirmation",
      title:
        awaiting === 1
          ? "1 booking awaiting confirmation"
          : `${awaiting} bookings awaiting confirmation`,
      detail: waiting
        ? `The oldest request has been waiting ${waiting}. Confirming early protects the schedule and the customer's expectation.`
        : "These bookings are on hold until you confirm them.",
      actionLabel: "Review pending bookings",
      actionPath: "/dashboard/bookings",
    });
  }

  const reminderFailed =
    typeof input.reminderFailedCount === "number" ? input.reminderFailedCount : 0;
  if (reminderFailed > 0) {
    items.push({
      kind: "reminder-failed",
      title:
        reminderFailed === 1
          ? "1 reminder failed to send"
          : `${reminderFailed} reminders failed to send`,
      detail: reminderFailedDetail(
        input.reminderFailedRows ?? [],
        reminderFailed,
        input.companyTimezone,
      ),
      actionLabel: "Review bookings",
      actionPath: "/dashboard/bookings",
    });
  }

  const released = typeof input.releasedCount === "number" ? input.releasedCount : 0;
  if (released > 0) {
    items.push({
      kind: "released-slots",
      title: released === 1 ? "1 slot released" : `${released} slots released`,
      detail: releasedDetail(
        input.releasedRows ?? [],
        released,
        input.companyTimezone,
        input.releasedGroupCount,
      ),
      actionLabel: "View cancelled bookings",
      actionPath: "/dashboard/bookings",
    });
  }

  const waiting = typeof input.waitingCount === "number" ? input.waitingCount : 0;
  if (waiting > 0) {
    items.push({
      kind: "waitlist-recovery",
      title: waiting === 1 ? "1 person waiting for a slot" : `${waiting} people waiting for a slot`,
      detail: waitlistDetail(input.waitingRows ?? [], waiting, input.companyTimezone),
      actionLabel: "View bookings",
      actionPath: "/dashboard/bookings",
    });
  }

  return items;
}

// ---------------------------------------------------------------------------
// 3. Day summary — one compact line of real, day-scoped counts.
// ---------------------------------------------------------------------------

/** The verified inputs the summary line consumes — counts only. */
export interface DaySummaryInput {
  /** Active bookings (pending + confirmed) on the viewed day. */
  appointmentsCount: number;
  /** Pending bookings on the viewed day. */
  awaitingCount: number;
  /** Cancelled bookings on the viewed day — the released slots. */
  releasedCount: number;
}

/** One summary segment: a mono count, a label, and its destination. */
export interface DaySummarySegment {
  key: "appointments" | "awaiting" | "released";
  count: number;
  label: string;
  actionPath: "/dashboard/bookings";
}

/**
 * Builds the day-summary line from verified counts, in plan order:
 * appointments · awaiting confirmation · open opportunities. Pure. Every
 * segment links to the bookings page, where all three sets are visible
 * through the status filter. Counts are rendered in mono by the component.
 */
export function buildDaySummary(input: DaySummaryInput): DaySummarySegment[] {
  if (!input || typeof input !== "object") return [];
  const appointments = typeof input.appointmentsCount === "number" ? input.appointmentsCount : 0;
  const awaiting = typeof input.awaitingCount === "number" ? input.awaitingCount : 0;
  const released = typeof input.releasedCount === "number" ? input.releasedCount : 0;
  return [
    {
      key: "appointments",
      count: appointments,
      label: appointments === 1 ? "appointment" : "appointments",
      actionPath: "/dashboard/bookings",
    },
    {
      key: "awaiting",
      count: awaiting,
      label: "awaiting confirmation",
      actionPath: "/dashboard/bookings",
    },
    {
      key: "released",
      count: released,
      label: released === 1 ? "open opportunity" : "open opportunities",
      actionPath: "/dashboard/bookings",
    },
  ];
}

// ---------------------------------------------------------------------------
// 4. Vanity-metric exclusion — the deck never claims revenue or growth.
// ---------------------------------------------------------------------------

export const FORBIDDEN_DECISION_METRICS = [
  "revenue",
  "growth",
  "rating",
  "ratings",
  "performance",
  "income",
  "profit",
  "conversion",
] as const;

/**
 * A deck surface must not render any metric class that does not change
 * today's decision. This guard exists so a future author adding a stat tile
 * trips the static audit before it reaches users.
 */
export function isMetricNameForbidden(name: string): boolean {
  const lowered = String(name ?? "")
    .toLowerCase()
    .trim();
  return (FORBIDDEN_DECISION_METRICS as readonly string[]).includes(lowered);
}

// ---------------------------------------------------------------------------
// 5. Run sheet — chronological, identity-free, bounded.
// ---------------------------------------------------------------------------

export const RUN_SHEET_MAX_ROWS = 10;

/** The wire-safe run sheet row. The owner surface carries the booking's
 * real customer name (and the booking id, from which the short reference is
 * derived) — the owner already sees both on the bookings page and the
 * calendar day panel. Email, phone, and question answers never cross. A
 * null name renders the "Customer booking" fallback, never a fabricated
 * name. The row also carries the booking's operation version, so the detail
 * drawer can offer only version-checked actions. */
export interface DecisionRunSheetRow {
  partySize?: number | null;
  id: string;
  /** Real customer name from bookings.customer_name; null when the booking carries none. */
  customerName: string | null;
  scheduledAt: string;
  status: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
  /**
   * The booking's optimistic-concurrency version (bookings.operation_version)
   * — the value the operator transition and cancellation commands must send
   * back. Null only when the server could not read it; a row without a
   * version renders no action (fail closed), never a guessed one.
   */
  operationVersion: number | null;
  serviceName: string | null;
  durationMinutes: number | null;
  staffDisplayName: string | null;
  /**
   * The staff member's id — the released-slot group key (two staff sharing
   * a display name must never merge groups). Optional so rows shaped
   * before this field existed still typecheck; absent rows group by
   * display name. Not rendered; the display name stays the label.
   */
  staffId?: string | null;
}

/**
 * The short booking reference, first 6 of the booking id — the same form
 * the bookings page shows (e.g. `#f3dedd`). Pure. The row id is the
 * booking id, so the reference needs no extra wire field. There is no
 * friendlier reference in the data: the id is a random UUID with no
 * sequential or short-code column, so shortening is the honest fix. Six
 * hex chars (16.7M space) is a display aid shown beside time and customer
 * name, never a key, and stays identifying at a small business's volume.
 */
export function shortBookingReference(id: string): string {
  return `#${String(id ?? "").slice(0, 6)}`;
}

export const RUN_SHEET_STATUS_LABELS: Record<DecisionRunSheetRow["status"], string> = {
  pending: "Needs confirmation",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
};

/**
 * Governs the next safe action wording for a run sheet row, or null when
 * there is no action to take. Derivation: the run sheet carries only
 * pending + confirmed rows (DECISION_ACTIVE_STATUSES), so the slot used
 * to render "On track" beside every CONFIRMED pill — a restatement of
 * the status, not an action, and identical on every confirmed row. The
 * only row with a real action is a pending one ("Review booking"); a
 * confirmed row is done being decided and carries no label. No row
 * carries more than one action, and actions never include contact
 * details.
 */
export function nextSafeActionFor(row: DecisionRunSheetRow): string | null {
  if (row.status === "pending") return "Review booking";
  return null;
}

/** The governed actions the appointment detail drawer offers for one row. */
export type DrawerTransitionAction = {
  kind: "transition";
  /** The status the operator transition moves the booking to. */
  to: BookingLifecycleStatus;
  label: string;
};

export type DrawerCancelAction = {
  kind: "cancel";
  label: "Cancel booking";
};

export type DrawerAction = DrawerTransitionAction | DrawerCancelAction;

/** Labels for the operator transitions the drawer may offer. */
export const DRAWER_TRANSITION_LABELS: Record<BookingLifecycleStatus, string | null> = {
  pending: null,
  confirmed: "Confirm booking",
  completed: "Mark completed",
  cancelled: null,
  no_show: "Mark no show",
};

/**
 * Governs which actions the appointment detail drawer offers for a run
 * sheet row — the only actions the drawer may render. Derivation: the
 * operator transitions from booking-lifecycle (pending -> confirmed;
 * confirmed -> completed / no_show), plus the reason-required operator
 * cancel from booking-cancellation when the caller says the operator may
 * cancel (bookings.cancel). A row without an operation version offers
 * nothing: the transition and cancellation commands are version-checked,
 * so an unversioned row can never be acted on. Settled rows
 * (completed / cancelled / no_show) offer nothing — there is no governed
 * transition out of them. Pure.
 */
export function drawerActionsFor(row: DecisionRunSheetRow, canCancel: boolean): DrawerAction[] {
  if (typeof row.operationVersion !== "number") return [];
  const actions: DrawerAction[] = [];
  for (const to of operatorNextStatuses(row.status)) {
    const label = DRAWER_TRANSITION_LABELS[to];
    if (label) actions.push({ kind: "transition", to, label });
  }
  if (canCancel && canAuthorizedOperatorCancelBooking(row.status)) {
    actions.push({ kind: "cancel", label: "Cancel booking" });
  }
  return actions;
}

/** Orders run sheet rows chronologically (ascending scheduled_at). Pure. */
export function sortRunSheetChronologically(rows: DecisionRunSheetRow[]): DecisionRunSheetRow[] {
  return [...rows].sort((a, b) => {
    const ta = Date.parse(a.scheduledAt);
    const tb = Date.parse(b.scheduledAt);
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return ta - tb;
  });
}

/**
 * The governed "next" (P6, 2026-11-25): the earliest ACTIVE booking —
 * pending or confirmed — at or after now, with its status. One definition
 * for every surface: the Decision Deck, the staff Flow View
 * (selectNextQueueRow, same rule over the queue rows), and the Today
 * composer (whose next-upcoming query is already earliest pending-or-
 * confirmed ≥ now). A pending "next" is visibly pending — the caller
 * labels the status, never silently promotes pending to confirmed.
 * Rows must already be chronological; the first row at or after now wins.
 * Pure and unit-tested (seed case: Nov 28, Mara Haddad 14:00 pending is
 * "next" everywhere).
 */
export function selectNextUpcoming(
  rows: { scheduledAt: string; status: string }[],
  nowMs: number,
): { scheduledAt: string; status: "pending" | "confirmed" } | null {
  if (!Array.isArray(rows)) return null;
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  for (const row of rows) {
    // Active only: a cancelled/completed/no-show row is never "next",
    // even if it is the earliest row at or after now.
    if (row.status !== "pending" && row.status !== "confirmed") continue;
    const at = Date.parse(row.scheduledAt);
    if (!Number.isFinite(at)) continue;
    if (at >= now) return { scheduledAt: row.scheduledAt, status: row.status };
  }
  return null;
}

// ---------------------------------------------------------------------------
// 5b. The company day — Today is one calendar day in the company timezone.
// ---------------------------------------------------------------------------

/** The company calendar day as an absolute [start, end) window. */
export interface CompanyDayBounds {
  /** Inclusive lower bound (local midnight in the company timezone). */
  startIso: string;
  /** Exclusive upper bound (next local midnight). */
  endIso: string;
  /** The timezone actually used (an invalid or missing input falls back to UTC). */
  timezone: string;
}

/**
 * Zone offset (local wall time minus UTC, in ms) for one instant. Reads the
 * wall-clock fields of `date` in `timezone` and re-reads them as UTC; the
 * difference is the offset at that instant, DST included.
 */
function tzOffsetMs(timezone: string, date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    return part ? Number(part.value) : 0;
  };
  // hourCycle h24 renders midnight as 24 — normalize before rebuilding.
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asUtc - date.getTime();
}

/** Convert company-local input to an instant, refusing gaps and repeated times. */
export function companyWallTimeInstant(wallTime: string, timezone: string): string {
  const wall = Date.parse(`${wallTime}:00Z`);
  if (!Number.isFinite(wall)) throw new Error("Enter a valid date and time.");
  const day = 24 * 60 * 60 * 1000;
  const offsets = new Set(
    [-day, 0, day].map((delta) => tzOffsetMs(timezone, new Date(wall + delta))),
  );
  const matches = [...offsets]
    .map((offset) => wall - offset)
    .filter((instant) => instant + tzOffsetMs(timezone, new Date(instant)) === wall);
  if (matches.length !== 1)
    throw new Error("Choose a time outside the daylight saving clock change.");
  return new Date(matches[0]!).toISOString();
}

/**
 * The UTC instant of a local midnight (year/month/day in `timezone`).
 * Guesses the wall time as UTC, corrects by the zone offset at the guess,
 * then re-checks the offset at the corrected instant once — two passes are
 * exact for every real zone (the offset can change at most once across the
 * correction, and local midnight never falls inside a transition gap except
 * on a skipped calendar day, where the result stays deterministic).
 */
function zonedMidnightUtc(timezone: string, year: number, month: number, day: number): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0);
  const firstOffset = tzOffsetMs(timezone, new Date(wallAsUtc));
  const corrected = new Date(wallAsUtc - firstOffset);
  const secondOffset = tzOffsetMs(timezone, corrected);
  return secondOffset === firstOffset ? corrected : new Date(wallAsUtc - secondOffset);
}

/**
 * The calendar day containing `now` in the company timezone, as absolute
 * [start, end) bounds. Pure and DST-aware: the end is the next local
 * midnight, so a 23- or 25-hour DST day still bounds exactly one local date.
 * An invalid or missing timezone falls back to UTC; an invalid `now` falls
 * back to the current instant. The bounds are what day-scope the run sheet,
 * the upcoming count, and the conflict probe — one shared definition, so the
 * schedule and the counts can never disagree about which day "today" is. The
 * next company day (companyTomorrowBounds) scopes the tomorrow count the same way.
 */
export function companyDayBounds(timezone: string | null, now: Date): CompanyDayBounds {
  let tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  try {
    // Throws RangeError for an unknown zone — fall back to UTC.
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(now);
  } catch {
    tz = "UTC";
  }
  const instant = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    return part ? Number(part.value) : 0;
  };
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const nextDay = new Date(Date.UTC(year, month - 1, day) + 86_400_000);
  const start = zonedMidnightUtc(tz, year, month, day);
  const end = zonedMidnightUtc(
    tz,
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
  );
  return { startIso: start.toISOString(), endIso: end.toISOString(), timezone: tz };
}

/**
 * The company calendar day AFTER the one containing `now`, as absolute
 * [start, end) bounds. Built by re-anchoring on today's end (the next
 * local midnight), so a 23- or 25-hour DST day still bounds exactly one
 * local date. Kept for the calendar and ops briefing, which still reason
 * about the next company day; Today itself navigates by explicit date.
 */
export function companyTomorrowBounds(timezone: string | null, now: Date): CompanyDayBounds {
  const today = companyDayBounds(timezone, now);
  return companyDayBounds(timezone, new Date(today.endIso));
}

/** True when `value` is a real YYYY-MM-DD calendar date (same rule as
 * CompanyLocalDateSchema in availability-contract, without the zod import). */
export function isValidDayString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * The bounds of an explicit company-local date (YYYY-MM-DD) in `timezone`.
 * The date-navigation counterpart to companyDayBounds: the server resolves
 * the viewed day through this helper so the summary, the schedule, the
 * conflict probe, and the attention queue all read the same window. An
 * invalid date string falls back to the current company day rather than
 * throwing during render; the server validates the input before calling.
 */
export function companyDayBoundsForDate(
  timezone: string | null,
  dateString: string,
): CompanyDayBounds {
  if (!isValidDayString(dateString)) return companyDayBounds(timezone, new Date());
  const year = Number(dateString.slice(0, 4));
  const month = Number(dateString.slice(5, 7));
  const day = Number(dateString.slice(8, 10));
  let tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
  } catch {
    tz = "UTC";
  }
  const nextDay = new Date(Date.UTC(year, month - 1, day) + 86_400_000);
  const start = zonedMidnightUtc(tz, year, month, day);
  const end = zonedMidnightUtc(
    tz,
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
  );
  return { startIso: start.toISOString(), endIso: end.toISOString(), timezone: tz };
}

/**
 * Shifts a YYYY-MM-DD calendar date by `delta` days (date navigation).
 * Date math runs in UTC so a DST transition can never move the result by
 * an hour or a day. An invalid input returns unchanged.
 */
export function addCompanyDays(dateString: string, delta: number): string {
  if (!isValidDayString(dateString)) return dateString;
  const shifted = new Date(
    Date.UTC(
      Number(dateString.slice(0, 4)),
      Number(dateString.slice(5, 7)) - 1,
      Number(dateString.slice(8, 10)),
    ) +
      delta * 86_400_000,
  );
  return shifted.toISOString().slice(0, 10);
}

/**
 * True when `dateString` is the company-local date of `now` — the viewed
 * day is the company's today, so the "back to today" control hides itself.
 */
export function isTodayInCompanyTimezone(
  timezone: string | null,
  dateString: string,
  now: Date = new Date(),
): boolean {
  if (!isValidDayString(dateString)) return false;
  return companyLocalDateString(timezone, now) === dateString;
}

/**
 * The `YYYY-MM-DD` calendar date of `now` in `timezone` — the company
 * date, not the UTC date and not the viewer's local date. An invalid or
 * missing timezone falls back to UTC; an invalid `now` falls back to the
 * current instant. Same fallback rule as companyDayBounds, so the two can
 * never disagree about which day "today" is.
 */
export function companyLocalDateString(timezone: string | null, now: Date): string {
  let tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  const instant = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  try {
    // Throws RangeError for an unknown zone — fall back to UTC.
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(instant);
  } catch {
    tz = "UTC";
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes): string => {
    const part = parts.find((p) => p.type === type);
    return part ? part.value : "00";
  };
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const viewedDayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

/**
 * The viewed day's long date in the company timezone, e.g.
 * "Saturday, November 21, 2026". Formats the viewed day's local-midnight
 * instant (from companyDayBoundsForDate) so the wall date is exact in
 * every zone, DST included. An invalid date falls back to the current
 * company day's date.
 */
export function formatCompanyDay(timezone: string | null, dateString: string): string {
  const bounds = companyDayBoundsForDate(timezone, dateString);
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: bounds.timezone,
    }).format(new Date(bounds.startIso));
  } catch {
    return viewedDayFormatter.format(new Date());
  }
}

/**
 * True when a waitlist preferred window touches the viewed company day.
 * A missing preferred start means the waiter waits for any slot (touches
 * every day); a missing end means the window is open-ended. Pure, ISO
 * string comparison — every stamp is an absolute instant.
 */
export function waitlistWindowTouchesDay(
  preferredFrom: string | null,
  preferredTo: string | null,
  day: CompanyDayBounds,
): boolean {
  const from = preferredFrom ?? day.startIso;
  const to = preferredTo ?? day.endIso;
  if (!from || !to) return false;
  return from < day.endIso && to > day.startIso;
}

const viewerDayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});
const viewerTimeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

/**
 * Short day + time for an instant, in the VIEWER's local timezone — the
 * established display rule shared with the run-sheet rows and the calendar
 * agenda, so the tile's time always matches the calendar's time for the
 * same booking.
 *
 * Contract 5.4.0 (Phase C follow-up-4): the company timezone governs day
 * bounds, day-scoped counts, and the heading date —
 * never a displayed time. Follow-up-3 rendered this tile in the company
 * timezone, so Amara Diallo's 10:00Z booking read "10:00 AM" on the tile
 * while the calendar showed the same booking at "4:00 PM" (Asia/Dhaka);
 * "10:00 AM" appears nowhere on the Nov 21 calendar, so the tile named a
 * time the owner could not find on the page. The optional `viewerTimezone`
 * exists only so tests can pin a named viewer zone; the component passes
 * nothing and the browser's local zone applies. An unknown zone falls back
 * to the browser-local formatters rather than throwing during render.
 */
/**
 * Short day + time for an instant, in the COMPANY's timezone — the
 * schedule axis's clock, 24-hour like the axis. The appointment detail drawer and booking
 * history must agree with the schedule: a viewer-local "3:00 PM" next
 * to a company-local "14:00" axis is the same appointment at two times
 * (D2). An unknown or missing zone falls back to UTC (the company-day
 * fallback rule), never to the viewer's zone, so the result is stable
 * for every viewer. The caller labels the timezone beside the time.
 * An unparseable instant renders as "—" rather than throwing mid-drawer.
 */
export function formatCompanyWhen(
  value: string,
  timezone: string | null,
): { day: string; time: string; timezone: string } {
  const date = new Date(value);
  let tz = typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(date);
  } catch {
    tz = "UTC";
  }
  if (Number.isNaN(date.getTime())) {
    return { day: "—", time: "—", timezone: tz };
  }
  return {
    day: new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: tz,
    }).format(date),
    time: new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: tz,
    }).format(date),
    timezone: tz,
  };
}

/**
 * The one timezone sentence every workspace surface uses: "All times are
 * shown in the business's local time (UTC)." The zone in parens is the
 * IANA name as stored — stable across DST, unlike a display name such as
 * "Eastern Standard Time". Null when the zone is unknown, so callers fall
 * back to the zone-less sentence instead of printing an empty paren.
 */
export function businessTimezoneSentence(timezone: string | null | undefined): string | null {
  if (typeof timezone !== "string" || timezone.trim().length === 0) return null;
  const tz = timezone.trim();
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
  } catch {
    return null;
  }
  return `All times are shown in the business's local time (${tz}).`;
}

export function formatWhen(
  value: string,
  viewerTimezone?: string | null,
): { day: string; time: string } {
  const date = new Date(value);
  if (viewerTimezone) {
    try {
      return {
        day: new Intl.DateTimeFormat(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: viewerTimezone,
        }).format(date),
        time: new Intl.DateTimeFormat(undefined, {
          hour: "numeric",
          minute: "2-digit",
          timeZone: viewerTimezone,
        }).format(date),
      };
    } catch {
      // Unknown zone: fall through to the browser-local formatters below.
    }
  }
  return {
    day: viewerDayFormatter.format(date),
    time: viewerTimeFormatter.format(date),
  };
}

// ---------------------------------------------------------------------------
// 5c. Genuine overlap — same staff, intersecting windows, nothing else.
// ---------------------------------------------------------------------------

/** A booking window a genuine-overlap check can reason about. */
export interface OverlapCandidate {
  id: string;
  scheduledAt: string;
  /** Service duration in minutes; null falls back to the 30-minute default. */
  durationMinutes: number | null;
  /** Staff identity; null means the staff is unknown — such a booking can never prove a same-staff overlap. */
  staffKey: string | null;
}

/** Fallback window when a booking carries no service duration (the workline's 30-minute fallback). */
export const DEFAULT_OVERLAP_DURATION_MINUTES = 30;

/**
 * Returns the candidates involved in at least one genuine overlap, in
 * chronological order. Two windows overlap only when they intersect with
 * non-zero length: [startA, endA) ∩ [startB, endB) is non-empty. Adjacent
 * slots (endA === startB) do NOT overlap; different staff never overlap;
 * an unknown staff never proves a same-staff collision; a cancelled
 * booking never reaches this helper (the probe selects confirmed only).
 * Pure: no I/O, no randomness. A single candidate can never be involved —
 * a conflict needs more than one booking, so `involved.length > 1` is the
 * conflict test and the first two returned rows always overlap each other
 * (with chronological sorting, the second row starts inside the first row's
 * window whenever the first row overlaps anything at all).
 */
export function findOverlappingCandidates(candidates: OverlapCandidate[]): OverlapCandidate[] {
  const parsed = candidates
    .map((candidate) => {
      const start = Date.parse(candidate.scheduledAt);
      const duration =
        typeof candidate.durationMinutes === "number" && candidate.durationMinutes > 0
          ? candidate.durationMinutes
          : DEFAULT_OVERLAP_DURATION_MINUTES;
      return { candidate, start, end: start + duration * 60_000 };
    })
    .filter(
      (entry) =>
        Number.isFinite(entry.start) &&
        typeof entry.candidate.staffKey === "string" &&
        entry.candidate.staffKey.length > 0,
    )
    .sort((a, b) => a.start - b.start);
  const involved = new Map<string, OverlapCandidate>();
  for (let i = 0; i < parsed.length; i++) {
    for (let j = i + 1; j < parsed.length; j++) {
      if (parsed[j].candidate.staffKey !== parsed[i].candidate.staffKey) continue;
      // Sorted by start: once a later row starts at or after row i's end,
      // no further row can overlap row i either.
      if (parsed[j].start >= parsed[i].end) break;
      involved.set(parsed[i].candidate.id, parsed[i].candidate);
      involved.set(parsed[j].candidate.id, parsed[j].candidate);
    }
  }
  return [...involved.values()].sort(
    (a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt),
  );
}

// ---------------------------------------------------------------------------
// 6. Momentum signals — source-backed, count-based, after the decision.
// ---------------------------------------------------------------------------

export const MOMENTUM_SIGNAL_KINDS = ["confirmed-next", "queue-momentum"] as const;

export type MomentumSignalKind = (typeof MOMENTUM_SIGNAL_KINDS)[number];

export interface MomentumSignal {
  kind: MomentumSignalKind;
  /** Count-based caption only, e.g. "3 upcoming" or "Next confirmed 10:30". */
  caption: string;
  tone: Exclude<"amber" | "coral" | "aqua" | "blue", "coral">;
}

/**
 * Governs the compact momentum line that follows the decision surface.
 * Signals are derived from the same verified counts as the decision — they
 * describe today's shape, never revenue or growth claims. Retained as a
 * pure helper (the 6.1.0 Today composition renders the summary line
 * instead); the audit still pins it so a future surface cannot smuggle a
 * vanity signal through this vocabulary.
 */
export function momentumFrom(input: {
  upcomingCount: number;
  nextConfirmedAt: string | null;
}): MomentumSignal[] {
  const signals: MomentumSignal[] = [];
  if (typeof input.nextConfirmedAt === "string" && input.nextConfirmedAt.trim().length > 0) {
    const time = new Date(input.nextConfirmedAt).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
    if (!time.endsWith("NaN")) {
      signals.push({ kind: "confirmed-next", caption: `Next confirmed ${time}`, tone: "blue" });
    }
  }
  const upcoming = typeof input.upcomingCount === "number" ? input.upcomingCount : 0;
  if (Number.isFinite(upcoming)) {
    signals.push({ kind: "queue-momentum", caption: `${upcoming} upcoming`, tone: "aqua" });
  }
  return signals;
}

// ---------------------------------------------------------------------------
// 7. Refresh policy — bounded, reusing the workspace floor.
// ---------------------------------------------------------------------------

export const DECISION_REFRESH_MIN_INTERVAL_MS = 30_000;
export const DECISION_REFRESH_MAX_INTERVAL_MS = 90_000;

export function validateDecisionRefreshConfig(config: {
  staleTimeMs?: number;
  refetchIntervalMs?: number;
}): boolean {
  if (!config || typeof config !== "object") return false;
  const stale =
    typeof config.staleTimeMs === "number" ? config.staleTimeMs : DECISION_REFRESH_MIN_INTERVAL_MS;
  const interval =
    typeof config.refetchIntervalMs === "number"
      ? config.refetchIntervalMs
      : DECISION_REFRESH_MIN_INTERVAL_MS;
  if (!Number.isFinite(stale) || stale < DECISION_REFRESH_MIN_INTERVAL_MS) return false;
  if (!Number.isFinite(interval)) return false;
  if (interval < DECISION_REFRESH_MIN_INTERVAL_MS) return false;
  if (interval > DECISION_REFRESH_MAX_INTERVAL_MS) return false;
  return true;
}

/** Query-key isolation: the deck's cache never collides with pulse caches. */
export const DECISION_QUERY_KEY = "decision-deck";

/** The wire payload fields — counts, labels, stamps. The customer name rides
 * the run-sheet rows only; email, phone, and question answers never cross. */
export const DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS = [
  "priority",
  "awaitingCount",
  "oldestPendingAt",
  "hasConflict",
  "conflictRows",
  "companyTimezone",
  "companySlug",
  "viewedDay",
  "isToday",
  "appointmentsCount",
  "releasedCount",
  "cancelledRows",
  "waitingCount",
  "waitingRows",
  "reminderFailedCount",
  "reminderFailedRows",
  "hasAnyBookings",
  "nextConfirmedAt",
  "nextUpcomingAt",
  "nextUpcomingStatus",
  "runSheetTruncated",
  "runSheetTotal",
  "cancelledTruncated",
  "cancelledTotal",
  "waitingTotal",
  "waitlistTruncated",
  "isEmpty",
  "runSheet",
  "truncated",
  "partial",
  "primaryFailed",
  "sheetFailed",
  "fetchedAt",
] as const;

export const DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS = [
  "customer_email",
  "customer_phone",
  "notes",
  "question_answers",
] as const;
