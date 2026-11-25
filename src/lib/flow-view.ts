/**
 * QUE Phase 5.2 — Staff home: Flow View contract.
 *
 * The Flow View is the staff member's doorway into the day. It answers one
 * question honestly — "What do I do next?" — with a lead surface, a
 * chronological personal queue, an availability status derived from the
 * governed `staff_availability` table, and no owner residue whatsoever.
 *
 * The design decisions, and why the honest answer sometimes is "nothing is
 * claimed":
 *
 *   1. FLOW_VIEW_CONTRACT_VERSION 5.4.0 — this file is the single source of
 *      truth for the staff home's vocabulary. The static audit pins the
 *      version string in the source, in `TODO.md`, and on the phased
 *      delivery row. Renumbering a contract without updating the audit
 *      fails the build.
 *
 *   2. One lead at a time, derived from real counts — not vibes. The lead is
 *      one of a closed three: `next-appointment` (a confirmed booking the
 *      staff member actually has coming up), `queue-wait` (pending work
 *      exists but nothing confirmed is upcoming), or `calm` (the residual
 *      state when the day is genuinely clear). Unlike the owner Decision
 *      Deck, staff flow leads are deliberately *personal*: they derive
 *      exclusively from the staff member's own bookings, never the
 *      company's whole board.
 *
 *   3. Preparation and handoff are time-math, never customer content. The
 *      prep labels (`ahead`, `preparing`, `in-progress`, `handoff-due`) are
 *      derived from `scheduled_at`, the governed `duration_minutes`, and
 *      the prep/handoff windows pinned below. No booking notes, customer
 *      names, emails, phones, or question answers ever participate in the
 *      derivation or appear on the wire — `FORBIDDEN_FLOW_PAYLOAD_FIELDS`
 *      and the static audit enforce it in the server source and the
 *      component render paths alike.
 *
 *   4. Availability comes from `staff_availability`, the only verified
 *      source. Each row carries a weekday index, a start time, and an end
 *      time — no free-text "I feel available" fields. The contract maps
 *      today's weekday to those rows with strict time intersection, and
 *      falls back to the closed `not-scheduled` kind rather than inventing
 *      an availability story.
 *
 *   5. Owner residue is removed, not merely disabled. `FORBIDDEN_STAFF_METRICS`
 *      names the exact vocabulary the staff home must never utter
 *      (revenue, growth, billing, quota, configuration, earnings, income,
 *      profit, ratings, performance, owner) and the audit scans the three
 *      implementation surfaces for every token. A staff surface that
 *      merely *hides* an owner control is still an owner surface; the
 *      residue must be absent from the source.
 *
 *   6. The personal queue is chronological and bounded. Rows arrive sorted
 *      by `scheduled_at`, capped at `FLOW_QUEUE_MAX_ROWS` — the queue is a
 *      work surface, not a report. Every row carries only the viewer's
 *      own customer's name (D7).
 *
 *   7. The unlinked-staff state is deliberate. A caller whose session
 *      carries the staff persona claim but no `staff_members` row is not
 *      an error to swallow: the server marks the envelope `linked: false`
 *      and the component renders one surface with exactly one authorized
 *      next step.
 *
 *   8. One sanctioned destination per action. The flow view's actions land
 *      only on routes declared in `FLOW_VIEW_ACTION_PATHS`; anything else
 *      fails the audit.
 *
 *   9. Selecting a queue row — or the next-appointment card — opens the
 *      appointment detail in the shared drawer over the schedule (plan
 *      section 4), never by navigating away. The drawer is the same
 *      `AppointmentDetailDrawer` the owner run sheet uses, and it offers
 *      only the actions `drawerActionsFor` derives: the operator
 *      transitions the backend permits for the staff role
 *      (`bookings.edit`: pending -> confirmed; confirmed -> completed /
 *      no_show) plus the reason-required operator cancel, gated on
 *      `bookings.cancel` — which the staff role does not hold by default,
 *      so staff see no cancel action unless a company-scoped custom-role
 *      grant gives it to them. Every queue row carries its operation
 *      version, so actions are version-checked; a row without a version
 *      opens detail with no actions, never a guessed one.
 *
 * @module src/lib/flow-view
 */

import { WORKLINE_TONES, type WorklineTone } from "@/lib/workline-signature";

export const FLOW_VIEW_CONTRACT_VERSION = "5.4.0";

/* ---------------------------------------------------------------------------
 * 1. Lead model — a closed three, derived from real counts.
 * --------------------------------------------------------------------------- */

/**
 * The staff flow lead. One answer per render, chosen from real data:
 *
 *   - `next-appointment`: the staff member has at least one confirmed
 *     booking ahead — the day already has an appointment with their name on
 *     it, and preparation state determines what happens next.
 *   - `queue-wait`: pending work exists but nothing confirmed is upcoming
 *     (nothing ahead in the governed upcoming window). The honest lead is
 *     to say the queue is waiting, not to pretend there is a confirmed
 *     next step.
 *   - `calm`: no upcoming work at all. The surface says so plainly and
 *     offers the one next action instead of padding with metrics.
 *
 * Staff leads are personal by construction: they derive only from the
 * staff member's own bookings. The company-wide conflict and confirmation
 * pressures belong to the owner Decision Deck (5.1), not to this surface.
 */
export const FLOW_LEADS = ["next-appointment", "queue-wait", "calm"] as const;
export type FlowLead = (typeof FLOW_LEADS)[number];
export const FLOW_LEAD_COUNT = FLOW_LEADS.length; // exactly 3

/**
 * Preparation / handoff posture. Derived purely from `scheduled_at`, the
 * governed service duration, and the pinned windows — never from booking
 * notes, customer answers, or any contact content.
 */
export const FLOW_PREP_KINDS = ["ahead", "preparing", "in-progress", "handoff-due"] as const;
export type FlowPrepKind = (typeof FLOW_PREP_KINDS)[number];
export const FLOW_PREP_KIND_COUNT = FLOW_PREP_KINDS.length;

/**
 * Availability status, derived strictly from `staff_availability` rows for
 * the current weekday with genuine time intersection against now. No
 * free-text fields exist in the source table, and the contract refuses to
 * invent one.
 */
export const FLOW_AVAILABILITY_KINDS = ["on-duty", "off-duty", "not-scheduled"] as const;
export type FlowAvailabilityKind = (typeof FLOW_AVAILABILITY_KINDS)[number];
export const FLOW_AVAILABILITY_KIND_COUNT = FLOW_AVAILABILITY_KINDS.length;

/**
 * Preparation window: the appointment is the "next thing" once it enters
 * this distance of now. Thirty minutes is the honest preparation band for
 * service work — closer than an hour, longer than a coffee break.
 */
export const PREP_WINDOW_MS: number = 30 * 60 * 1000;

/**
 * Handoff window: an appointment whose end (`scheduled_at` + duration)
 * landed inside this distance of now still deserves the staff member's
 * attention — paperwork, notes to the next appointment, equipment.
 */
export const HANDOFF_WINDOW_MS: number = 30 * 60 * 1000;

/* ---------------------------------------------------------------------------
 * 2. Lead derivation — pure, count-driven, testable.
 * --------------------------------------------------------------------------- */

export interface DeriveFlowLeadInput {
  /** Confirmed bookings the staff member has ahead (after now). */
  upcomingConfirmedCount: number;
  /** Pending bookings the staff member has waiting. */
  pendingCount: number;
  /**
   * True when the schedule is genuinely empty — no upcoming or pending
   * work at all. An empty schedule cannot "wait" for anything.
   */
  isEmpty: boolean;
  /**
   * Pending rows already sitting in the staff member's own queue
   * (bounded, chronological). P6 (2026-11-25): pendingCount is now
   * day-scoped like the Decision Deck, so it already counts today's
   * pending work; the queue rows remain a second signal — a pending row
   * in the queue is proof the work is still waiting even when a count
   * read degraded, so they count here too.
   */
  pendingQueueCount?: number;
}

/**
 * Derive the single flow lead from real counts. Non-finite inputs degrade
 * to `calm` rather than asserting — a degraded read must never claim a
 * confirmed appointment the server could not prove.
 */
export function deriveFlowLead(input: DeriveFlowLeadInput): FlowLead {
  const safe =
    input !== null && typeof input === "object" ? (input as Partial<DeriveFlowLeadInput>) : {};
  const upcoming = Number.isFinite(safe.upcomingConfirmedCount)
    ? Math.max(0, Math.floor(safe.upcomingConfirmedCount as number))
    : 0;
  const pending = Number.isFinite(safe.pendingCount)
    ? Math.max(0, Math.floor(safe.pendingCount as number))
    : 0;
  const pendingQueue = Number.isFinite(safe.pendingQueueCount)
    ? Math.max(0, Math.floor(safe.pendingQueueCount as number))
    : 0;
  const isEmpty = safe.isEmpty === true;

  if (upcoming > 0) return "next-appointment";
  if (isEmpty) return "calm";
  if (pending > 0 || pendingQueue > 0) return "queue-wait";
  return "calm";
}

/* ---------------------------------------------------------------------------
 * 3. Preparation posture — time-math against the governed windows.
 * --------------------------------------------------------------------------- */

/**
 * The preparation posture of an appointment relative to now. Pure function
 * over instants and a duration; the server supplies `startIso`,
 * `durationMinutes`, and the clock; nothing customer-shaped touches this.
 */
export function prepKindFor(params: {
  startIso: string;
  /** Minutes; null/invalid yields the conservative "ahead" posture. */
  durationMinutes: number | null;
  nowMs?: number;
}): FlowPrepKind {
  const start = Date.parse(params.startIso);
  if (!Number.isFinite(start)) return "ahead";
  const now =
    typeof params.nowMs === "number" && Number.isFinite(params.nowMs) ? params.nowMs : Date.now();
  const durationMs =
    typeof params.durationMinutes === "number" && Number.isFinite(params.durationMinutes)
      ? params.durationMinutes * 60_000
      : 0;
  const end = start + durationMs;
  const untilStart = start - now;
  const sinceEnd = now - end;

  // The appointment is actively in flight: now sits inside [start, end].
  if (now >= start && now <= end) return "in-progress";
  // Just finished: the staff member is inside the handoff window.
  if (now > end && sinceEnd <= HANDOFF_WINDOW_MS) return "handoff-due";
  // Within the preparation band of a future appointment.
  if (now < start && untilStart <= PREP_WINDOW_MS) return "preparing";
  return "ahead";
}

/* ---------------------------------------------------------------------------
 * 4. Availability — strict weekday/time intersection, closed kinds.
 * --------------------------------------------------------------------------- */

/**
 * JavaScript weekday index (Sun=0 … Sat=6) to the governed availability row
 * weekday index. The table stores Sunday as 0 — the contract pins that
 * mapping explicitly so the two never drift.
 */
export const JS_WEEKDAY_TO_ROW: Record<number, 0 | 1 | 2 | 3 | 4 | 5 | 6> = {
  0: 0,
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
} as const;

export interface AvailabilityRow {
  weekday: number;
  /** "HH:MM" local time on the governed row; free text is absent by schema. */
  start_time: string;
  end_time: string;
}

function parseDayTime(spec: string): number | null {
  // "HH:MM" — the schema stores times as strings; anything else is a bad
  // row and must not fabricate availability.
  const match = /^(\d{1,2}):(\d{2})/.exec(spec);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Company-local weekday (0 = Sunday) and minutes since local midnight for
 * one instant in `timezone` — the Intl-parts twin of minutesInTimezone, so
 * the staff availability kind is computed on the company's clock, not the
 * server's. Returns null for an invalid/missing zone (the caller then
 * falls back to server-local time, the pre-P7 behaviour) or an invalid
 * instant. Pure and unit-tested (America/Toronto around midnight).
 */
export function companyWeekdayAndMinutes(
  nowMs: number,
  timezone: string | null | undefined,
): { weekday: number; minutes: number } | null {
  if (!Number.isFinite(nowMs)) return null;
  const tz =
    typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : null;
  if (!tz) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(nowMs));
    const get = (type: Intl.DateTimeFormatPartTypes): string | null => {
      const part = parts.find((p) => p.type === type);
      return part ? part.value : null;
    };
    const weekdayShort = get("weekday");
    const hour = Number(get("hour") ?? "NaN");
    const minute = Number(get("minute") ?? "NaN");
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
      weekdayShort ?? "",
    );
    if (weekday < 0 || !Number.isFinite(hour) || !Number.isFinite(minute)) return null;
    return { weekday, minutes: hour * 60 + minute };
  } catch {
    return null;
  }
}

/**
 * Resolve today's availability kind strictly from governed rows. A row
 * counts as on-duty only when today's minute-of-day sits inside an
 * intersection of its start and end times — partial rows, malformed rows,
 * and days without rows all resolve to closed kinds, never to invented
 * availability.
 *
 * P7 (2026-11-25): the weekday and minute-of-day are computed in the
 * COMPANY timezone when one is passed (resolved by getStaffFlowView the
 * way getStaffTodaySchedule already does). Without a timezone the
 * server-local clock applies, as before — a Toronto company read in UTC
 * was up to 5 hours wrong, and the wrong weekday near midnight. An
 * invalid zone falls back to UTC (the companyDayBounds rule), never to
 * an invented zone. DST is handled by the zone-aware wall-clock read —
 * a spring-forward or fall-back day still yields exactly one local
 * weekday and minute.
 */
export function availabilityKindForToday(
  rows: AvailabilityRow[],
  nowMs?: number,
  timezone?: string | null,
): FlowAvailabilityKind {
  if (!Array.isArray(rows) || rows.length === 0) return "not-scheduled";
  const now = new Date(typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now());
  const { weekday, minutes } = weekdayAndMinutesInZone(now, timezone ?? null);
  const weekdayRow = JS_WEEKDAY_TO_ROW[weekday];
  const todayRows = rows.filter(
    (row) => typeof row.weekday === "number" && row.weekday === weekdayRow,
  );
  if (todayRows.length === 0) return "not-scheduled";
  const onDuty = todayRows.some((row) => {
    const start = parseDayTime(row.start_time);
    const end = parseDayTime(row.end_time);
    if (start === null || end === null) return false;
    if (end <= start) return false;
    return minutes >= start && minutes < end;
  });
  return onDuty ? "on-duty" : "off-duty";
}

/**
 * The governed "next" over the personal queue (P6, 2026-11-25): the
 * earliest ACTIVE (pending or confirmed) queue row at or after now — the
 * same definition as selectNextUpcoming on the Decision Deck and the
 * Today composer's next-upcoming query. The queue is chronological and
 * active-only, so the first row at or after now wins; its status is
 * already labelled (statusLabel) on the envelope. Pure and unit-tested
 * (seed case: Nov 28, Mara Haddad 14:00 pending is "next").
 */
export function selectNextQueueRow(
  queue: FlowQueueRow[],
  nowMs: number,
): FlowQueueRow | null {
  if (!Array.isArray(queue)) return null;
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  for (const row of queue) {
    // Active only: the queue is active-only by query construction, but a
    // cancelled/completed/no-show row handed to this selector (e.g. a
    // released block carried for the drawer) is never "next".
    if (row.status !== "pending" && row.status !== "confirmed") continue;
    const at = Date.parse(row.scheduledAt);
    if (!Number.isFinite(at)) continue;
    if (at >= now) return row;
  }
  return null;
}

/**
 * The local weekday (Sun=0 … Sat=6) and minute-of-day of `now` in
 * `timezone`. Pure wall-clock read via Intl — no new date code, same
 * fallback rule as the company-day helpers (an invalid or missing zone
 * falls back to UTC). Without a zone the server-local clock applies.
 */
export function weekdayAndMinutesInZone(
  now: Date,
  timezone: string | null,
): { weekday: number; minutes: number } {
  const instant = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const tz =
    typeof timezone === "string" && timezone.trim().length > 0 ? timezone.trim() : null;
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(instant);
      const get = (type: Intl.DateTimeFormatPartTypes): string => {
        const part = parts.find((p) => p.type === type);
        return part ? part.value : "";
      };
      const weekdayName = get("weekday");
      const weekdayMap: Record<string, number> = {
        Sun: 0,
        Mon: 1,
        Tue: 2,
        Wed: 3,
        Thu: 4,
        Fri: 5,
        Sat: 6,
      };
      const weekday = weekdayMap[weekdayName];
      const hour = Number(get("hour"));
      const minute = Number(get("minute"));
      if (
        typeof weekday === "number" &&
        Number.isFinite(hour) &&
        Number.isFinite(minute)
      ) {
        return { weekday, minutes: (hour % 24) * 60 + minute };
      }
    } catch {
      // Invalid zone — fall through to the UTC fallback below.
    }
    return {
      weekday: instant.getUTCDay(),
      minutes: instant.getUTCHours() * 60 + instant.getUTCMinutes(),
    };
  }
  return {
    weekday: instant.getDay(),
    minutes: instant.getHours() * 60 + instant.getMinutes(),
  };
}

/* ---------------------------------------------------------------------------
 * 5. Copy — the flow lead speaks in plain operational English.
 * --------------------------------------------------------------------------- */

/**
 * Closed tone set for the lead surface. The decision deck re-exports the
 * Workline palette; the flow view carries the same four so the two homes
 * can never disagree about what a tone means — but coral is reserved for
 * fault surfaces and must not appear on a normal lead.
 */
export const FLOW_TONES: readonly WorklineTone[] = ["aqua", "amber", "blue"] as const;

export interface FlowLeadEntry {
  lead: FlowLead;
  title: string;
  why: string;
  nextActionLabel: string;
  nextActionPath: string;
  tone: WorklineTone;
}

/**
 * Lead copy. Every lead has exactly one next action landing on a sanctioned
 * route — the flow view never manufactures destinations.
 */
export const FLOW_LEAD_COPY: Record<FlowLead, FlowLeadEntry> = {
  "next-appointment": {
    lead: "next-appointment",
    title: "Your next appointment is up",
    why: "A confirmed booking with your name is ahead — preparation state drives what happens next.",
    nextActionLabel: "Open appointment",
    nextActionPath: "/dashboard/calendar",
    tone: "aqua",
  },
  "queue-wait": {
    lead: "queue-wait",
    title: "Your queue is waiting",
    why: "Nothing confirmed is upcoming yet, but pending work is on the board — this is the work that needs attention.",
    nextActionLabel: "Review queue",
    nextActionPath: "/dashboard/bookings",
    tone: "amber",
  },
  calm: {
    lead: "calm",
    title: "Your schedule is clear",
    why: "Nothing scheduled today — the day is genuinely open.",
    nextActionLabel: "Browse services",
    nextActionPath: "/dashboard/services",
    tone: "blue",
  },
} as const;

/* ---------------------------------------------------------------------------
 * 6. Personal queue — chronological, bounded, own-customers-only (D7).
 * --------------------------------------------------------------------------- */

export const FLOW_QUEUE_MAX_ROWS = 10;

export interface FlowQueueRow {
  id: string;
  /**
   * Customer column — the governed label. D7 (own-customers-only): the
   * queue holds only the viewer's own appointments, so this is the
   * customer's real name, falling back to "Customer booking" when the
   * name is absent. The wire never carries customer_email,
   * customer_phone, notes, or question_answers; the static audit
   * enforces this in the server source.
   */
  customerLabel: string;
  scheduledAt: string;
  // The queue derivation only ever produces pending / confirmed rows, but
  // the wider union carries schedule blocks (finished, released, no-show)
  // to the shared detail drawer with their real status — a released block
  // must never be re-labelled confirmed to fit the queue type.
  status: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
  /**
   * The booking's optimistic-concurrency version (bookings.operation_version)
   * — the value the operator transition and cancellation commands must send
   * back. Null only when the server could not read it; a row without a
   * version renders no action in the detail drawer (fail closed), never a
   * guessed one.
   */
  operationVersion: number | null;
  serviceName: string | null;
  /** Duration in minutes; null when the service row is absent. */
  durationMinutes: number | null;
}

export const FLOW_QUEUE_STATUS_LABELS: Record<FlowQueueRow["status"], string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
} as const;

/**
 * Chronological ordering for the personal queue — earlier `scheduled_at`
 * first, tie-broken by id (stable insertion order), empty timestamps pushed
 * to the end. The queue never re-sorts on the client: the server decides.
 */
export function sortFlowQueueChronologically(rows: FlowQueueRow[]): FlowQueueRow[] {
  return [...rows].sort((a, b) => {
    const cmp = a.scheduledAt.localeCompare(b.scheduledAt);
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
}

/**
 * The one sanctioned next action for a queue row — closed set, no invented
 * destinations. Rows route to the calendar for confirmed bookings and to
 * the bookings surface for pending ones.
 */
export function nextSafeActionFor(row: FlowQueueRow): string {
  return row.status === "pending" ? "/dashboard/bookings" : "/dashboard/calendar";
}

/**
 * Bounded row cap enforced at derivation time, not at render time — the
 * component must never slice a wire it was already handed unbounded data
 * for.
 */
/**
 * The clock for a staff queue/NEXT time: company-local 24-hour when the
 * zone is known, viewer-local 24-hour otherwise — never 12-hour, never a
 * different clock from the schedule axis beside it (D2). An invalid zone
 * falls back to the viewer-local 24-hour form; an unparseable instant
 * renders as "" rather than throwing mid-row.
 */
export function formatAppointmentTime(iso: string, companyTimezone?: string | null): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const tz =
    typeof companyTimezone === "string" && companyTimezone.trim().length > 0
      ? companyTimezone.trim()
      : null;
  if (tz) {
    try {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: tz,
      });
    } catch {
      // Invalid zone falls back to the viewer-local 24-hour form below.
    }
  }
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

export function boundedFlowQueue(rows: FlowQueueRow[]): FlowQueueRow[] {
  return sortFlowQueueChronologically(rows).slice(0, FLOW_QUEUE_MAX_ROWS);
}

/* ---------------------------------------------------------------------------
 * 7. Sanctioned routes — closed set, no invented destinations.
 * --------------------------------------------------------------------------- */

export const FLOW_VIEW_ACTION_PATHS = [
  "/dashboard/calendar",
  "/dashboard/bookings",
  "/dashboard/services",
  "/dashboard/inbox",
] as const;
export type FlowViewActionPath = (typeof FLOW_VIEW_ACTION_PATHS)[number];
export const FLOW_VIEW_ACTION_PATH_COUNT = FLOW_VIEW_ACTION_PATHS.length;

export function isValidFlowViewActionPath(path: string): path is FlowViewActionPath {
  return (FLOW_VIEW_ACTION_PATHS as readonly string[]).includes(path);
}

/* ---------------------------------------------------------------------------
 * 8. Owner-residue exclusion — removed, not disabled.
 * --------------------------------------------------------------------------- */

/**
 * The vocabulary the staff home must never utter as a metric. The TODO.md
 * §5.2 item is explicit: remove owner financial, growth, billing, and
 * configuration residue rather than merely disabling it — so the static
 * audit scans the implementation surfaces for every token and fails the
 * build if any slip through. "quota" and "owner" are deliberately absent:
 * "quota" collides with the legitimate workspace error class, and "owner"
 * must remain speakable in the unlinked-staff copy ("Ask the workspace
 * owner to link this account"). "financial" is the catch-all token that
 * keeps management-burden language out of render paths.
 */
export const FORBIDDEN_STAFF_METRICS = [
  "revenue",
  "financial",
  "growth",
  "billing",
  "configuration",
  "earnings",
  "income",
  "profit",
  "rating",
  "ratings",
  "performance",
] as const;

export function isStaffMetricForbidden(name: string): boolean {
  const needle = String(name ?? "").toLowerCase();
  return (FORBIDDEN_STAFF_METRICS as readonly string[]).some((token) => needle.includes(token));
}

/* ---------------------------------------------------------------------------
 * 9. Refresh policy — bounded band, validated.
 * --------------------------------------------------------------------------- */

export const FLOW_VIEW_REFRESH_MIN_INTERVAL_MS = 30_000;
export const FLOW_VIEW_REFRESH_MAX_INTERVAL_MS = 90_000;

/**
 * Validate a refresh configuration against the governed band. Stale time
 * has a 30 s floor (below it the Workline context and the flow view would
 * thrash), and the refetch interval must sit inside the 30–90 s band —
 * faster polls would outpace the workspace buckets, slower polls would
 * leave a staff member reading stale flow state during a busy shift.
 */
export function validateFlowViewRefreshConfig(config: {
  staleTimeMs?: number;
  refetchIntervalMs?: number;
}): boolean {
  if (config === null || typeof config !== "object") return false;
  const stale =
    typeof config.staleTimeMs === "number" ? config.staleTimeMs : FLOW_VIEW_REFRESH_MIN_INTERVAL_MS;
  const interval =
    typeof config.refetchIntervalMs === "number"
      ? config.refetchIntervalMs
      : FLOW_VIEW_REFRESH_MIN_INTERVAL_MS;
  if (!Number.isFinite(stale) || stale < FLOW_VIEW_REFRESH_MIN_INTERVAL_MS) return false;
  if (!Number.isFinite(interval)) return false;
  if (interval < FLOW_VIEW_REFRESH_MIN_INTERVAL_MS || interval > FLOW_VIEW_REFRESH_MAX_INTERVAL_MS)
    return false;
  return true;
}

/* ---------------------------------------------------------------------------
 * 10. Query identity — one key, one endpoint.
 * --------------------------------------------------------------------------- */

export const FLOW_VIEW_QUERY_KEY = "staff-flow-view";

export const FLOW_VIEW_WIRE_PAYLOAD_ALLOWED_FIELDS = [
  "linked",
  "lead",
  "staffLabel",
  "companyLabel",
  "companyTimezone",
  "viewedDay",
  "isToday",
  "nextAppointment",
  "pendingCount",
  "oldestPendingAt",
  "queue",
  "queueRowCount",
  "releasedRows",
  "reminderFailedCount",
  "reminderFailedRows",
  "availabilityKind",
  "handoffDue",
  "partial",
  "fetchedAt",
] as const;

export const FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS = [
  "customer_email",
  "customer_phone",
  "notes",
  "question_answers",
] as const;

export function isFlowPayloadFieldForbidden(name: string): boolean {
  return (FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS as readonly string[]).includes(
    String(name ?? ""),
  );
}
