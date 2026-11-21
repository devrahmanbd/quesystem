/**
 * QUE Phase 5.1 — Decision Deck contract.
 *
 * DECISION_DECK_CONTRACT_VERSION "5.5.0"
 *
 * The owner's home page leads with ONE decision composition instead of an
 * equal pulse-card grid. This contract owns the entire composition so that
 * every surface on the owner home — the lead decision, the chronological run
 * sheet, the momentum line, and the Workline-as-context strip — is derived
 * from one governed, source-backed priority model.
 *
 * Honesty rules, in plain language:
 *
 *   1. Exactly three decision priorities exist, and all three are backed by
 *      verified sources. "awaiting-confirmation" comes from the pending
 *      bookings count (owner's own company, exact count query).
 *      "capacity-conflict" comes from genuinely overlapping confirmed
 *      bookings in today's company-day window: same staff, intersecting
 *      [start, start+duration) windows, more than one booking involved.
 *      Bookings that merely sit near each other in a rolling window — or
 *      cancelled ones — are not a conflict; counting them is a false
 *      positive. "calm" is the residual state — it only renders when both
 *      real counts are clear, never as a decorative default.
 *
 *   2. Two TODO-listed kinds are deliberately absent: "unanswered customer
 *      inquiry" and "payment exception". There is no owner-level source for
 *      either (the support inbox is super-admin-scoped; bookings carries no
 *      payment status). Until a verified source exists, inventing the kind
 *      is a contract violation — the audit enforces this by rejecting any
 *      fourth priority.
 *
 *   3. The lead decision carries exactly one next action on a sanctioned
 *      route from DECISION_DECK_ACTION_PATHS. No invented destinations.
 *
 *   4. Vanity metrics are forbidden from the deck surface: revenue, growth,
 *      ratings, income, profit, and any performance number that does not
 *      change today's decision. The forbidden-token audit pins this — the
 *      component source that renders the deck must not contain them.
 *
 *   5. Momentum signals are source-backed and count-based only (confirmed
 *      next, queue momentum). They render AFTER the decision surface and
 *      never as revenue or growth claims.
 *
 *   6. Run sheet rows carry the booking's real customer name and booking id
 *      (owner surface only: the deck is owner-authenticated, and the owner
 *      already sees every customer name on the bookings page and the
 *      calendar day panel). Email, phone, and question answers stay off the
 *      wire — a name and a short reference identify the work; a contact
 *      list is not the schedule's job. A row whose booking carries no name
 *      renders the "Customer booking" fallback, never a fabricated name.
 *
 * @module src/lib/decision-deck
 */

// The deck shares the governed signal palette with the Workline so the two
// surfaces speak in one color language — coral/aqua/amber/blue, closed.
export { WORKLINE_TONES } from "./workline-signature";

export const DECISION_DECK_CONTRACT_VERSION = "5.5.0";

// Contract 5.5.0 (Phase C follow-up-5 iteration 2): the deck also carries
// tomorrowRows - tomorrow's active bookings in the run-sheet row shape,
// chronological and bounded, so the Tomorrow preview and the Tomorrow KPI
// count the same bookings; tomorrowFailed marks a failed tomorrow query so
// the preview never renders "Nothing booked tomorrow" for a failed fetch.
// The calm lead's action is relabelled "Open the calendar" (same
// /dashboard/calendar destination).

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
  /** Exact count of bookings with status "pending" for the owner's company. */
  awaitingCount: number;
  /** True when two or more confirmed bookings genuinely overlap today (same staff, intersecting windows). */
  hasConflict: boolean;
  /** True when no bookings exist at all (the genuinely empty surface). */
  isEmpty: boolean;
}

/**
 * Governs which priority the deck leads with. Pure: no I/O, no randomness.
 * Returns the highest-ranked priority with real signal; "calm" only when
 * neither real signal exists. `isEmpty` suppresses "awaiting-confirmation"
 * (there is nothing awaiting when there is nothing scheduled) but does not
 * suppress conflict — an empty schedule cannot conflict either, so the
 * result resolves to "calm" with the empty-surface rendering path.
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
// 2. Decision kinds — closed set with pinned copy and tones.
// ---------------------------------------------------------------------------

/**
 * Decision kinds. A superset of the raw priorities: one priority can render
 * in more than one copy posture depending on the surface shape (the empty
 * calm surface and the genuinely calm surface are both "calm" priorities
 * but different kinds, because they answer different operator questions).
 */
export const DECISION_KINDS = [
  "confirm-bookings",
  "resolve-conflict",
  "calm-with-work",
  "calm-empty",
] as const;

export type DecisionKind = (typeof DECISION_KINDS)[number];

/** The closed Workline palette; decision tones must resolve through it. */
export const DECISION_TONES = ["amber", "coral", "aqua", "blue"] as const;

export type DecisionTone = (typeof DECISION_TONES)[number];

/**
 * Governs decision copy and tone. Every kind names the decision in one
 * sentence, states why it matters in plain language, and offers exactly one
 * next action on a sanctioned route. Tone is Workline-governed only.
 */
export const DECISION_COPY: Record<
  DecisionKind,
  {
    title: string;
    why: string;
    nextActionLabel: string;
    nextActionPath: string;
    tone: DecisionTone;
  }
> = {
  "confirm-bookings": {
    title: "Bookings are waiting for you",
    why: "Pending bookings are on hold until you confirm them. Confirming early protects the schedule and the customer's expectation.",
    nextActionLabel: "Review pending bookings",
    nextActionPath: "/dashboard/bookings",
    tone: "amber",
  },
  "resolve-conflict": {
    title: "Two bookings overlap",
    why: "More than one confirmed booking lands in the same window. Resolve the overlap before the day fills up.",
    nextActionLabel: "Review the schedule",
    nextActionPath: "/dashboard/calendar",
    tone: "coral",
  },
  "calm-with-work": {
    title: "Nothing is blocked",
    why: "The schedule is clear of pending review and overlaps. The run sheet holds today's confirmed work.",
    nextActionLabel: "Open the calendar",
    nextActionPath: "/dashboard/calendar",
    tone: "aqua",
  },
  "calm-empty": {
    title: "No bookings yet",
    why: "There is nothing on the schedule. Set up your services so the first customer can book.",
    nextActionLabel: "Set up services",
    nextActionPath: "/dashboard/services",
    tone: "blue",
  },
};

/** Maps a resolved priority + surface shape to the governing kind. */
export function decisionKindFor(
  priority: DecisionPriority,
  opts: { isEmpty: boolean; hasUpcoming: boolean },
): DecisionKind {
  switch (priority) {
    case "awaiting-confirmation":
      return "confirm-bookings";
    case "capacity-conflict":
      return "resolve-conflict";
    default:
      return opts.isEmpty ? "calm-empty" : "calm-with-work";
  }
}

// ---------------------------------------------------------------------------
// 3. Sanctioned routes — closed set, no invented destinations.
// ---------------------------------------------------------------------------

export const DECISION_DECK_ACTION_PATHS = [
  "/dashboard/bookings",
  "/dashboard/calendar",
  "/dashboard/services",
] as const;

export type DecisionActionPath = (typeof DECISION_DECK_ACTION_PATHS)[number];

export function isValidDecisionActionPath(value: string): value is DecisionActionPath {
  return (DECISION_DECK_ACTION_PATHS as readonly string[]).includes(value);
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
 * name. */
export interface DecisionRunSheetRow {
  id: string;
  /** Real customer name from bookings.customer_name; null when the booking carries none. */
  customerName: string | null;
  scheduledAt: string;
  status: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
  serviceName: string | null;
  durationMinutes: number | null;
  staffDisplayName: string | null;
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
  return secondOffset === firstOffset
    ? corrected
    : new Date(wallAsUtc - secondOffset);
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
 * local date. This is what the "Tomorrow" KPI counts: tomorrow's active
 * bookings in the company timezone — never the viewer's local tomorrow
 * and never a rolling 24-hour window — so the Tomorrow tile and the run
 * sheet can never disagree about which day tomorrow is.
 */
export function companyTomorrowBounds(timezone: string | null, now: Date): CompanyDayBounds {
  const today = companyDayBounds(timezone, now);
  return companyDayBounds(timezone, new Date(today.endIso));
}

/**
 * The `YYYY-MM-DD` calendar date of `now` in `timezone` — the company
 * date, not the UTC date and not the viewer's local date. An invalid or
 * missing timezone falls back to UTC; an invalid `now` falls back to the
 * current instant. Same fallback rule as companyDayBounds, so the two can
 * never disagree about which day "today" is.
 */
export function companyLocalDateString(timezone: string | null, now: Date): string {
  let tz =
    typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : "UTC";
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
 * bounds, day-scoped counts, the Tomorrow count, and the heading date —
 * never a displayed time. Follow-up-3 rendered this tile in the company
 * timezone, so Amara Diallo's 10:00Z booking read "10:00 AM" on the tile
 * while the calendar showed the same booking at "4:00 PM" (Asia/Dhaka);
 * "10:00 AM" appears nowhere on the Nov 21 calendar, so the tile named a
 * time the owner could not find on the page. The optional `viewerTimezone`
 * exists only so tests can pin a named viewer zone; the component passes
 * nothing and the browser's local zone applies. An unknown zone falls back
 * to the browser-local formatters rather than throwing during render.
 */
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
export function findOverlappingCandidates(
  candidates: OverlapCandidate[],
): OverlapCandidate[] {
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
  tone: Exclude<DecisionTone, "coral">;
}

/**
 * Governs the compact momentum line that follows the decision surface.
 * Signals are derived from the same verified counts as the decision — they
 * describe today's shape, never revenue or growth claims.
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
  "kind",
  "awaitingCount",
  "hasConflict",
  "conflictRows",
  "companyTimezone",
  "upcomingCount",
  "tomorrowCount",
  "tomorrowRows",
  "tomorrowFailed",
  "nextConfirmedAt",
  "runSheet",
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
