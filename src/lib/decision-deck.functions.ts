import { BOOKING_LIFECYCLE_STATUSES } from "@/lib/booking-lifecycle";
/**
 * QUE Step 2 — Today run-sheet server functions.
 *
 * The owner's home-page run sheet. One endpoint, one derivation, and every
 * rule from the decision-deck contract enforced here on the wire.
 *
 * The deck is day-navigable: an optional `day` input (YYYY-MM-DD in the
 * company timezone) selects the viewed day; without it the deck renders
 * the company's today. Every day-scoped read below — the summary counts,
 * the run sheet, the conflict probe, the cancelled rows, the waitlist
 * window — uses the same viewed-day bounds, so the schedule and the counts
 * can never disagree about which day is on screen.
 *
 * Real-life behaviors, not thin wrappers:
 *
 *   1. Every call is rate-limited through the workspace bucket registry
 *      (`workspace.decision`, 10 req / 60 s) — the deck is the owner's
 *      doorway into the day, and doorways get limited.
 *
 *   2. Every query runs inside resilientWorkspaceCall: transient Postgres
 *      noise retries with bounded backoff, timeouts classify honestly, and
 *      every attempt lands in the structured boundary log with latency and
 *      error class — never with customer content.
 *
 *   3. Partial degradation is first-class. If a secondary count (the
 *      overlap probe) fails after retries, the deck still renders — the
 *      lead decision downgrades conservatively and `partial: true` tells
 *      the health layer the story. The failure never invents a count.
 *
 *   4. Identity is name-only on the wire. Run sheet rows select the
 *      booking's customer name plus service and staff names; email, phone,
 *      and question answers stay off the wire. The static audit pins these
 *      select strings.
 *
 *   5. The lead decision is derived PURELY on the server from the governed
 *      priority model; the client receives the counts and the resolved
 *      priority so the contract, not the component, decides.
 *
 * @module src/lib/decision-deck.functions
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  WorkspaceError,
  classifySupabaseError,
  logWorkspaceFailure,
  resilientWorkspaceCall,
} from "@/lib/workspace-error.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { recordWorkspaceDiagnostic } from "@/lib/workspace-diagnostics.server";
import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import {
  companyDayBoundsForDate,
  companyLocalDateString,
  countDistinctReleasedSlots,
  countDistinctSlotGroups,
  deriveTopDecision,
  findOverlappingCandidates,
  isDeckDayEmpty,
  waitlistWindowTouchesDay,
  DECISION_QUERY_KEY,
  type DecisionPriority,
  type DecisionRunSheetRow,
  type OverlapCandidate,
  type ReminderFailedRow,
  type WaitlistWaitingRow,
  selectNextUpcoming,
  sortRunSheetChronologically,
} from "@/lib/decision-deck";

export const DECISION_DECK_ENDPOINT = "getOwnerDecisionDeck";

// The overlap probe uses a genuine same-staff window intersection inside
// the viewed company day (see §4) — counting bookings that merely sit near
// each other in a rolling window was the false positive this fix removes.

/** The wire payload — counts, resolved priority, name-carrying rows, stamps. */
type DayStatusCounts = Record<(typeof BOOKING_LIFECYCLE_STATUSES)[number], number>;

export interface OwnerDecisionDeck {
  /** Owner workspace name resolved in the same authorized request. */
  companyName: string | null;
  /** Public book-page slug resolved in the same authorized request — the
   * New booking action renders only once this is known, never a dead link. */
  companySlug: string | null;
  /** The company timezone the day scope and the heading date are computed in (UTC fallback). */
  companyTimezone: string | null;
  /** The YYYY-MM-DD company-local day actually rendered (the requested day, or the company's today). */
  viewedDay: string;
  /** True when the viewed day is the company's today — the "back to today" control hides itself. */
  isToday: boolean;
  /** The governed lead priority, resolved server-side from real counts. */
  priority: DecisionPriority;
  /** Exact count of pending bookings awaiting owner confirmation ON THE VIEWED DAY (day-scoped in 6.0.0; was company-wide). */
  awaitingCount: number;
  /** Oldest pending booking's updated_at on the viewed day, or null when none is pending — the attention item's "waiting since". */
  oldestPendingAt: string | null;
  /** True when two or more confirmed bookings genuinely overlap on the viewed day (same staff, intersecting windows). */
  hasConflict: boolean;
  /** The confirmed bookings involved in a genuine overlap, chronological — the attention item names these. Empty when there is no conflict. */
  conflictRows: DecisionRunSheetRow[];
  /** Count of active bookings scheduled on the viewed day in the company timezone — the exact day count; the sheet shows the first 10. */
  appointmentsCount: number;
  dayStatusCounts?: DayStatusCounts | null;
  /** Count of DISTINCT free slots released by cancellations on the viewed day — the summary line's open opportunities. Several cancelled bookings of one slot count once; a slot a live booking already refilled does not count. */
  releasedCount: number;
  /** The cancelled bookings on the viewed day, chronological and bounded, in the run-sheet row shape — the attention item names these. */
  cancelledRows: DecisionRunSheetRow[];
  /** True when the 10-row cancelled cap cut rows off (cancelledTotal > cancelledRows.length) — the attention item must say so, never silently show fewer cancellations than the count. (P3, 2026-11-25.) */
  cancelledTruncated: boolean;
  /** Exact count of cancelled bookings on the viewed day (the cancelledRows cap is 10; this is the true total). */
  cancelledTotal: number;
  /** Count of waiting waitlist entries whose preferred window touches the viewed day. */
  waitingCount: number;
  /** Exact count of ALL waiting waitlist entries for the company (any day) — the touching count above is read through a 20-row window, so this is the honest total behind it. (P9, 2026-11-25.) */
  waitingTotal: number;
  /** True when the 20-row waitlist window may have missed touching entries (waitingTotal > rows read) — waitingCount is then a lower bound, not the total. */
  waitlistTruncated: boolean;
  /** The waiting waitlist entries, oldest first, bounded — name + preferred window only. */
  waitingRows: WaitlistWaitingRow[];
  /** Count of reminders that failed to send for the viewed day's bookings. */
  reminderFailedCount: number;
  /** The failed reminders, oldest first, bounded — booking, channel, and recorded error only. */
  reminderFailedRows: ReminderFailedRow[];
  /** True when the company has at least one booking (any status, any day) — distinguishes a new business (guided setup) from an empty day. */
  hasAnyBookings: boolean;
  /** Next confirmed booking's scheduled_at from now onward, or null. No customer content. Drives the empty-day "next upcoming booking" line. Kept confirmed-only for the existing component; the governed "next" is nextUpcomingAt below. */
  nextConfirmedAt: string | null;
  /** The governed "next" (P6, 2026-11-25): earliest ACTIVE (pending or confirmed) booking at or after now, or null — the same definition the Today schedule and the staff Flow View use. */
  nextUpcomingAt: string | null;
  /** The status of nextUpcomingAt — a pending "next" is visibly pending, never silently promoted to confirmed. Null when there is no next booking. */
  nextUpcomingStatus: "pending" | "confirmed" | null;
  /** True when there is nothing on the viewed day and nothing awaiting — the genuinely empty surface. */
  isEmpty: boolean;
  /** Chronological run sheet rows for the viewed day in the company timezone, bounded.
   * Each row carries the booking's real customer name (null when absent) and
   * the booking id the short reference derives from. */
  runSheet: DecisionRunSheetRow[];
  /** True when the 10-row run-sheet cap cut rows off (runSheetTotal > runSheet.length) — the summary line says N appointments while only 10 rows render, so the UI must say "Showing 10 of N". (P3, 2026-11-25.) */
  runSheetTruncated: boolean;
  /** Exact count of active bookings on the viewed day — the run sheet's true total (same set appointmentsCount counts). */
  runSheetTotal: number;
  /** True when any bounded read truncated a set a returned count depends on (run sheet 10, cancelled 10, waitlist 20, slot inputs 200, conflict probe 50, reminder failures 20) — the counts are exact only within their caps. */
  truncated: boolean;
  /** True when a secondary query only partially recovered after retries. */
  partial: boolean;
  /** True when the primary counts query failed — counts must not render as fact. */
  primaryFailed: boolean;
  /** True when the run-sheet query failed — the schedule must show an error, not "empty". */
  sheetFailed: boolean;
  /** Server-side generation stamp for staleness rendering. */
  fetchedAt: string;
}

/**
 * Sanctioned active statuses for the upcoming window — closed set, matching
 * the pulse module's ACTIVE_BOOKING_STATUSES exactly so both surfaces agree
 * on what "upcoming" means.
 */
const DECISION_ACTIVE_STATUSES = ["pending", "confirmed"] as const;

function isActiveStatus(status: string): status is (typeof DECISION_ACTIVE_STATUSES)[number] {
  return (DECISION_ACTIVE_STATUSES as readonly string[]).includes(status);
}

/**
 * Owner Decision Deck. Leads the owner home with the run sheet for one
 * company day — the summary line, the chronological run sheet, and the
 * attention queue — all derived on the server from verified sources.
 * Optional `day` input (YYYY-MM-DD in the company timezone) selects the
 * viewed day; without it the deck renders the company's today.
 */
export const getOwnerDecisionDeck = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({ day: CompanyLocalDateSchema.optional() })
      .optional()
      .default({})
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const request = getRequest();
    const userId = context.userId;
    const startedAt = Date.now();

    // 1. Rate-limit doorway: 10 requests per 60 seconds, fails closed.
    const rate = await checkWorkspaceBucket(request, "workspace.decision", userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass: "quota",
        latencyMs: Date.now() - startedAt,
        retryable: true,
        detail: "decision deck rate limited",
      });
      throw new WorkspaceError({
        klass: "quota",
        endpoint: DECISION_DECK_ENDPOINT,
        retryable: true,
        message: "This page is limited. Please wait a moment.",
      });
    }

    // 2. Resolve the owner's company (owner only — the deck is an owner
    //    surface; staff arrive through the Flow View path). The company
    //    timezone anchors the day: "today" is the company's calendar day,
    //    not the server's UTC day and not the browser's local day.
    let companyId: string | null = null;
    let companyName: string | null = null;
    let companySlug: string | null = null;
    let companyTimezone: string | null = null;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: owned, error } = await context.supabase
            .from("companies")
            .select("id, name, slug, timezone")
            .eq("owner_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!owned) return null;
          companyId = owned.id;
          companyName = owned.name;
          companySlug = typeof owned.slug === "string" ? owned.slug : null;
          companyTimezone = typeof owned.timezone === "string" ? owned.timezone : null;
          return owned.id;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "owner company resolution degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
      // Without a company there is no deck: an empty surface beats a
      // fabricated one, and the health layer gets the failure class.
      // primaryFailed/sheetFailed stay false — the deck is empty, not
      // failed (there is nothing to count or schedule); partial: true
      // already marks it incomplete.
      return {
        companyName: null,
        companySlug: null,
        companyTimezone: null,
        viewedDay: companyLocalDateString(null, new Date()),
        isToday: true,
        priority: "calm" as DecisionPriority,
        awaitingCount: 0,
        oldestPendingAt: null,
        hasConflict: false,
        conflictRows: [],
        appointmentsCount: 0,
        dayStatusCounts: null,
        releasedCount: 0,
        cancelledRows: [],
        cancelledTruncated: false,
        cancelledTotal: 0,
        waitingCount: 0,
        waitingTotal: 0,
        waitlistTruncated: false,
        waitingRows: [],
        reminderFailedCount: 0,
        reminderFailedRows: [],
        hasAnyBookings: false,
        nextConfirmedAt: null,
        nextUpcomingAt: null,
        nextUpcomingStatus: null,
        isEmpty: true,
        runSheet: [],
        runSheetTruncated: false,
        runSheetTotal: 0,
        truncated: false,
        partial: true,
        primaryFailed: false,
        sheetFailed: false,
        fetchedAt: new Date().toISOString(),
      } satisfies OwnerDecisionDeck;
    }

    if (!companyId) {
      return {
        companyName: null,
        companySlug: null,
        companyTimezone: null,
        viewedDay: companyLocalDateString(null, new Date()),
        isToday: true,
        priority: "calm" as DecisionPriority,
        awaitingCount: 0,
        oldestPendingAt: null,
        hasConflict: false,
        conflictRows: [],
        appointmentsCount: 0,
        dayStatusCounts: null,
        releasedCount: 0,
        cancelledRows: [],
        cancelledTruncated: false,
        cancelledTotal: 0,
        waitingCount: 0,
        waitingTotal: 0,
        waitlistTruncated: false,
        waitingRows: [],
        reminderFailedCount: 0,
        reminderFailedRows: [],
        hasAnyBookings: false,
        nextConfirmedAt: null,
        nextUpcomingAt: null,
        nextUpcomingStatus: null,
        isEmpty: true,
        runSheet: [],
        runSheetTruncated: false,
        runSheetTotal: 0,
        truncated: false,
        partial: true,
        primaryFailed: false,
        sheetFailed: false,
        fetchedAt: new Date().toISOString(),
      } satisfies OwnerDecisionDeck;
    }

    // The viewed day: the requested company-local date, or the company's
    // today. Every read below (summary counts, conflict probe, run sheet,
    // cancelled rows, waitlist window) uses these same bounds, so the
    // schedule and the counts can never disagree about which day is on
    // screen. A booking earlier in the day stays in the sheet as past/done
    // — the old now−1h lower bound silently dropped this morning's bookings
    // once the hour passed, so the heading said "today" while the sheet
    // showed tomorrow.
    const now = new Date();
    const todayString = companyLocalDateString(companyTimezone, now);
    const viewedDay = data?.day ?? todayString;
    const day = companyDayBoundsForDate(companyTimezone, viewedDay);
    const isToday = viewedDay === todayString;
    // The count and rows share one database snapshot. A capped result cannot
    // establish complete counts for any status.
    const dayStatusCounts = (async () => {
      const { data: statuses, error, count } = await context.supabase.from("bookings")
        .select("status", { count: "exact" })
        .eq("company_id", companyId as string)
        .gte("scheduled_at", day.startIso)
        .lt("scheduled_at", day.endIso)
        .limit(5000);
      if (error || !statuses || count !== statuses.length) return null;
      const totals: DayStatusCounts = { confirmed: 0, pending: 0, completed: 0, cancelled: 0, no_show: 0 };
      for (const row of statuses) {
        if (!BOOKING_LIFECYCLE_STATUSES.includes(row.status)) return null;
        totals[row.status] += 1;
      }
      return totals;
    })().catch(() => null);
    const nowIso = now.toISOString();

    // 3. Primary counts: pending on the viewed day (+ oldest pending
    //    stamp), active bookings on the viewed day, DISTINCT free slots
    //    released by cancellations on the viewed day, and whether the
    //    company has any booking at all. These are the deck's authority —
    //    if they fail, the whole deck degrades. The appointments count is
    //    day-scoped, not "from now onward": it counts the same active
    //    bookings the run sheet draws from, including bookings earlier in
    //    the day (they render as past/done, they do not vanish) — but it
    //    is the exact day count, while the sheet shows only the first 10,
    //    so the two agree only up to the cap and `truncated` says so.
    //    The released count is distinct slots, not cancelled rows: several
    //    cancelled bookings of one slot count once, and a slot a live
    //    booking already refilled does not count — so the summary line
    //    agrees with the schedule's aggregated released blocks.
    //    hasAnyBookings distinguishes a new business (guided setup) from
    //    an empty day.
    let awaitingCount = 0;
    let oldestPendingAt: string | null = null;
    let appointmentsCount = 0;
    let releasedCount = 0;
    let cancelledTotal = 0;
    let releasedGroupCount = 0;
    let cancelledCount = 0;
    let hasAnyBookings = false;
    let primaryFailed = false;
    let releasedInputsTruncated = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const [
            pendingResult,
            oldestPendingResult,
            appointmentsResult,
            cancelledCountResult,
            releasedRowsResult,
            liveRowsResult,
            anyBookingsResult,
          ] = await Promise.all([
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .eq("status", "pending")
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso),
            context.supabase
              .from("bookings")
              .select("updated_at")
              .eq("company_id", companyId as string)
              .eq("status", "pending")
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso)
              .order("updated_at", { ascending: true })
              .limit(1)
              .maybeSingle(),
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso)
              .in("status", DECISION_ACTIVE_STATUSES),
            // P3: exact cancelled total for the day — the cancelled-rows
            // cap is 10, so the count behind "Showing 10 of N" is exact.
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .eq("status", "cancelled")
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso),
            context.supabase
              .from("bookings")
              .select("scheduled_at, staff_id, service:services(duration_minutes)")
              .eq("company_id", companyId as string)
              .eq("status", "cancelled")
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso)
              .limit(200),
            context.supabase
              .from("bookings")
              .select("scheduled_at, staff_id, service:services(duration_minutes)")
              .eq("company_id", companyId as string)
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso)
              .in("status", DECISION_ACTIVE_STATUSES)
              .limit(200),
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .limit(1),
          ]);
          if (pendingResult.error) throw pendingResult.error;
          if (oldestPendingResult.error) throw oldestPendingResult.error;
          if (appointmentsResult.error) throw appointmentsResult.error;
          if (cancelledCountResult.error) throw cancelledCountResult.error;
          if (releasedRowsResult.error) throw releasedRowsResult.error;
          if (liveRowsResult.error) throw liveRowsResult.error;
          if (anyBookingsResult.error) throw anyBookingsResult.error;
          awaitingCount = pendingResult.count ?? 0;
          oldestPendingAt =
            typeof oldestPendingResult.data?.updated_at === "string"
              ? oldestPendingResult.data.updated_at
              : null;
          appointmentsCount = appointmentsResult.count ?? 0;
          cancelledTotal = cancelledCountResult.count ?? 0;
          const shapeSlotRow = (row: Record<string, unknown>) => {
            const service = row.service as { duration_minutes?: number | null } | null;
            return {
              scheduledAt:
                typeof row.scheduled_at === "string" ? row.scheduled_at : "",
              durationMinutes:
                typeof service?.duration_minutes === "number"
                  ? (service.duration_minutes as number)
                  : null,
              staffKey:
                typeof row.staff_id === "string" ? (row.staff_id as string) : null,
            };
          };
          const cancelledSlots = (Array.isArray(releasedRowsResult.data)
            ? releasedRowsResult.data
            : []
          )
            .map((row) => shapeSlotRow(row as Record<string, unknown>))
            .filter((row) => row.scheduledAt.length > 0);
          const liveSlots = (Array.isArray(liveRowsResult.data)
            ? liveRowsResult.data
            : []
          )
            .map((row) => shapeSlotRow(row as Record<string, unknown>))
            .filter((row) => row.scheduledAt.length > 0);
          releasedCount = countDistinctReleasedSlots(cancelledSlots, liveSlots);
          // The uncapped distinct cancelled-slot group total: the released
          // detail's remainder math reads this, not the capped display
          // rows. The 200-row slot inputs bound it — a full fetch means
          // the released count itself may be truncated.
          releasedGroupCount = countDistinctSlotGroups(cancelledSlots);
          releasedInputsTruncated =
            (Array.isArray(releasedRowsResult.data) ? releasedRowsResult.data.length : 0) >= 200 ||
            (Array.isArray(liveRowsResult.data) ? liveRowsResult.data.length : 0) >= 200;
          cancelledCount = cancelledCountResult.count ?? 0;
          hasAnyBookings = (anyBookingsResult.count ?? 0) > 0;
          return {
            awaitingCount,
            oldestPendingAt,
            appointmentsCount,
            cancelledTotal,
            releasedCount,
            releasedGroupCount,
            cancelledCount,
            hasAnyBookings,
          };
        },
        { maxAttempts: 3 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      primaryFailed = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "primary deck counts degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 4. Capacity-conflict probe (secondary — partial if it degrades).
    //    Genuine overlap only: confirmed bookings in the viewed company day,
    //    on the SAME staff, whose [start, start+duration) windows actually
    //    intersect. The old probe counted any two confirmed bookings inside
    //    a rolling 2-hour window — two 30-minute slots an hour apart, or
    //    another day's bookings, counted as a conflict. Cancelled bookings
    //    never reach the check (status is confirmed-only), and adjacent
    //    slots (end === start) do not intersect. The probe returns the
    //    involved rows so the attention item can name them; when nothing
    //    displayed overlaps, hasConflict is false and no item renders.
    let hasConflict = false;
    let conflictRows: DecisionRunSheetRow[] = [];
    let conflictPartial = false;
    let conflictProbeTruncated = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: rows, error } = await context.supabase
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, staff_id, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)",
            )
            .eq("company_id", companyId as string)
            .eq("status", "confirmed")
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .order("scheduled_at", { ascending: true })
            // P9: raised 50 → 200 (2026-11-25) — the probe now covers the
            // same day the schedule covers, so a genuine overlap among
            // the 51st–200th confirmed bookings is no longer invisible.
            .limit(200);
          if (error) throw error;
          const shaped = (Array.isArray(rows) ? rows : []).map(
            (row: Record<string, unknown>) => {
              const service = row.service as {
                name?: string | null;
                duration_minutes?: number | null;
              } | null;
              const staff = row.staff as { display_name?: string | null } | null;
              return {
                row: {
                  id: String(row.id ?? ""),
                  customerName:
                    typeof row.customer_name === "string" ? row.customer_name : null,
                  scheduledAt:
                    typeof row.scheduled_at === "string" ? row.scheduled_at : "",
                  status: "confirmed" as const,
                  operationVersion:
                    typeof row.operation_version === "number"
                      ? (row.operation_version as number)
                      : null,
                  serviceName: service?.name ?? null,
                  durationMinutes:
                    typeof service?.duration_minutes === "number"
                      ? (service.duration_minutes as number)
                      : null,
                  staffDisplayName: staff?.display_name ?? null,
                  staffId: typeof row.staff_id === "string" ? row.staff_id : null,
                } satisfies DecisionRunSheetRow,
                candidate: {
                  id: String(row.id ?? ""),
                  scheduledAt:
                    typeof row.scheduled_at === "string" ? row.scheduled_at : "",
                  durationMinutes:
                    typeof service?.duration_minutes === "number"
                      ? (service.duration_minutes as number)
                      : null,
                  staffKey: typeof row.staff_id === "string" ? row.staff_id : null,
                } satisfies OverlapCandidate,
              };
            },
          );
          // A full 50-row probe means a 51st confirmed booking could
          // overlap one of them — the conflict set may be truncated.
          conflictProbeTruncated = shaped.length >= 50;
          const involved = findOverlappingCandidates(
            shaped.map((entry) => entry.candidate),
          );
          const involvedIds = new Set(involved.map((candidate) => candidate.id));
          conflictRows = shaped
            .filter((entry) => involvedIds.has(entry.row.id) && entry.row.id.length > 0)
            .map((entry) => entry.row);
          // A conflict needs more than one booking involved; a single row
          // can never overlap itself.
          hasConflict = conflictRows.length > 1;
          if (!hasConflict) conflictRows = [];
          return hasConflict;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      conflictPartial = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "overlap probe degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 5. Run sheet: chronological, bounded, name-carrying. Selects the
    //    booking's customer name (real name for the owner surface) plus
    //    service and staff names; email, phone, and question answers stay
    //    out of the select. The operation version rides along so the detail
    //    drawer can offer version-checked actions. Day-scoped to the viewed
    //    company day: a booking
    //    earlier in the day stays in the sheet (rendered past/done), and
    //    other days' bookings never appear under the viewed day's heading.
    let rows: DecisionRunSheetRow[] = [];
    let sheetPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, status, staff_id, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)",
            )
            .eq("company_id", companyId as string)
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .in("status", DECISION_ACTIVE_STATUSES)
            .order("scheduled_at", { ascending: true })
            .limit(10);
          if (error) throw error;
          rows = Array.isArray(data)
            ? data
                .map((row: Record<string, unknown>) => {
                  const service = row.service as {
                    name?: string | null;
                    duration_minutes?: number | null;
                  } | null;
                  const staff = row.staff as { display_name?: string | null } | null;
                  const rowStatus = row.status as string;
                  return {
                    id: String(row.id ?? ""),
                    customerName:
                      typeof row.customer_name === "string" ? row.customer_name : null,
                    scheduledAt: typeof row.scheduled_at === "string" ? row.scheduled_at : "",
                    status: isActiveStatus(rowStatus) ? rowStatus : "confirmed",
                    operationVersion:
                      typeof row.operation_version === "number"
                        ? (row.operation_version as number)
                        : null,
                    serviceName: service?.name ?? null,
                    durationMinutes:
                      typeof service?.duration_minutes === "number"
                        ? (service.duration_minutes as number)
                        : null,
                    staffDisplayName: staff?.display_name ?? null,
                    staffId: typeof row.staff_id === "string" ? row.staff_id : null,
                  } satisfies DecisionRunSheetRow;
                })
                .filter((row) => row.scheduledAt.length > 0 && row.id.length > 0)
            : [];
          rows = sortRunSheetChronologically(rows).slice(0, 10);
          return rows;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      sheetPartial = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "run sheet degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 5b. Cancelled rows: the released slots on the viewed day, in the
    //    same row shape as the run sheet, chronological and bounded — so
    //    the attention item and the released count are the same bookings.
    //    Same select (customer name + service + staff; email, phone,
    //    question answers stay out). A failed query marks cancelledPartial
    //    (never an empty-rows lie): the attention item is omitted, not
    //    shown as zero.
    let cancelledRows: DecisionRunSheetRow[] = [];
    let cancelledPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, status, staff_id, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)",
            )
            .eq("company_id", companyId as string)
            .eq("status", "cancelled")
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .order("scheduled_at", { ascending: true })
            .limit(10);
          if (error) throw error;
          cancelledRows = Array.isArray(data)
            ? data
                .map((row: Record<string, unknown>) => {
                  const service = row.service as {
                    name?: string | null;
                    duration_minutes?: number | null;
                  } | null;
                  const staff = row.staff as { display_name?: string | null } | null;
                  return {
                    id: String(row.id ?? ""),
                    customerName:
                      typeof row.customer_name === "string" ? row.customer_name : null,
                    scheduledAt: typeof row.scheduled_at === "string" ? row.scheduled_at : "",
                    status: "cancelled" as const,
                    operationVersion:
                      typeof row.operation_version === "number"
                        ? (row.operation_version as number)
                        : null,
                    serviceName: service?.name ?? null,
                    durationMinutes:
                      typeof service?.duration_minutes === "number"
                        ? (service.duration_minutes as number)
                        : null,
                    staffDisplayName: staff?.display_name ?? null,
                    staffId: typeof row.staff_id === "string" ? row.staff_id : null,
                  } satisfies DecisionRunSheetRow;
                })
                .filter((row) => row.scheduledAt.length > 0 && row.id.length > 0)
            : [];
          cancelledRows = sortRunSheetChronologically(cancelledRows).slice(0, 10);
          return cancelledRows;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      cancelledPartial = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "cancelled sheet degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 5c. Waiting waitlist entries whose preferred window touches the
    //    viewed day, oldest first, bounded. Name + preferred window only —
    //    email, phone, and notify tokens stay off the wire. The query is
    //    tenant-scoped (company_id); the day-window filter runs here on
    //    the server over the bounded set, never in the client. A failed
    //    query marks waitlistPartial (never an empty-rows lie).
    let waitingRows: WaitlistWaitingRow[] = [];
    let waitingCount = 0;
    let waitingTotal = 0;
    let waitlistTruncated = false;
    let waitlistPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          // P9: the exact total rides along — the touching count below is
          // read through a 20-row window, so without the total the deck
          // could not say whether a 21st waiter exists.
          const [{ data, error }, { count: totalWaiting, error: totalError }] =
            await Promise.all([
              context.supabase
                .from("waitlist")
                .select("id, customer_name, preferred_from, preferred_to, created_at")
                .eq("company_id", companyId as string)
                .eq("status", "waiting")
                .order("created_at", { ascending: true })
                .limit(20),
              context.supabase
                .from("waitlist")
                .select("id", { count: "exact", head: true })
                .eq("company_id", companyId as string)
                .eq("status", "waiting"),
            ]);
          if (error) throw error;
          if (totalError) throw totalError;
          waitingTotal = totalWaiting ?? 0;
          const shaped: WaitlistWaitingRow[] = (Array.isArray(data) ? data : [])
            .map((row: Record<string, unknown>) => ({
              id: String(row.id ?? ""),
              // A nameless waiter still waits: the entry counts toward
              // waitingCount with the neutral "Customer booking" label
              // (the same server-side fallback as the staff queue), never
              // dropped from the count and the rows for lacking a name.
              customerName:
                typeof row.customer_name === "string" && row.customer_name.length > 0
                  ? row.customer_name
                  : "Customer booking",
              preferredFrom:
                typeof row.preferred_from === "string" ? row.preferred_from : null,
              preferredTo:
                typeof row.preferred_to === "string" ? row.preferred_to : null,
            }))
            .filter((row) => row.id.length > 0);
          const touching = shaped.filter((row) =>
            waitlistWindowTouchesDay(row.preferredFrom, row.preferredTo, day),
          );
          waitingRows = touching.slice(0, 5);
          waitingCount = touching.length;
          // More waiting entries exist than the window read: the touching
          // count is a lower bound, not the total.
          waitlistTruncated = waitingTotal > shaped.length;
          return waitingRows;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      waitlistPartial = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "waitlist degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 5d. Failed reminders for the viewed day's bookings — the attention
    //    item the schedule workline already carries, now on the deck too.
    //    The day's booking ids come first (every status — a reminder can
    //    fail for a booking that was later cancelled), then the failures
    //    among them. Booking time + customer name ride along from the
    //    day's rows so the item can name the booking; email, phone, and
    //    question answers stay off the wire. A failed query marks
    //    reminderPartial (never an empty-rows lie).
    let reminderFailedRows: ReminderFailedRow[] = [];
    let reminderFailedCount = 0;
    let reminderPartial = false;
    let reminderTruncated = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: dayBookings, error: dayError } = await context.supabase
            .from("bookings")
            .select("id")
            .eq("company_id", companyId as string)
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .limit(200);
          if (dayError) throw dayError;
          const bookingIds = (Array.isArray(dayBookings) ? dayBookings : [])
            .map((row) => String((row as Record<string, unknown>).id ?? ""))
            .filter((id) => id.length > 0);
          reminderTruncated = bookingIds.length >= 200;
          if (bookingIds.length === 0) {
            reminderFailedRows = [];
            reminderFailedCount = 0;
            return reminderFailedRows;
          }
          const { data, error } = await context.supabase
            .from("reminders")
            .select("id, booking_id, channel, error")
            .in("booking_id", bookingIds)
            .eq("status", "failed")
            .order("scheduled_at", { ascending: true })
            .limit(20);
          if (error) throw error;
          const byId = new Map<string, DecisionRunSheetRow>();
          for (const row of [...rows, ...cancelledRows]) byId.set(row.id, row);
          reminderFailedRows = (Array.isArray(data) ? data : [])
            .map((row: Record<string, unknown>) => {
              const bookingId =
                typeof row.booking_id === "string" ? row.booking_id : "";
              if (bookingId.length === 0) return null;
              const booking = byId.get(bookingId);
              return {
                bookingId,
                scheduledAt: booking?.scheduledAt ?? null,
                customerName: booking?.customerName ?? null,
                channel: typeof row.channel === "string" ? row.channel : "",
                error: typeof row.error === "string" ? row.error : null,
              } satisfies ReminderFailedRow;
            })
            .filter((row): row is ReminderFailedRow => row !== null);
          reminderTruncated =
            reminderTruncated || (Array.isArray(data) ? data.length : 0) >= 20;
          reminderFailedCount = reminderFailedRows.length;
          return reminderFailedRows;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      reminderPartial = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "reminder failures degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 6. Next confirmed timestamp for the empty-day line — no identity.
    //    Only the viewed-today sheet can shortcut: its future confirmed
    //    row is the next upcoming booking. For any other viewed day the
    //    lookup runs from now onward, so a past day's sheet can never
    //    answer "what is next". A failed lookup degrades to null (and
    //    partial) rather than inventing a time. (Parsed comparison, not
    //    string comparison: the wire carries "+00:00" suffixes while nowIso
    //    carries ".000Z", and the two do not order lexicographically.)

    // 6. Next booking timestamps for the empty-day line — no identity.
    //    Two values ride the wire. nextConfirmedAt is the confirmed-only
    //    "next" the existing component renders (unchanged behaviour).
    //    nextUpcomingAt/nextUpcomingStatus are the governed "next" (P6,
    //    2026-11-25): the earliest ACTIVE (pending or confirmed) booking
    //    at or after now — the same definition the Today schedule and the
    //    staff Flow View use — with its status labelled, so a pending
    //    "next" is visibly pending. Only the viewed-today sheet can
    //    shortcut: its future rows are the next upcoming bookings. For
    //    any other viewed day the lookups run from now onward, so a past
    //    day's sheet can never answer "what is next". A failed lookup
    //    degrades to null (and partial) rather than inventing a time.
    //    (Parsed comparison, not string comparison: the wire carries
    //    "+00:00" suffixes while nowIso carries ".000Z", and the two do
    //    not order lexicographically.) Either shortcut can miss when 10+
    //    earlier active rows fill the sheet — the DB lookups are the
    //    backstop for whichever value the sheet did not answer.
    let nextConfirmedAt: string | null = null;
    let nextUpcomingAt: string | null = null;
    let nextUpcomingStatus: "pending" | "confirmed" | null = null;
    let nextPartial = false;
    const nowMs = Date.parse(nowIso);
    const nextTodayRow = isToday ? selectNextUpcoming(rows, nowMs) : undefined;
    const nextConfirmedTodayRow = isToday
      ? rows.find(
          (row) => row.status === "confirmed" && Date.parse(row.scheduledAt) >= nowMs,
        )
      : undefined;
    if (nextTodayRow) {
      nextUpcomingAt = nextTodayRow.scheduledAt;
      nextUpcomingStatus = nextTodayRow.status;
    }
    if (nextConfirmedTodayRow) {
      nextConfirmedAt = nextConfirmedTodayRow.scheduledAt;
    }
    if (!nextUpcomingAt || !nextConfirmedAt) {
      try {
        await resilientWorkspaceCall(
          DECISION_DECK_ENDPOINT,
          async () => {
            const [upcomingResult, confirmedResult] = await Promise.all([
              nextUpcomingAt
                ? Promise.resolve({
                    data: null as { scheduled_at?: unknown; status?: unknown } | null,
                    error: null,
                  })
                : context.supabase
                    .from("bookings")
                    .select("scheduled_at, status")
                    .eq("company_id", companyId as string)
                    .in("status", DECISION_ACTIVE_STATUSES)
                    .gte("scheduled_at", nowIso)
                    .order("scheduled_at", { ascending: true })
                    .limit(1)
                    .maybeSingle(),
              nextConfirmedAt
                ? Promise.resolve({
                    data: null as { scheduled_at?: unknown } | null,
                    error: null,
                  })
                : context.supabase
                    .from("bookings")
                    .select("scheduled_at")
                    .eq("company_id", companyId as string)
                    .eq("status", "confirmed")
                    .gte("scheduled_at", nowIso)
                    .order("scheduled_at", { ascending: true })
                    .limit(1)
                    .maybeSingle(),
            ]);
            if (upcomingResult.error) throw upcomingResult.error;
            if (confirmedResult.error) throw confirmedResult.error;
            if (!nextUpcomingAt && upcomingResult.data) {
              const at = upcomingResult.data.scheduled_at;
              const status = upcomingResult.data.status;
              if (typeof at === "string") {
                nextUpcomingAt = at;
                nextUpcomingStatus =
                  status === "pending" || status === "confirmed" ? status : null;
              }
            }
            if (
              !nextConfirmedAt &&
              confirmedResult.data &&
              typeof confirmedResult.data.scheduled_at === "string"
            ) {
              nextConfirmedAt = confirmedResult.data.scheduled_at;
            }
            return { nextUpcomingAt, nextConfirmedAt };
          },
          { maxAttempts: 2 },
        );
      } catch (raw) {
        const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
        nextPartial = true;
        logWorkspaceFailure({
          endpoint: DECISION_DECK_ENDPOINT,
          klass,
          latencyMs: Date.now() - startedAt,
          detail: "next confirmed lookup degraded",
        });
        recordWorkspaceDiagnostic({
          endpoint: DECISION_DECK_ENDPOINT,
          klass,
          latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
          source: DECISION_QUERY_KEY,
        });
      }
    }

    // 7. Resolve the lead decision PURELY from the governed priority model.
    //    isEmpty comes from the one shared rule (isDeckDayEmpty): a day
    //    with awaiting work is never empty, so the guard in
    //    deriveTopDecision cannot fire from a server-produced input.
    const isEmpty = isDeckDayEmpty({
      appointmentsCount,
      awaitingCount,
      rowCount: rows.length,
    });
    let priority: DecisionPriority = "calm";
    if (!primaryFailed) {
      priority = deriveTopDecision({ awaitingCount, hasConflict, isEmpty });
    }
    // When the primary counts could not be recovered we cannot honestly
    // claim "calm" — conflict stays provable (it survived its own probe),
    // otherwise the deck falls back to the conservative pending stance so
    // the operator checks rather than assumes.
    if (primaryFailed && !hasConflict) {
      priority = "awaiting-confirmation";
    }

    // Caps: a returned count is exact only within its bounded read. The
    // run sheet and the cancelled rows compare against exact counts; the
    // waitlist, conflict probe, reminder failures, and slot inputs report
    // "at bound" — a full fetch means a further row could exist.
    const truncated =
      appointmentsCount > rows.length ||
      cancelledCount > cancelledRows.length ||
      waitlistTruncated ||
      conflictProbeTruncated ||
      reminderTruncated ||
      releasedInputsTruncated;

    const deck = {
      companyName,
      companySlug,
      companyTimezone,
      viewedDay,
      isToday,
      priority,
      awaitingCount,
      oldestPendingAt,
      hasConflict,
      conflictRows,
      appointmentsCount,
      dayStatusCounts: await dayStatusCounts,
      releasedCount,
      cancelledRows,
      cancelledTruncated: cancelledTotal > cancelledRows.length,
      cancelledTotal,
      waitingCount,
      waitingTotal,
      waitlistTruncated,
      waitingRows,
      reminderFailedCount,
      reminderFailedRows,
      hasAnyBookings,
      nextConfirmedAt,
      nextUpcomingAt,
      nextUpcomingStatus,
      isEmpty,
      runSheet: rows,
      runSheetTruncated: appointmentsCount > rows.length,
      runSheetTotal: appointmentsCount,
      truncated,
      partial:
        primaryFailed ||
        conflictPartial ||
        sheetPartial ||
        cancelledPartial ||
        waitlistPartial ||
        reminderPartial ||
        nextPartial ||
        truncated,
      primaryFailed,
      sheetFailed: sheetPartial,
      fetchedAt: new Date().toISOString(),
    } satisfies OwnerDecisionDeck;

    recordWorkspaceDiagnostic({
      endpoint: DECISION_DECK_ENDPOINT,
      klass: "transient",
      latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
      source: DECISION_QUERY_KEY,
    });
    return deck;
  });
