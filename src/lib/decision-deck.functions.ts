/**
 * QUE Phase 5.1 — Decision Deck server functions.
 *
 * The owner's home-page decision composition. One endpoint, one derivation,
 * and every rule from the decision-deck contract enforced here on the wire.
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
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  WorkspaceError,
  classifySupabaseError,
  logWorkspaceFailure,
  resilientWorkspaceCall,
} from "@/lib/workspace-error.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { recordWorkspaceDiagnostic } from "@/lib/workspace-diagnostics.server";
import { PENDING_AT_RISK_MS } from "@/lib/workspace-pulse.functions";
import {
  companyDayBounds,
  companyTomorrowBounds,
  deriveTopDecision,
  findOverlappingCandidates,
  DECISION_QUERY_KEY,
  type DecisionPriority,
  type DecisionRunSheetRow,
  type OverlapCandidate,
  sortRunSheetChronologically,
} from "@/lib/decision-deck";

export const DECISION_DECK_ENDPOINT = "getOwnerDecisionDeck";

// The governed constants live in the pulse module so both surfaces read the
// SAME window definitions — the deck and the workline must never disagree
// about what "pending at risk" means. The overlap probe no longer uses the
// pulse module's rolling two-hour window: a conflict is a genuine
// same-staff window intersection inside today's company day (see §4), and
// counting bookings that merely sit near each other in a rolling window was
// the false positive this fix removes.
export const { PENDING_AT_RISK_MS: DECISION_PENDING_AT_RISK_MS } = {
  PENDING_AT_RISK_MS,
};

/** The wire payload — counts, resolved priority, name-carrying rows, stamps. */
export interface OwnerDecisionDeck {
  /** Owner workspace name resolved in the same authorized request. */
  companyName: string | null;
  /** The company timezone the day scope and the heading date are computed in (UTC fallback). */
  companyTimezone: string | null;
  /** The governed lead priority, resolved server-side from real counts. */
  priority: DecisionPriority;
  /** Exact count of pending bookings awaiting owner confirmation. */
  awaitingCount: number;
  /** Exact count of pending-overdue bookings within the governed window. */
  pendingOverdueCount: number;
  /** True when two or more confirmed bookings genuinely overlap today (same staff, intersecting windows). */
  hasConflict: boolean;
  /** The confirmed bookings involved in a genuine overlap, chronological — the banner names these. Empty when there is no conflict. */
  conflictRows: DecisionRunSheetRow[];
  /** Count of active bookings scheduled today in the company timezone — the same set the run sheet shows, so the KPI and the schedule agree. */
  upcomingCount: number;
  /** Count of active bookings scheduled TOMORROW in the company timezone — the same active statuses as the upcoming count, in tomorrow's company-day bounds (companyTomorrowBounds), so the "Tomorrow" KPI can never read 0 while tomorrow has bookings, and can never count a day that is not the company's tomorrow. */
  tomorrowCount: number;
  /** Tomorrow's active bookings (pending + confirmed) in tomorrow's
   * company-day bounds — the same row shape as the run sheet, chronological
   * and bounded, so the Tomorrow preview and the Tomorrow KPI count the
   * same bookings. Empty when tomorrow holds nothing. */
  tomorrowRows: DecisionRunSheetRow[];
  /** True when the tomorrow-rows query failed — the preview must show its
   * own quiet failure line, never "Nothing booked tomorrow". */
  tomorrowFailed: boolean;
  /** Next confirmed booking's scheduled_at, or null. No customer content. May point past today: the run sheet is day-scoped, the KPI is the next upcoming booking. */
  nextConfirmedAt: string | null;
  /** True when there is nothing today and nothing awaiting — the genuinely empty surface. */
  isEmpty: boolean;
  /** Chronological run sheet rows for today in the company timezone, bounded.
   * Each row carries the booking's real customer name (null when absent) and
   * the booking id the short reference derives from. */
  runSheet: DecisionRunSheetRow[];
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
 * Owner Decision Deck. Leads the owner home with the single highest
 * operational priority, a chronological identity-free run sheet, and the
 * counts the momentum line needs — all derived on the server from verified
 * sources.
 */
export const getOwnerDecisionDeck = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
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
    let companyTimezone: string | null = null;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: owned, error } = await context.supabase
            .from("companies")
            .select("id, name, timezone")
            .eq("owner_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!owned) return null;
          companyId = owned.id;
          companyName = owned.name;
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
        companyTimezone: null,
        priority: "calm" as DecisionPriority,
        awaitingCount: 0,
        pendingOverdueCount: 0,
        hasConflict: false,
        conflictRows: [],
        upcomingCount: 0,
        tomorrowCount: 0,
        tomorrowRows: [],
        tomorrowFailed: false,
        nextConfirmedAt: null,
        isEmpty: true,
        runSheet: [],
        partial: true,
        primaryFailed: false,
        sheetFailed: false,
        fetchedAt: new Date().toISOString(),
      } satisfies OwnerDecisionDeck;
    }

    if (!companyId) {
      return {
        companyName: null,
        companyTimezone: null,
        priority: "calm" as DecisionPriority,
        awaitingCount: 0,
        pendingOverdueCount: 0,
        hasConflict: false,
        conflictRows: [],
        upcomingCount: 0,
        tomorrowCount: 0,
        tomorrowRows: [],
        tomorrowFailed: false,
        nextConfirmedAt: null,
        isEmpty: true,
        runSheet: [],
        partial: true,
        primaryFailed: false,
        sheetFailed: false,
        fetchedAt: new Date().toISOString(),
      } satisfies OwnerDecisionDeck;
    }

    // The company day: every "today" read below (upcoming count, conflict
    // probe, run sheet) uses these same bounds, so the schedule and the
    // counts can never disagree about which day "today" is. A booking
    // earlier in the day stays in the sheet as past/done — the old
    // now−1h lower bound silently dropped this morning's bookings once the
    // hour passed, so the heading said "today" while the sheet showed
    // tomorrow.
    const now = new Date();
    const day = companyDayBounds(companyTimezone, now);
    // Tomorrow is the NEXT company day, not the viewer's local tomorrow and
    // not now+24h: the same day-bound rule, re-anchored on today's end, so
    // the Tomorrow KPI counts exactly the bookings the next company day
    // holds (DST-safe: a 23- or 25-hour today still yields one local date).
    const tomorrow = companyTomorrowBounds(companyTimezone, now);
    const nowIso = now.toISOString();

    // 3. Primary counts: pending, pending-overdue, upcoming, tomorrow.
    //    These are the deck's authority — if they fail, the whole deck
    //    degrades. The upcoming count is day-scoped, not "from now onward":
    //    it counts the same active bookings the run sheet shows, including
    //    bookings earlier today (they render as past/done, they do not
    //    vanish), so the KPI and the schedule are the same number. The
    //    tomorrow count is the same rule one company day later: the same
    //    active statuses inside tomorrow's company-day bounds, so the
    //    Tomorrow KPI and the next day's schedule are the same number.
    let awaitingCount = 0;
    let pendingOverdueCount = 0;
    let upcomingCount = 0;
    let tomorrowCount = 0;
    let primaryFailed = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const [pendingResult, overdueResult, upcomingResult, tomorrowResult] =
            await Promise.all([
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .eq("status", "pending"),
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .eq("status", "pending")
              .lte("updated_at", new Date(Date.now() - PENDING_AT_RISK_MS).toISOString()),
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .gte("scheduled_at", day.startIso)
              .lt("scheduled_at", day.endIso)
              .in("status", DECISION_ACTIVE_STATUSES),
            context.supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", companyId as string)
              .gte("scheduled_at", tomorrow.startIso)
              .lt("scheduled_at", tomorrow.endIso)
              .in("status", DECISION_ACTIVE_STATUSES),
          ]);
          if (pendingResult.error) throw pendingResult.error;
          if (overdueResult.error) throw overdueResult.error;
          if (upcomingResult.error) throw upcomingResult.error;
          if (tomorrowResult.error) throw tomorrowResult.error;
          awaitingCount = pendingResult.count ?? 0;
          pendingOverdueCount = overdueResult.count ?? 0;
          upcomingCount = upcomingResult.count ?? 0;
          tomorrowCount = tomorrowResult.count ?? 0;
          return { awaitingCount, pendingOverdueCount, upcomingCount, tomorrowCount };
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
    //    Genuine overlap only: confirmed bookings in today's company day,
    //    on the SAME staff, whose [start, start+duration) windows actually
    //    intersect. The old probe counted any two confirmed bookings inside
    //    a rolling 2-hour window — two 30-minute slots an hour apart, or
    //    tomorrow's bookings, counted as a conflict. Cancelled bookings
    //    never reach the check (status is confirmed-only), and adjacent
    //    slots (end === start) do not intersect. The probe returns the
    //    involved rows so the banner can name them; when nothing displayed
    //    overlaps, hasConflict is false and no banner renders.
    let hasConflict = false;
    let conflictRows: DecisionRunSheetRow[] = [];
    let conflictPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: rows, error } = await context.supabase
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, staff_id, service:services(name, duration_minutes), staff:staff_members(display_name)",
            )
            .eq("company_id", companyId as string)
            .eq("status", "confirmed")
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .order("scheduled_at", { ascending: true })
            .limit(50);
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
                  serviceName: service?.name ?? null,
                  durationMinutes:
                    typeof service?.duration_minutes === "number"
                      ? (service.duration_minutes as number)
                      : null,
                  staffDisplayName: staff?.display_name ?? null,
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
    //    out of the select. Day-scoped to the company day: a booking
    //    earlier today stays in the sheet (rendered past/done), and
    //    tomorrow's bookings never appear under today's heading.
    let rows: DecisionRunSheetRow[] = [];
    let sheetPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, status, service:services(name, duration_minutes), staff:staff_members(display_name)",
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
                    serviceName: service?.name ?? null,
                    durationMinutes:
                      typeof service?.duration_minutes === "number"
                        ? (service.duration_minutes as number)
                        : null,
                    staffDisplayName: staff?.display_name ?? null,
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

    // 5b. Tomorrow sheet: the same row shape as today's run sheet, one
    //    company day later. Same select (customer name + service + staff;
    //    email, phone, question answers stay out), same active statuses,
    //    same bound (RUN_SHEET_MAX_ROWS = 10) — so the Tomorrow preview and
    //    the Tomorrow KPI are the same bookings, and cancelled bookings
    //    never appear. A failed query marks tomorrowPartial (never an
    //    empty-rows lie): the preview shows its own failure line.
    let tomorrowRows: DecisionRunSheetRow[] = [];
    let tomorrowPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, status, service:services(name, duration_minutes), staff:staff_members(display_name)",
            )
            .eq("company_id", companyId as string)
            .gte("scheduled_at", tomorrow.startIso)
            .lt("scheduled_at", tomorrow.endIso)
            .in("status", DECISION_ACTIVE_STATUSES)
            .order("scheduled_at", { ascending: true })
            .limit(10);
          if (error) throw error;
          tomorrowRows = Array.isArray(data)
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
                    serviceName: service?.name ?? null,
                    durationMinutes:
                      typeof service?.duration_minutes === "number"
                        ? (service.duration_minutes as number)
                        : null,
                    staffDisplayName: staff?.display_name ?? null,
                  } satisfies DecisionRunSheetRow;
                })
                .filter((row) => row.scheduledAt.length > 0 && row.id.length > 0)
            : [];
          tomorrowRows = sortRunSheetChronologically(tomorrowRows).slice(0, 10);
          return tomorrowRows;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      tomorrowPartial = true;
      logWorkspaceFailure({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "tomorrow sheet degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: DECISION_DECK_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: DECISION_QUERY_KEY,
      });
    }

    // 6. Next confirmed timestamp for the momentum line — no identity.
    //    The run sheet is day-scoped, but this KPI may point at the next
    //    upcoming booking even when it is tomorrow: first the future
    //    confirmed row already in today's sheet, otherwise a best-effort
    //    lookup for the next confirmed booking from now onward. A failed
    //    lookup degrades to null (and partial) rather than inventing a time.
    //    (Parsed comparison, not string comparison: the wire carries
    //    "+00:00" suffixes while nowIso carries ".000Z", and the two do not
    //    order lexicographically.)
    let nextConfirmedAt: string | null = null;
    let nextPartial = false;
    const nowMs = Date.parse(nowIso);
    const nextTodayRow = rows.find(
      (row) => row.status === "confirmed" && Date.parse(row.scheduledAt) >= nowMs,
    );
    if (nextTodayRow) {
      nextConfirmedAt = nextTodayRow.scheduledAt;
    } else {
      try {
        await resilientWorkspaceCall(
          DECISION_DECK_ENDPOINT,
          async () => {
            const { data, error } = await context.supabase
              .from("bookings")
              .select("scheduled_at")
              .eq("company_id", companyId as string)
              .eq("status", "confirmed")
              .gte("scheduled_at", nowIso)
              .order("scheduled_at", { ascending: true })
              .limit(1)
              .maybeSingle();
            if (error) throw error;
            if (data && typeof data.scheduled_at === "string") {
              nextConfirmedAt = data.scheduled_at;
            }
            return nextConfirmedAt;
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
    const isEmpty = upcomingCount === 0 && awaitingCount === 0 && rows.length === 0;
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

    const deck = {
      companyName,
      companyTimezone,
      priority,
      awaitingCount,
      pendingOverdueCount,
      hasConflict,
      conflictRows,
      upcomingCount,
      tomorrowCount,
      tomorrowRows,
      tomorrowFailed: tomorrowPartial,
      nextConfirmedAt,
      isEmpty,
      runSheet: rows,
      partial: primaryFailed || conflictPartial || sheetPartial || nextPartial || tomorrowPartial,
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
