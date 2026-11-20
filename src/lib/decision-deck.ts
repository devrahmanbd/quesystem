/**
 * QUE Phase 5.1 — Decision Deck contract.
 *
 * DECISION_DECK_CONTRACT_VERSION "5.1.0"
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
 *      "capacity-conflict" comes from overlapping confirmed bookings in the
 *      governed overlap window (count > 1). "calm" is the residual state —
 *      it only renders when both real counts are clear, never as a
 *      decorative default.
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
 *   6. Run sheet rows omit customer identity (name/email/phone/notes) on the
 *      wire. Rows render as "Customer booking" with service, staff, time,
 *      and state — the schedule is a work surface, not a contact list.
 *
 * @module src/lib/decision-deck
 */

// The deck shares the governed signal palette with the Workline so the two
// surfaces speak in one color language — coral/aqua/amber/blue, closed.
export { WORKLINE_TONES } from "./workline-signature";

export const DECISION_DECK_CONTRACT_VERSION = "5.1.0";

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
  /** True when two or more confirmed bookings overlap the governed window. */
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
    nextActionLabel: "Open today's run sheet",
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

/** The wire-safe run sheet row. No customer identity ever crosses. */
export interface DecisionRunSheetRow {
  id: string;
  /** Rendered label; the wire carries no name — "Customer booking" minimum. */
  customerLabel: "Customer booking";
  scheduledAt: string;
  status: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
  serviceName: string | null;
  durationMinutes: number | null;
  staffDisplayName: string | null;
}

export const RUN_SHEET_STATUS_LABELS: Record<DecisionRunSheetRow["status"], string> = {
  pending: "Needs confirmation",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
};

/**
 * Governs the next safe action wording for a run sheet row. The safe action
 * for a pending row is always review (never an invented bulk operation); a
 * confirmed row in the near window is "on track". No row carries more than
 * one action, and actions never include contact details.
 */
export function nextSafeActionFor(row: DecisionRunSheetRow): string {
  if (row.status === "pending") return "Review booking";
  if (row.status === "confirmed") return "On track";
  return "No action";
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

/** The wire payload fields — counts, labels, stamps. Never customer content. */
export const DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS = [
  "priority",
  "kind",
  "awaitingCount",
  "hasConflict",
  "upcomingCount",
  "nextConfirmedAt",
  "runSheet",
  "partial",
  "primaryFailed",
  "sheetFailed",
  "fetchedAt",
] as const;

export const DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS = [
  "customer_name",
  "customer_email",
  "customer_phone",
  "notes",
  "question_answers",
] as const;
