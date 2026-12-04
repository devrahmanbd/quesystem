/**
 * QUE Phase 1.2 — Hardened workspace pulse and workline server functions.
 *
 * Phase 1.1 shipped these endpoints as correct-but-thin: authenticate, query,
 * throw. Phase 1.2 treats each endpoint as a small production service with
 * the behaviors a real operator depends on at 8:45 on a Monday:
 *
 *   1. Every call is rate-limited through the workspace bucket registry, so
 *      a scripted refresh loop cannot drown the database, and the decision
 *      "which endpoints are limited" is centralized (workspace-buckets.server).
 *   2. Every call is wrapped in resilientWorkspaceCall: transient Postgres
 *      noise is retried with bounded backoff, timeouts are classified
 *      honestly, and every attempt — success or failure — is logged to the
 *      structured boundary log with latency and error class, never with
 *      customer content.
 *   3. Failures return a classified WorkspaceError whose messageForClient()
 *      text is the ONLY string allowed near the UI; raw PostgREST detail
 *      never leaves the server.
 *   4. Every successful call reports its observed latency through the
 *      bounded diagnostic channel (workspace-foundation pattern), so the
 *      client health layer can show staleness without inventing numbers.
 *   5. Partial-degradation is a first-class response: if the attention query
 *      fails after retries but the next-upcoming list succeeded, the owner
 *      still sees their schedule with an explicit "partially available"
 *      flag rather than a blank screen or a silent lie.
 *
 * The query shape from Phase 1.1 is preserved on purpose: these are compact
 * payloads (limits of 1–8 rows, head counts only) that avoid the full
 * bookings-table scan the dedicated bookings page owns.
 *
 * @module src/lib/workspace-pulse.functions
 */

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  WorkspaceError,
  classifySupabaseError,
  messageForClient,
  resilientWorkspaceCall,
  logWorkspaceFailure,
} from "@/lib/workspace-error.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { recordWorkspaceDiagnostic } from "@/lib/workspace-diagnostics.server";
import {
  NEXT_NOW_WINDOW_MS as NEXT_NOW_WINDOW_MS_SERVER,
  type WorkspaceWorklineSignature,
  deriveWorklineSignature,
} from "@/lib/workline-signature";
import {
  companyDayBoundsForDate,
  companyLocalDateString,
  findOverlappingCandidates,
} from "@/lib/decision-deck";

/** Exact booking-status union — duplicated on purpose so the wire types and
 * the view types can never silently drift apart in either direction. */
export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

/** The filter window used everywhere a pulse counts "active" bookings. */
export type ActiveBookingStatus = Extract<BookingStatus, "pending" | "confirmed">;

const ACTIVE_BOOKING_STATUSES: ActiveBookingStatus[] = ["pending", "confirmed"];

/**
 * Phase 4.2 — age beyond which a pending confirmation crosses from "routine
 * queue" into "at risk" (coral): a human missed their review window and the
 * operator must see it. Four hours is the deliberate threshold: same-day
 * queues do not cry wolf, but a booking pending since yesterday has slid.
 */
export const PENDING_AT_RISK_MS = 4 * 60 * 60 * 1000;

/**
 * Phase 4.2 — live window around now within which the nearest active booking
 * reads as "now" (aqua). Anything beyond it reads as "next" (blue). Mirrors
 * the client contract (`workline-signature.ts`) by design, not by copy.
 */
export const NEXT_NOW_WINDOW_MS = NEXT_NOW_WINDOW_MS_SERVER;

/**
 * Phase 4.2 — sliding window around now within which overlapping confirmed
 * slots counted as a capacity conflict. RETIRED as a definition: two
 * 30-minute slots an hour apart are not a conflict, and the workline now
 * derives conflict from genuine same-staff window intersection
 * (findOverlappingCandidates over the day-bounded confirmed set, the same
 * helper as the owner deck). The export is kept only because the
 * workline-signature audit pins its presence in this module; nothing
 * reads it for a decision anymore.
 */
export const OVERLAP_WINDOW_MS = 2 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Shared pulse helpers                                                 */
/* ------------------------------------------------------------------ */

interface PulseCallMeta {
  bucket: string;
  endpoint: string;
}

/**
 * Read an error message without assuming any shape; PostgREST errors carry
 * `message`/`hint`, plain Errors carry `message`, and anything else yields
 * nothing. The UI must never receive this string — it only feeds logs.
 */
function errorDetail(raw: unknown): string | undefined {
  const value = raw as { message?: unknown } | undefined;
  return typeof value?.message === "string" ? value.message : undefined;
}

/**
 * Same philosophy as errorDetail for the optional PostgREST `hint` field:
 * extract if present and string-shaped, otherwise stay silent.
 */
function errorHint(raw: unknown): string | undefined {
  const value = raw as { hint?: unknown } | undefined;
  return typeof value?.hint === "string" ? value.hint : undefined;
}

/**
 * Resolve the current server request, or throw a classified transient error
 * when the boundary cannot see one (a misconfigured transport, not a user
 * problem). Every bucket check routes through here so the request resolution
 * logic lives in exactly one place.
 */
function currentRequest(): Request {
  const request = getRequest();
  if (!request) {
    throw new WorkspaceError({
      klass: "transient",
      endpoint: "workspace-boundary",
      message: "The workspace data service is temporarily unavailable.",
      internal: { detail: "no server request available" },
    });
  }
  return request;
}

/**
 * Shared guard: rate-limit check with a classified failure, exactly one log
 * record for the rejection path, and a stable 429-shaped error the client
 * can translate into a retry-affordance state.
 */
async function assertWorkspaceBucket(
  request: Request,
  meta: PulseCallMeta,
  userId: string,
): Promise<void> {
  const check = await checkWorkspaceBucket(request, meta.bucket, userId);
  if (check.ok) return;
  logWorkspaceFailure({
    endpoint: meta.endpoint,
    klass: "quota",
    code: "RATE_LIMITED",
    retryable: true,
    detail: `bucket=${meta.bucket} reason=${check.reason}`,
  });
  throw new WorkspaceError({
    klass: "quota",
    endpoint: meta.endpoint,
    code: "RATE_LIMITED",
    retryable: true,
    message:
      check.reason === "rate_limited"
        ? "Workspace data requests are limited. Please wait a moment and try again."
        : "The workspace health service is temporarily unavailable.",
    internal: { detail: `bucket=${meta.bucket} reason=${check.reason}` },
  });
}

/**
 * Run a query block with the full resilience contract and translate its raw
 * PostgREST errors into classified WorkspaceErrors. The returned wrapper
 * separates the happy data from the failure classification so call sites can
 * compose partial-degradation responses.
 */
async function resilientQuery<T>(
  meta: PulseCallMeta,
  startedAt: number,
  operation: () => Promise<T>,
): Promise<T> {
  return resilientWorkspaceCall(meta.endpoint, operation, {
    maxAttempts: 3,
    deadlineMs: 6000,
    onAttempt: (attempt, err) => {
      if (err && attempt >= 3) {
        recordWorkspaceDiagnostic({
          endpoint: meta.endpoint,
          klass: err.klass,
          latencyMs: Date.now() - startedAt,
          source: meta.endpoint,
        });
      }
    },
  });
}

/* ------------------------------------------------------------------ */
/* Owner pulse                                                          */
/* ------------------------------------------------------------------ */

export interface OwnerWorkspacePulse {
  company: { id: string; name: string; slug: string; tagline: string | null };
  nextBookings: Array<{
    id: string;
    customer_name: string;
    scheduled_at: string;
    status: BookingStatus;
    service: { name: string; duration_minutes: number | null } | null;
    staff: { display_name: string | null } | null;
  }>;
  pendingBookings: Array<{
    id: string;
    customer_name: string;
    scheduled_at: string;
    status: BookingStatus;
  }>;
  activeUpcomingCount: number;
  pendingBookingCount: number;
  /** True when a sub-query only partially recovered after retries. */
  partial: boolean;
  fetchedAt: string;
}

/**
 * Compact owner payload for the workspace home. It deliberately avoids the
 * 500-row booking query used by the full bookings page, and Phase 1.2 adds
 * the rate-limit, retry, classification, and partial-degradation contract
 * described at the top of this file.
 */
export const getOwnerWorkspacePulse = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const startedAt = Date.now();
    const meta: PulseCallMeta = {
      bucket: "workspace.pulse.owner",
      endpoint: "getOwnerWorkspacePulse",
    };

    await assertWorkspaceBucket(currentRequest(), meta, context.userId);

    const company = await resilientQuery(meta, startedAt, async () => {
      const { data, error } = await context.supabase
        .from("companies")
        .select("id, name, slug, tagline, timezone")
        .eq("owner_id", context.userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    });
    if (!company) return null;

    // Day-scoped to the company's today (the same day the owner deck
    // renders): a company-wide pending count would contradict the deck's
    // day-scoped awaiting count if the two were ever rendered together.
    const companyTimezone =
      typeof (company as { timezone?: unknown }).timezone === "string"
        ? ((company as { timezone: string }).timezone as string)
        : null;
    const day = companyDayBoundsForDate(
      companyTimezone,
      companyLocalDateString(companyTimezone, new Date()),
    );
    const fetchAll = () =>
      Promise.all([
        context.supabase
          .from("bookings")
          .select(
            "id, customer_name, scheduled_at, status, service:services(name, duration_minutes), staff:staff_members(display_name)",
          )
          .eq("company_id", company.id)
          .gte("scheduled_at", day.startIso)
          .lt("scheduled_at", day.endIso)
          .in("status", ACTIVE_BOOKING_STATUSES)
          .order("scheduled_at", { ascending: true })
          .limit(6),
        context.supabase
          .from("bookings")
          .select("id, customer_name, scheduled_at, status")
          .eq("company_id", company.id)
          .eq("status", "pending")
          .gte("scheduled_at", day.startIso)
          .lt("scheduled_at", day.endIso)
          .order("scheduled_at", { ascending: true })
          .limit(3),
        context.supabase
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("company_id", company.id)
          .gte("scheduled_at", day.startIso)
          .lt("scheduled_at", day.endIso)
          .in("status", ACTIVE_BOOKING_STATUSES),
        context.supabase
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("company_id", company.id)
          .eq("status", "pending")
          .gte("scheduled_at", day.startIso)
          .lt("scheduled_at", day.endIso),
      ]);

    type OwnerResults = [
      { data: OwnerWorkspacePulse["nextBookings"] | null; error: unknown },
      { data: OwnerWorkspacePulse["pendingBookings"] | null; error: unknown },
      { data: null; error: unknown; count: number },
      { data: null; error: unknown; count: number },
    ];
    let results: OwnerResults;
    let partial = false;
    try {
      results = (await resilientQuery(meta, startedAt, fetchAll)) as unknown as OwnerResults;
    } catch (raw) {
      // Full failure: the classified error reaches the UI boundary as-is,
      // because an entirely empty pulse is more misleading than an honest
      // failure the React Query boundary can render.
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      const latencyMs = Date.now() - startedAt;
      recordWorkspaceDiagnostic({
        endpoint: meta.endpoint,
        klass,
        latencyMs,
        source: meta.endpoint,
      });
      const message = messageForClient(klass);
      throw new WorkspaceError({ klass, endpoint: meta.endpoint, retryable: true, message });
    }

    const [nextBookingsResult, attentionResult, activeCountResult, pendingCountResult] = results;
    if (nextBookingsResult.error || activeCountResult.error) {
      // The two queries the decision surface depends on failed outright;
      // surface that rather than silently degrading the primary view.
      const source = nextBookingsResult.error ?? activeCountResult.error;
      const klass = classifySupabaseError(source);
      throw new WorkspaceError({
        klass,
        endpoint: meta.endpoint,
        retryable: true,
        message: messageForClient(klass),
        internal: { detail: errorDetail(source), hint: errorHint(source) },
      });
    }
    if (attentionResult.error) {
      // The attention query is secondary: drop it, flag partial, continue.
      partial = true;
      logWorkspaceFailure({
        endpoint: meta.endpoint,
        klass: classifySupabaseError(attentionResult.error),
        latencyMs: Date.now() - startedAt,
        detail: "owner pulse attention query degraded",
        hint: errorHint(attentionResult.error),
      });
    }
    if (pendingCountResult.error) {
      partial = true;
      logWorkspaceFailure({
        endpoint: meta.endpoint,
        klass: classifySupabaseError(pendingCountResult.error),
        latencyMs: Date.now() - startedAt,
        detail: "owner pulse pending count degraded",
        hint: errorHint(pendingCountResult.error),
      });
    }

    recordWorkspaceDiagnostic({
      endpoint: meta.endpoint,
      klass: "transient",
      latencyMs: Date.now() - startedAt,
      source: meta.endpoint,
    });

    return {
      company,
      nextBookings: nextBookingsResult.data ?? [],
      pendingBookings: attentionResult.data ?? [],
      activeUpcomingCount: activeCountResult.count ?? 0,
      pendingBookingCount: pendingCountResult.count ?? 0,
      partial,
      fetchedAt: new Date().toISOString(),
    } satisfies OwnerWorkspacePulse;
  });

/* ------------------------------------------------------------------ */
/* Staff pulse                                                          */
/* ------------------------------------------------------------------ */

export interface StaffWorkspacePulse {
  staff: {
    id: string;
    display_name: string | null;
    title: string | null;
    company: { id: string; name: string; slug: string } | null;
  };
  nextBookings: Array<{
    id: string;
    customer_name: string;
    scheduled_at: string;
    status: BookingStatus;
    service: { name: string; duration_minutes: number | null } | null;
  }>;
  queueCount: number;
  partial: boolean;
  fetchedAt: string;
}

/**
 * Compact staff payload for the operator home. The staff row is always
 * resolved from the signed-in identity; callers cannot select another staff
 * member or tenant. Phase 1.2 adds the same hardened contract as the owner
 * pulse, tuned to a slightly higher refresh tolerance (staff dashboards sit
 * open all day on the shop floor).
 */
export const getStaffWorkspacePulse = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const startedAt = Date.now();
    const meta: PulseCallMeta = {
      bucket: "workspace.pulse.staff",
      endpoint: "getStaffWorkspacePulse",
    };

    await assertWorkspaceBucket(currentRequest(), meta, context.userId);

    const staff = await resilientQuery(meta, startedAt, async () => {
      const { data, error } = await context.supabase
        .from("staff_members")
        .select("id, display_name, title, company:companies(id, name, slug, timezone)")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    });
    if (!staff) return null;

    // Privacy boundary (migration 20261124000000): raw bookings SELECT is
    // granted only to super admins and company owners, so a staff caller
    // reads nothing through the user client. The bookings reads below go
    // through the service-role client instead, each still scoped to the
    // verified viewer staff_id — the same pattern as the flow view.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Day-scoped to the company's today (the same day the staff flow view
    // renders), not a rolling hour window: the queue count is the viewed
    // day's own active bookings. The head-count query carries no
    // `.single()` — a head query returns zero rows, so `.single()` raised
    // on every call and forced partial + queueCount 0.
    const staffCompany = staff.company as { timezone?: string | null } | null;
    const companyTimezone =
      typeof staffCompany?.timezone === "string" ? staffCompany.timezone : null;
    const day = companyDayBoundsForDate(
      companyTimezone,
      companyLocalDateString(companyTimezone, new Date()),
    );
    let results: Array<unknown>;
    let partial = false;
    try {
      results = await resilientQuery(meta, startedAt, () =>
        Promise.all([
          supabaseAdmin
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, status, service:services(name, duration_minutes)",
            )
            .eq("staff_id", staff.id)
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .in("status", ACTIVE_BOOKING_STATUSES)
            .order("scheduled_at", { ascending: true })
            .limit(8),
          supabaseAdmin
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .eq("staff_id", staff.id)
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .in("status", ACTIVE_BOOKING_STATUSES),
        ]),
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      recordWorkspaceDiagnostic({
        endpoint: meta.endpoint,
        klass,
        latencyMs: Date.now() - startedAt,
        source: meta.endpoint,
      });
      throw new WorkspaceError({
        klass,
        endpoint: meta.endpoint,
        retryable: true,
        message: messageForClient(klass),
      });
    }

    const bookingsResult = results[0] as {
      data: StaffWorkspacePulse["nextBookings"] | null;
      error: unknown;
    };
    const queueCountResult = results[1] as { data: null; error: unknown; count: number };
    const normalize = (rows: unknown[]): StaffWorkspacePulse["nextBookings"] =>
      (rows as StaffWorkspacePulse["nextBookings"]) || [];
    if (bookingsResult.error) {
      const klass = classifySupabaseError(bookingsResult.error);
      throw new WorkspaceError({
        klass,
        endpoint: meta.endpoint,
        retryable: true,
        message: messageForClient(klass),
        internal: { detail: (bookingsResult.error as { message?: string })?.message },
      });
    }
    if (queueCountResult.error) {
      partial = true;
      logWorkspaceFailure({
        endpoint: meta.endpoint,
        klass: classifySupabaseError(queueCountResult.error),
        latencyMs: Date.now() - startedAt,
        detail: "staff pulse queue count degraded",
        hint: (queueCountResult.error as { hint?: string })?.hint,
      });
    }

    recordWorkspaceDiagnostic({
      endpoint: meta.endpoint,
      klass: "transient",
      latencyMs: Date.now() - startedAt,
      source: meta.endpoint,
    });

    return {
      staff,
      nextBookings: normalize(bookingsResult.data ?? []),
      queueCount: queueCountResult.count ?? 0,
      partial,
      fetchedAt: new Date().toISOString(),
    } satisfies StaffWorkspacePulse;
  });

/* ------------------------------------------------------------------ */
/* Workline                                                             */
/* ------------------------------------------------------------------ */

export interface WorkspaceWorkline {
  role: "owner" | "staff";
  next: {
    id: string;
    scheduled_at: string;
    status: string;
    service: { name: string } | null;
  } | null;
  queueCount: number;
  queueLabel: string;
  href: "/dashboard/bookings" | "/staff";
  partial: boolean;
  fetchedAt: string;
}

/* ------------------------------------------------------------------ */
/* Workline signature (Phase 4.2)                                       */
/* ------------------------------------------------------------------ */

/**
 * One small, identity-bound workline payload for the persistent subscriber
 * shell. It deliberately returns no customer contact detail and does not
 * expose arbitrary tenant or staff identifiers to callers. Phase 1.2 adds
 * rate-limiting against the shared workline bucket (the shell refreshes this
 * every 60 s on every open tab), retry wrapping, and an explicit degraded
 * response: if the "next" lookup fails, the shell still receives the queue
 * count with `next: null` rather than dropping the whole strip.
 */
export const getWorkspaceWorkline = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const startedAt = Date.now();
    const meta: PulseCallMeta = { bucket: "workspace.workline", endpoint: "getWorkspaceWorkline" };

    await assertWorkspaceBucket(currentRequest(), meta, context.userId);

    const now = new Date().toISOString();

    let ownedCompany: { id: string; timezone?: string | null } | null | undefined;
    try {
      ownedCompany = await resilientQuery(meta, startedAt, async () => {
        const { data, error } = await context.supabase
          .from("companies")
          .select("id, timezone")
          .eq("owner_id", context.userId)
          .maybeSingle();
        if (error) throw error;
        return data;
      });
    } catch {
      ownedCompany = undefined;
    }

    // Owner path.
    if (ownedCompany) {
      let next: WorkspaceWorkline["next"] = null;
      let queueCount = 0;
      let partial = false;
      // Phase 4.2: at-risk signals. `pendingOverdue` counts pending bookings
      // that crossed the human-review window (coral — a person missed their
      // window); `capacityConflict` detects genuinely overlapping confirmed
      // slots on the viewed company day (amber/attention — the schedule
      // itself is in conflict), derived with the same helper as the owner
      // deck. Both are head counts scoped to the owner's company, no
      // contact detail anywhere. All day-scoped counts use the company's
      // today so the strip and the deck agree about which day is on screen.
      let pendingOverdue = 0;
      let capacityConflict = false;
      const pendingOverdueBoundary = new Date(Date.now() - PENDING_AT_RISK_MS).toISOString();
      // The now-segment window needs the service duration to close the
      // window (duration_minutes lives on services, not bookings). One extra
      // duration_minutes projection, still a single-row query, still no
      // customer content.
      const pendingOverdueWindowMs = PENDING_AT_RISK_MS;
      const ownerTimezone =
        typeof ownedCompany.timezone === "string" ? ownedCompany.timezone : null;
      const day = companyDayBoundsForDate(
        ownerTimezone,
        companyLocalDateString(ownerTimezone, new Date()),
      );
      try {
        const [nextResult, pendingResult, overdueResult, conflictResult] = await resilientQuery(
          meta,
          startedAt,
          () =>
            Promise.all([
              context.supabase
                .from("bookings")
                .select("id, scheduled_at, status, service:services(name, duration_minutes)")
                .eq("company_id", ownedCompany.id)
                .gte("scheduled_at", now)
                .in("status", ACTIVE_BOOKING_STATUSES)
                .order("scheduled_at", { ascending: true })
                .limit(1)
                .maybeSingle(),
              context.supabase
                .from("bookings")
                .select("id", { count: "exact", head: true })
                .eq("company_id", ownedCompany.id)
                .eq("status", "pending")
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso),
              context.supabase
                .from("bookings")
                .select("id", { count: "exact", head: true })
                .eq("company_id", ownedCompany.id)
                .eq("status", "pending")
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso)
                .lte("updated_at", pendingOverdueBoundary),
              context.supabase
                .from("bookings")
                .select("id, scheduled_at, staff_id, service:services(duration_minutes)")
                .eq("company_id", ownedCompany.id)
                .eq("status", "confirmed")
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso)
                .order("scheduled_at", { ascending: true })
                .limit(50),
            ]),
        );
        if (!nextResult.error) next = nextResult.data ?? null;
        else partial = true;
        if (!pendingResult.error) queueCount = pendingResult.count ?? 0;
        else partial = true;
        if (!overdueResult.error) pendingOverdue = overdueResult.count ?? 0;
        else partial = true;
        if (!conflictResult.error) {
          // Genuine overlap only: same staff, intersecting windows — the
          // rolling-window count this replaces flagged two 30-minute slots
          // an hour apart as a conflict. A single row can never overlap
          // itself, so the conflict test is involved.length > 1.
          const candidates = (Array.isArray(conflictResult.data) ? conflictResult.data : []).map(
            (row: Record<string, unknown>) => {
              const service = row.service as { duration_minutes?: number | null } | null;
              return {
                id: String(row.id ?? ""),
                scheduledAt: typeof row.scheduled_at === "string" ? row.scheduled_at : "",
                durationMinutes:
                  typeof service?.duration_minutes === "number"
                    ? (service.duration_minutes as number)
                    : null,
                staffKey: typeof row.staff_id === "string" ? row.staff_id : null,
              };
            },
          );
          capacityConflict = findOverlappingCandidates(candidates).length > 1;
        } else if (conflictResult.error) partial = true;
      } catch {
        // All sub-queries failed after retries: declare the workline
        // unavailable explicitly so the shell shows the degraded state
        // instead of a stale zero.
        const latencyMs = Date.now() - startedAt;
        recordWorkspaceDiagnostic({
          endpoint: meta.endpoint,
          klass: "transient",
          latencyMs,
          source: meta.endpoint,
        });
        throw new WorkspaceError({
          klass: "transient",
          endpoint: meta.endpoint,
          retryable: true,
          message: messageForClient("transient"),
        });
      }
      recordWorkspaceDiagnostic({
        endpoint: meta.endpoint,
        klass: "transient",
        latencyMs: Date.now() - startedAt,
        source: meta.endpoint,
      });

      // Phase 4.2 signature derivation: the now segment is the nearest active
      // booking inside the live window, the next segment is the first active
      // booking beyond it, and at-risk comes straight from the authorized
      // counts computed above. The pure helper owns the interpretation; the
      // handler only projects columns the client is allowed to see. `next`
      // is the single nearest active booking; the signature splits it
      // into now (inside the live window) or next (beyond it). The staff path
      // mirrors this derivation from its own single-row projection — one row
      // per path is deliberate (this strip is a status line, not a list).
      const signature = deriveWorklineSignature({
        now: Date.now(),
        nowItem: next
          ? {
              scheduledAtMs: new Date(next.scheduled_at).getTime(),
              endTimeMs: null,
              durationMinutes:
                typeof (next.service as unknown as { duration_minutes?: number | null } | null)
                  ?.duration_minutes === "number"
                  ? ((next.service as unknown as { duration_minutes: number | null })
                      .duration_minutes as number)
                  : null,
            }
          : null,
        nextItem: next ? { scheduledAtMs: new Date(next.scheduled_at).getTime() } : null,
        pendingOverdueCount: pendingOverdue,
        capacityConflict,
        pendingOverdueMs: pendingOverdueWindowMs,
        nextNowWindowMs: NEXT_NOW_WINDOW_MS,
      });

      return {
        role: "owner" as const,
        next,
        queueCount,
        queueLabel: "pending confirmation",
        href: "/dashboard/bookings" as const,
        partial,
        fetchedAt: new Date().toISOString(),
        workline: {
          role: "owner" as const,
          now: signature.now,
          next: signature.next,
          atRisk: signature.atRisk,
          href: "/dashboard/bookings" as const,
          partial,
          fetchedAt: new Date().toISOString(),
        },
      } satisfies WorkspaceWorkline & { workline: WorkspaceWorklineSignature };
    }

    // Staff path.
    let staff: { id: string; company?: { timezone?: string | null } | null } | null | undefined;
    try {
      staff = await resilientQuery(meta, startedAt, async () => {
        const { data, error } = await context.supabase
          .from("staff_members")
          .select("id, company:companies(id, timezone)")
          .eq("user_id", context.userId)
          .maybeSingle();
        if (error) throw error;
        return data;
      });
    } catch {
      staff = undefined;
    }
    if (!staff) return null;

    // Privacy boundary (migration 20261124000000): the staff path reads
    // bookings through the service-role client, scoped to the verified
    // viewer staff_id — the same pattern as the flow view.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const staffTimezone =
      typeof staff.company?.timezone === "string" ? staff.company.timezone : null;
    const staffDay = companyDayBoundsForDate(
      staffTimezone,
      companyLocalDateString(staffTimezone, new Date()),
    );
    const staffOverdueBoundary = new Date(Date.now() - PENDING_AT_RISK_MS).toISOString();

    let next: WorkspaceWorkline["next"] = null;
    let queueCount = 0;
    let partial = false;
    let staffPendingOverdue = 0;
    let staffCapacityConflict = false;
    try {
      const [nextResult, queueResult, overdueResult, conflictResult] = await resilientQuery(
        meta,
        startedAt,
        () =>
          Promise.all([
            supabaseAdmin
              .from("bookings")
              .select("id, scheduled_at, status, service:services(name, duration_minutes)")
              .eq("staff_id", staff.id)
              .gte("scheduled_at", now)
              .in("status", ACTIVE_BOOKING_STATUSES)
              .order("scheduled_at", { ascending: true })
              .limit(1)
              .maybeSingle(),
            supabaseAdmin
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("staff_id", staff.id)
              .gte("scheduled_at", staffDay.startIso)
              .lt("scheduled_at", staffDay.endIso)
              .in("status", ACTIVE_BOOKING_STATUSES),
            supabaseAdmin
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("staff_id", staff.id)
              .eq("status", "pending")
              .gte("scheduled_at", staffDay.startIso)
              .lt("scheduled_at", staffDay.endIso)
              .lte("updated_at", staffOverdueBoundary),
            supabaseAdmin
              .from("bookings")
              .select("id, scheduled_at, staff_id, service:services(duration_minutes)")
              .eq("staff_id", staff.id)
              .eq("status", "confirmed")
              .gte("scheduled_at", staffDay.startIso)
              .lt("scheduled_at", staffDay.endIso)
              .order("scheduled_at", { ascending: true })
              .limit(50),
          ]),
      );
      if (!nextResult.error) next = nextResult.data ?? null;
      else partial = true;
      if (!queueResult.error) queueCount = queueResult.count ?? 0;
      else partial = true;
      if (!overdueResult.error) staffPendingOverdue = overdueResult.count ?? 0;
      else partial = true;
      if (!conflictResult.error) {
        // Genuine overlap only — the same helper as the owner deck and
        // the owner workline path. A staff member's own colliding slots
        // are a real conflict; a busy day is not.
        const candidates = (Array.isArray(conflictResult.data) ? conflictResult.data : []).map(
          (row: Record<string, unknown>) => {
            const service = row.service as { duration_minutes?: number | null } | null;
            return {
              id: String(row.id ?? ""),
              scheduledAt: typeof row.scheduled_at === "string" ? row.scheduled_at : "",
              durationMinutes:
                typeof service?.duration_minutes === "number"
                  ? (service.duration_minutes as number)
                  : null,
              staffKey: typeof row.staff_id === "string" ? row.staff_id : null,
            };
          },
        );
        staffCapacityConflict = findOverlappingCandidates(candidates).length > 1;
      } else if (conflictResult.error) partial = true;
    } catch {
      const latencyMs = Date.now() - startedAt;
      recordWorkspaceDiagnostic({
        endpoint: meta.endpoint,
        klass: "transient",
        latencyMs,
        source: meta.endpoint,
      });
      throw new WorkspaceError({
        klass: "transient",
        endpoint: meta.endpoint,
        retryable: true,
        message: messageForClient("transient"),
      });
    }

    recordWorkspaceDiagnostic({
      endpoint: meta.endpoint,
      klass: "transient",
      latencyMs: Date.now() - startedAt,
      source: meta.endpoint,
    });

    // Phase 4.2 signature, same derivation rules as the owner path:
    // now/next from the nearest active booking against the live window, and
    // the at-risk segment from real overdue work — the staff member's own
    // pending bookings that crossed the human-review window — plus a
    // genuine same-staff overlap. The old "queue minus one" pseudo-count
    // is gone: arithmetic is not overdue work, and an at-risk segment
    // with nothing real behind it is omitted by the derivation itself.
    const staffSignature = deriveWorklineSignature({
      now: Date.now(),
      nowItem: next
        ? {
            scheduledAtMs: new Date(next.scheduled_at).getTime(),
            endTimeMs: null,
            durationMinutes:
              typeof (next.service as unknown as { duration_minutes?: number | null } | null)
                ?.duration_minutes === "number"
                ? ((next.service as unknown as { duration_minutes: number | null })
                    .duration_minutes as number)
                : null,
          }
        : null,
      nextItem: next ? { scheduledAtMs: new Date(next.scheduled_at).getTime() } : null,
      pendingOverdueCount: staffPendingOverdue,
      capacityConflict: staffCapacityConflict,
      pendingOverdueMs: PENDING_AT_RISK_MS,
      nextNowWindowMs: NEXT_NOW_WINDOW_MS,
    });

    return {
      role: "staff" as const,
      next,
      queueCount,
      queueLabel: "upcoming in your queue",
      href: "/staff" as const,
      partial,
      fetchedAt: new Date().toISOString(),
      workline: {
        role: "staff" as const,
        now: staffSignature.now,
        next: staffSignature.next,
        atRisk: staffSignature.atRisk,
        href: "/staff" as const,
        partial,
        fetchedAt: new Date().toISOString(),
      },
    } satisfies WorkspaceWorkline & { workline: WorkspaceWorklineSignature };
  });
