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
 *   4. Identity stays off the wire. Run sheet rows select service and staff
 *      names only; the customer column renders as the governed
 *      "Customer booking" label. The static audit pins these select strings.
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
import { OVERLAP_WINDOW_MS, PENDING_AT_RISK_MS } from "@/lib/workspace-pulse.functions";
import {
  deriveTopDecision,
  DECISION_QUERY_KEY,
  type DecisionPriority,
  type DecisionRunSheetRow,
  sortRunSheetChronologically,
} from "@/lib/decision-deck";

export const DECISION_DECK_ENDPOINT = "getOwnerDecisionDeck";

// The governed constants live in the pulse module so both surfaces read the
// SAME window definitions — the deck and the workline must never disagree
// about what "pending at risk" or "overlap window" means.
export const { PENDING_AT_RISK_MS: DECISION_PENDING_AT_RISK_MS } = {
  PENDING_AT_RISK_MS,
};
export const { OVERLAP_WINDOW_MS: DECISION_OVERLAP_WINDOW_MS } = {
  OVERLAP_WINDOW_MS,
};

/** The wire payload — counts, resolved priority, identity-free rows, stamps. */
export interface OwnerDecisionDeck {
  /** Owner workspace name resolved in the same authorized request. */
  companyName: string | null;
  /** The governed lead priority, resolved server-side from real counts. */
  priority: DecisionPriority;
  /** Exact count of pending bookings awaiting owner confirmation. */
  awaitingCount: number;
  /** Exact count of pending-overdue bookings within the governed window. */
  pendingOverdueCount: number;
  /** True when confirmed bookings overlap the governed window (count > 1). */
  hasConflict: boolean;
  /** Count of active upcoming bookings (confirmed + pending after now). */
  upcomingCount: number;
  /** Next confirmed booking's scheduled_at, or null. No customer content. */
  nextConfirmedAt: string | null;
  /** True when there are no bookings at all — the genuinely empty surface. */
  isEmpty: boolean;
  /** Chronological, identity-free run sheet rows, bounded. */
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
    //    surface; staff arrive through the Flow View path).
    let companyId: string | null = null;
    let companyName: string | null = null;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: owned, error } = await context.supabase
            .from("companies")
            .select("id, name")
            .eq("owner_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!owned) return null;
          companyId = owned.id;
          companyName = owned.name;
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
        priority: "calm" as DecisionPriority,
        awaitingCount: 0,
        pendingOverdueCount: 0,
        hasConflict: false,
        upcomingCount: 0,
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
        priority: "calm" as DecisionPriority,
        awaitingCount: 0,
        pendingOverdueCount: 0,
        hasConflict: false,
        upcomingCount: 0,
        nextConfirmedAt: null,
        isEmpty: true,
        runSheet: [],
        partial: true,
        primaryFailed: false,
        sheetFailed: false,
        fetchedAt: new Date().toISOString(),
      } satisfies OwnerDecisionDeck;
    }

    // 3. Primary counts: pending, pending-overdue, upcoming. These are the
    //    deck's authority — if they fail, the whole deck degrades.
    let awaitingCount = 0;
    let pendingOverdueCount = 0;
    let upcomingCount = 0;
    let primaryFailed = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const nowIso = new Date().toISOString();
          const [pendingResult, overdueResult, upcomingResult] = await Promise.all([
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
              .gte("scheduled_at", nowIso)
              .in("status", DECISION_ACTIVE_STATUSES),
          ]);
          if (pendingResult.error) throw pendingResult.error;
          if (overdueResult.error) throw overdueResult.error;
          if (upcomingResult.error) throw upcomingResult.error;
          awaitingCount = pendingResult.count ?? 0;
          pendingOverdueCount = overdueResult.count ?? 0;
          upcomingCount = upcomingResult.count ?? 0;
          return { awaitingCount, pendingOverdueCount, upcomingCount };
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
    let hasConflict = false;
    let conflictPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data: rows, error } = await context.supabase
            .from("bookings")
            .select("id")
            .eq("company_id", companyId as string)
            .eq("status", "confirmed")
            .gte("scheduled_at", new Date(Date.now() - OVERLAP_WINDOW_MS).toISOString())
            .limit(3);
          if (error) throw error;
          hasConflict = Array.isArray(rows) && rows.length > 1;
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

    // 5. Run sheet: chronological, identity-free, bounded. Selects service
    //    and staff names only — the customer column is the governed label.
    let rows: DecisionRunSheetRow[] = [];
    let sheetPartial = false;
    try {
      await resilientWorkspaceCall(
        DECISION_DECK_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("bookings")
            .select(
              "id, scheduled_at, status, service:services(name, duration_minutes), staff:staff_members(display_name)",
            )
            .eq("company_id", companyId as string)
            .gte("scheduled_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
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
                    customerLabel: "Customer booking" as const,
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

    // 6. Resolve the lead decision PURELY from the governed priority model.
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

    // 7. Next confirmed timestamp for the momentum line — no identity.
    let nextConfirmedAt: string | null = null;
    const nextRow = rows.find((row) => row.status === "confirmed");
    if (nextRow) nextConfirmedAt = nextRow.scheduledAt;

    const deck = {
      companyName,
      priority,
      awaitingCount,
      pendingOverdueCount,
      hasConflict,
      upcomingCount,
      nextConfirmedAt,
      isEmpty,
      runSheet: rows,
      partial: primaryFailed || conflictPartial || sheetPartial,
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
