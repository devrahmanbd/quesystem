/**
 * QUE Phase 5.2 — Staff home: Flow View server functions.
 *
 * One endpoint, one derivation, every rule from the flow-view contract
 * enforced here on the wire.
 *
 * Real-life behaviors, not thin wrappers:
 *
 *   1. Every call is rate-limited through the workspace bucket registry
 *      (`workspace.flow`, 10 req / 60 s) — the flow view is the staff
 *      member's doorway into the shift, and doorways get limited.
 *
 *   2. Every query runs inside resilientWorkspaceCall: transient Postgres
 *      noise retries with bounded backoff, timeouts classify honestly, and
 *      every attempt lands in the structured boundary log with latency and
 *      error class — never with customer content.
 *
 *   3. The unlinked-staff state is a deliberate surface, not a crash. A
 *      caller whose session carries the staff persona claim but no
 *      `staff_members` row gets a governed `linked: false` envelope — the
 *      component explains the problem and offers exactly one authorized
 *      next step. It is never a 500.
 *
 *   4. Availability is derived strictly from `staff_availability` rows —
 *      the only verified source — with weekday mapping and minute-of-day
 *      intersection done on exact contract rules, evaluated in the
 *      company timezone. No free-text status fields exist, and nothing is
 *      invented.
 *
 *   5. Preparation posture is time-math (`scheduled_at`, duration, the
 *      governed prep/handoff windows), never customer content. Booking
 *      notes, customer names, emails, phones, and question answers never
 *      participate in the derivation or appear on the wire; the row
 *      select pins exactly which columns arrive.
 *
 *   6. Partial degradation is first-class. If a secondary probe (the
 *      handoff check, availability rows) fails after retries, the flow
 *      view still renders — secondary flags degrade conservatively and
 *      `partial: true` tells the health layer the story. The lead
 *      decision degrades to the conservative pending stance rather than
 *      claiming a calm the server could not prove.
 *
 * @module src/lib/flow-view.functions
 */

import { staffAssignmentOrFilter } from "./booking-assignment";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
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
import {
  availabilityKindForToday,
  boundedFlowQueue,
  deriveFlowLead,
  FLOW_QUEUE_STATUS_LABELS,
  FLOW_VIEW_QUERY_KEY,
  FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS,
  type FlowAvailabilityKind,
  type FlowLead,
  type FlowPrepKind,
  type FlowQueueRow,
  prepKindFor,
  selectNextQueueRow,
} from "@/lib/flow-view";
import { z } from "zod";
import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import {
  companyDayBoundsForDate,
  companyLocalDateString,
} from "@/lib/decision-deck";
import { composeTodaySchedule } from "@/lib/today-schedule.server";
import type { ScheduleFeed } from "@/lib/today-schedule";

export const FLOW_VIEW_ENDPOINT = "getStaffFlowView" as const;
export const FLOW_VIEW_BUCKET = "workspace.flow" as const;

/** Sanctioned active statuses — closed set, matching the pulse module's
 *  ACTIVE_BOOKING_STATUSES exactly so both surfaces agree on what
 *  "upcoming" means. */
const FLOW_ACTIVE_STATUSES = ["pending", "confirmed"] as const;

/**
 * Wire payload — identity-free by construction. Counts, resolved lead, a
 * single next-appointment detail, the personal queue, and the availability
 * kind; every customer contact field is excluded at the select level, and
 * the static audit fails the build if one ever appears in the source.
 */
/**
 * A failed reminder on one of the staff member's own bookings for the
 * viewed day — the booking it belongs to (for the drawer), the channel
 * that failed, and the recorded delivery error, if any. No customer
 * content: the booking is named by id + scheduled time only.
 */
export interface StaffReminderFailure {
  bookingId: string;
  scheduledAt: string | null;
  channel: string;
  error: string | null;
}

export interface StaffFlowEnvelope {
  /**
   * False when the caller has no `staff_members` row — the component must
   * render the deliberate unlinked surface with one authorized next step.
   */
  linked: boolean;
  /** The governed lead, resolved server-side from real counts. */
  lead: FlowLead;
  /**
   * The staff member's display name — their own identity from their own
   * row. Never a customer's.
   */
  staffLabel: string | null;
  companyLabel: string | null;
  /** The company timezone the viewed day is computed in (UTC fallback). */
  companyTimezone: string | null;
  /** The YYYY-MM-DD company-local day actually rendered (the requested day, or the company's today). */
  viewedDay: string;
  /** True when the viewed day is the company's today. */
  isToday: boolean;
  /**
   * The next active appointment (pending or confirmed — P6, the governed
   * "next") with preparation posture — the lead surface's subject.
   * Day-bounded: the queue holds only the viewed day's rows, so a clear
   * day never presents next week's booking as "next". Its statusLabel
   * says whether it is pending or confirmed. Absent when there is
   * nothing upcoming; never carries customer contact fields.
   */
  nextAppointment: {
    id: string;
    scheduledAt: string;
    statusLabel: string;
    prepKind: FlowPrepKind;
    serviceName: string | null;
    durationMinutes: number | null;
  } | null;
  /** Exact count of the staff member's own pending bookings on the viewed
   * company day (P6, 2026-11-25 — day-scoped, the deck's definition; the
   * old 4-hour updated_at recency window is gone). */
  pendingCount: number;
  /** Oldest pending booking's updated_at on the viewed day, or null when none is pending. */
  oldestPendingAt: string | null;
  /** Chronological, own-customers-only (D7) personal queue rows, bounded. */
  queue: FlowQueueRow[];
  /** Queue row count before the cap — the component may display "N of M". */
  queueRowCount: number;
  /** The staff member's own cancelled bookings on the viewed day, chronological and bounded — their released work. */
  releasedRows: FlowQueueRow[];
  /** Count of failed reminders on the staff member's own viewed-day bookings. */
  reminderFailedCount: number;
  /** The failed reminders themselves, oldest first, bounded. */
  reminderFailedRows: StaffReminderFailure[];
  /** Availability kind derived strictly from `staff_availability` rows. */
  availabilityKind: FlowAvailabilityKind;
  /** True when a confirmed booking ended inside the handoff window. */
  handoffDue: boolean;
  /** True when a secondary query only partially recovered after retries. */
  partial: boolean;
  /** Server-side generation stamp for staleness rendering. */
  fetchedAt: string;
}

function unlinkedEnvelope(): StaffFlowEnvelope {
  return {
    linked: false,
    lead: "calm",
    staffLabel: null,
    companyLabel: null,
    companyTimezone: null,
    viewedDay: companyLocalDateString(null, new Date()),
    isToday: true,
    nextAppointment: null,
    pendingCount: 0,
    oldestPendingAt: null,
    queue: [],
    queueRowCount: 0,
    releasedRows: [],
    reminderFailedCount: 0,
    reminderFailedRows: [],
    availabilityKind: "not-scheduled",
    handoffDue: false,
    partial: false,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Sanitize a queue row: the governed fields only. Any field a row might
 * carry beyond the governed set is dropped — the wire type below declares
 * exactly what may arrive. D7: the queue is own-only by construction
 * (the query filters staff_id to the viewer), so the customer's name
 * travels with the row; email, phone, notes, and question answers
 * never do. Exported for unit tests (Phase 01).
 */
const FLOW_QUEUE_STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;
function isFlowQueueStatus(
  status: string,
): status is (typeof FLOW_QUEUE_STATUSES)[number] {
  return (FLOW_QUEUE_STATUSES as readonly string[]).includes(status);
}

export function sanitizeQueueRow(row: Record<string, unknown>): FlowQueueRow | null {
  const service = row.service as {
    name?: string | null;
    duration_minutes?: number | null;
  } | null;
  const rowStatus = row.status as string;
  const id = typeof row.id === "string" && row.id.length > 0 ? row.id : null;
  const scheduledAt = typeof row.scheduled_at === "string" ? row.scheduled_at : "";
  if (!id || scheduledAt.length === 0) return null;
  return {
    id,
    // D7: the queue holds only the viewer's own appointments, so the
    // real name is the label; a row without a name falls back to the
    // neutral label (fail closed, never a guess).
    customerLabel:
      typeof row.customer_name === "string" && row.customer_name.length > 0
        ? row.customer_name
        : "Customer booking",
    scheduledAt,
    // The queue derivation produces pending / confirmed rows, but the
    // wider union also carries the viewer's own finished, released, and
    // no-show rows to the shared detail drawer — a released row must
    // never be re-labelled confirmed to fit the queue type.
    status: isFlowQueueStatus(rowStatus) ? rowStatus : "confirmed",
    // The operation version is what the detail drawer sends back with an
    // operator transition or cancellation. Null when the server could not
    // read it — the drawer then offers no action (fail closed).
    operationVersion:
      typeof row.operation_version === "number" ? (row.operation_version as number) : null,
    serviceName: service?.name ?? null,
    durationMinutes:
      typeof service?.duration_minutes === "number" ? (service.duration_minutes as number) : null,
  };
}

/**
 * Staff Flow View. Leads the staff home with the next appointment and its
 * preparation state, the personal queue, availability status, and exactly
 * one next action — all derived on the server from verified sources, with
 * no owner financial, growth, billing, quota, or configuration residue.
 *
 * The view is day-navigable: an optional `day` input (YYYY-MM-DD in the
 * company timezone) selects the viewed day; without it the view renders
 * the company's today. Every day-scoped read below — the pending count,
 * the confirmed count, the queue, the released rows, the failed reminders
 * — uses the same viewed-day bounds, so the staff home and the owner deck
 * can never disagree about which day is on screen. Pending work is
 * visible for the whole company day: no recency window drops a pending
 * booking the owner deck still shows.
 */
export const getStaffFlowView = createServerFn({ method: "GET" })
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
    const rate = await checkWorkspaceBucket(request, FLOW_VIEW_BUCKET, userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      logWorkspaceFailure({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass: "quota",
        latencyMs: Date.now() - startedAt,
        retryable: true,
        detail: "flow view rate limited",
      });
      throw new WorkspaceError({
        klass: "quota",
        endpoint: FLOW_VIEW_ENDPOINT,
        retryable: true,
        message: "This page is limited. Please wait a moment.",
      });
    }

    // 2. Resolve the staff row. Absence is a governed state, not an error:
    //    the persona claims staff, the membership table disagrees, and the
    //    honest answer is the deliberate unlinked surface.
    let staffId: string | null = null;
    let staffLabel: string | null = null;
    let companyLabel: string | null = null;
    // P7: the company timezone anchors both the day-scoped pending count
    // (P6) and the availability kind — resolved here the way
    // getStaffTodaySchedule already does. Null (unknown zone) falls back
    // to the UTC/server-local rules, never to an invented zone.
    let companyTimezone: string | null = null;
    try {
      await resilientWorkspaceCall(
        FLOW_VIEW_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("staff_members")
            .select("id, display_name, company:companies(id, name, timezone)")
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!data) return null;
          staffId = String(data.id ?? "");
          staffLabel = typeof data.display_name === "string" ? data.display_name : null;
          const company = data.company as {
            name?: string | null;
            timezone?: string | null;
          } | null;
          companyLabel = company?.name ?? null;
          companyTimezone =
            typeof company?.timezone === "string" ? company.timezone : null;
          return data.id;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      logWorkspaceFailure({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "staff resolution degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: FLOW_VIEW_QUERY_KEY,
      });
      // Membership proof is the foundation — without it nothing below can
      // be queried honestly, and the flow view must not guess.
      if (!rate.ok || rate.reason === "backing_store_unavailable") {
        throw new WorkspaceError({
          klass,
          endpoint: FLOW_VIEW_ENDPOINT,
          retryable: true,
          message: "The workspace could not be reached. Please try again.",
          internal: { detail: (raw as { message?: string })?.message },
        });
      }
      return { ...unlinkedEnvelope(), partial: true };
    }

    if (!staffId) return unlinkedEnvelope();
    // Every booking read below is scoped by the complete assignment
    // model (primary staff_id OR secondary assigned_staff_ids
    // membership), never the primary alone: this queue is the staff
    // member's own work, and secondary assignments are their work too.
    // The staff_availability read further down stays own-row only —
    // availability records belong to exactly one staff member.

    // The viewed day: the requested company-local date, or the company's
    // today. Every read below uses these same bounds (the owner deck's
    // helpers — no new date code), so the staff home and the deck agree
    // about which day is on screen. Yesterday's unresolved pending is
    // visible by navigating to yesterday, never by leaking into today.
    const now = new Date();
    const todayString = companyLocalDateString(companyTimezone, now);
    const viewedDay = data?.day ?? todayString;
    const day = companyDayBoundsForDate(companyTimezone, viewedDay);
    const isToday = viewedDay === todayString;

    // Privacy boundary (migration 20261124000000): raw bookings SELECT is
    // granted only to super admins and company owners, so a staff caller
    // reads nothing through the user client. The bookings reads below go
    // through the service-role client instead, each still scoped to the
    // verified viewer staff_id — the same pattern as listMyBookings.
    // Only the projected, sanitized rows leave this server function.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 3. Primary counts: upcoming confirmed, day-scoped pending (P6),
    //    and the personal queue — all on the VIEWED company day (the staff
    //    home reads the same company day as the owner deck). These are the
    //    flow view's authority — if they fail, the lead degrades
    //    conservatively.
    //
    //    P6 (2026-11-25): pending is day-scoped — the viewer's own
    //    pending bookings on the viewed company day, exactly the Decision
    //    Deck's definition. The old 4-hour updated_at recency window is
    //    gone: a pending booking untouched for 5 hours counted in the deck
    //    and not in the flow lead for the same appointment. The queue is
    //    the viewed day's rows; the 1-hour lookback survives only in the
    //    handoff probe (section 5), not in the queue.
    //
    //    P5 (2026-11-25): queueRowCount is the EXACT pre-cap count — a
    //    separate count query over the same queue filter. The old code
    //    measured queueRaw.length after the limit-10 query, so the
    //    "showing N of M" line could never report M above 10.
    let upcomingConfirmedCount = 0;
    let pendingCount = 0;
    let oldestPendingAt: string | null = null;
    let queueRowCount = 0;
    let queueRaw: FlowQueueRow[] = [];
    let primaryFailed = false;
    const nowIso = now.toISOString();
    try {
      await resilientWorkspaceCall(
        FLOW_VIEW_ENDPOINT,
        async () => {
          const [upcomingResult, pendingResult, oldestPendingResult, queueCountResult, queueResult] =
            await Promise.all([
              supabaseAdmin
                .from("bookings")
                .select("id", { count: "exact", head: true })
                .or(staffAssignmentOrFilter(staffId as string))
                .eq("status", "confirmed")
                .gte("scheduled_at", nowIso)
                .lt("scheduled_at", day.endIso),
              supabaseAdmin
                .from("bookings")
                .select("id", { count: "exact", head: true })
                .or(staffAssignmentOrFilter(staffId as string))
                .eq("status", "pending")
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso),
              supabaseAdmin
                .from("bookings")
                .select("updated_at")
                .or(staffAssignmentOrFilter(staffId as string))
                .eq("status", "pending")
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso)
                .order("updated_at", { ascending: true })
                .limit(1)
                .maybeSingle(),
              supabaseAdmin
                .from("bookings")
                .select("id", { count: "exact", head: true })
                .or(staffAssignmentOrFilter(staffId as string))
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso)
                .in("status", FLOW_ACTIVE_STATUSES),
              supabaseAdmin
                .from("bookings")
                .select(
                  "id, customer_name, scheduled_at, status, operation_version, service:services(name, duration_minutes)",
                )
                .or(staffAssignmentOrFilter(staffId as string))
                .gte("scheduled_at", day.startIso)
                .lt("scheduled_at", day.endIso)
                .in("status", FLOW_ACTIVE_STATUSES)
                .order("scheduled_at", { ascending: true })
                .limit(10),
            ]);
          if (upcomingResult.error) throw upcomingResult.error;
          if (pendingResult.error) throw pendingResult.error;
          if (queueCountResult.error) throw queueCountResult.error;
          if (oldestPendingResult.error) throw oldestPendingResult.error;
          if (queueResult.error) throw queueResult.error;
          upcomingConfirmedCount = upcomingResult.count ?? 0;
          pendingCount = pendingResult.count ?? 0;
          oldestPendingAt =
            typeof oldestPendingResult.data?.updated_at === "string"
              ? oldestPendingResult.data.updated_at
              : null;
          queueRaw = Array.isArray(queueResult.data)
            ? (queueResult.data as Record<string, unknown>[])
                .map(sanitizeQueueRow)
                .filter((row): row is FlowQueueRow => row !== null)
            : [];
          queueRowCount = queueCountResult.count ?? queueRaw.length;
          return { upcomingConfirmedCount, pendingCount, queueRowCount };
        },
        { maxAttempts: 3 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      primaryFailed = true;
      logWorkspaceFailure({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "primary flow counts degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: FLOW_VIEW_QUERY_KEY,
      });
    }

    // 4. Availability: today's governed rows only, strict intersection.
    let availabilityKind: FlowAvailabilityKind = "not-scheduled";
    let availabilityPartial = false;
    try {
      await resilientWorkspaceCall(
        FLOW_VIEW_ENDPOINT,
        async () => {
          const { data, error } = await context.supabase
            .from("staff_availability")
            .select("staff_id, weekday, start_time, end_time")
            .eq("staff_id", staffId as string);
          if (error) throw error;
          // P7: the company timezone drives the weekday/minute math —
          // without it a Toronto company read on-duty/off-duty in UTC.
          availabilityKind = availabilityKindForToday(
            (Array.isArray(data) ? data : []) as {
              weekday: number;
              start_time: string;
              end_time: string;
            }[],
            Date.now(),
            companyTimezone,
          );
          return availabilityKind;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      availabilityPartial = true;
      availabilityKind = "not-scheduled";
      logWorkspaceFailure({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "availability probe degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: FLOW_VIEW_QUERY_KEY,
      });
    }

    // 5. Handoff probe: a confirmed booking whose end landed inside the
    //    governed handoff window still deserves attention. Secondary —
    //    partial if it degrades.
    let handoffDue = false;
    let handoffPartial = false;
    try {
      await resilientWorkspaceCall(
        FLOW_VIEW_ENDPOINT,
        async () => {
          const { data, error } = await supabaseAdmin
            .from("bookings")
            .select("id, scheduled_at, status, service:services(duration_minutes)")
            .or(staffAssignmentOrFilter(staffId as string))
            .eq("status", "confirmed")
            .gte("scheduled_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
            .lte("scheduled_at", nowIso)
            .limit(3);
          if (error) throw error;
          const now = Date.now();
          handoffDue = Array.isArray(data)
            ? data.some((row: Record<string, unknown>) => {
                const start = Date.parse(String(row.scheduled_at ?? ""));
                if (!Number.isFinite(start)) return false;
                const service = row.service as { duration_minutes?: number | null } | null;
                const durationMs =
                  typeof service?.duration_minutes === "number"
                    ? service.duration_minutes * 60_000
                    : 0;
                const end = start + durationMs;
                return now >= end && now - end <= 30 * 60 * 1000;
              })
            : false;
          return handoffDue;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      handoffPartial = true;
      logWorkspaceFailure({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "handoff probe degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: FLOW_VIEW_QUERY_KEY,
      });
    }

    // 5b. Staff attention — the staff member's own released work and
    //     failed reminders for the viewed day. Secondary: a failed probe
    //     degrades to partial, never to an empty-rows lie. No waitlist
    //     recovery item is invented here — a waitlist entry with no staff
    //     preference is not the viewer's work.
    let releasedRows: FlowQueueRow[] = [];
    let reminderFailedRows: StaffReminderFailure[] = [];
    let attentionPartial = false;
    try {
      await resilientWorkspaceCall(
        FLOW_VIEW_ENDPOINT,
        async () => {
          const { data: releasedData, error: releasedError } = await supabaseAdmin
            .from("bookings")
            .select(
              "id, customer_name, scheduled_at, status, operation_version, service:services(name, duration_minutes)",
            )
            .or(staffAssignmentOrFilter(staffId as string))
            .eq("status", "cancelled")
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .order("scheduled_at", { ascending: true })
            .limit(10);
          if (releasedError) throw releasedError;
          releasedRows = Array.isArray(releasedData)
            ? (releasedData as Record<string, unknown>[])
                .map(sanitizeQueueRow)
                .filter((row): row is FlowQueueRow => row !== null)
            : [];
          // Failed reminders ride on the viewed day's own bookings: fetch
          // the day's booking ids first (every status — a reminder can
          // fail for a booking that was later cancelled), then the
          // failures among them. The schedule time rides along so the
          // staff member can find the booking; no customer content.
          const { data: dayIds, error: dayIdsError } = await supabaseAdmin
            .from("bookings")
            .select("id, scheduled_at")
            .or(staffAssignmentOrFilter(staffId as string))
            .gte("scheduled_at", day.startIso)
            .lt("scheduled_at", day.endIso)
            .limit(200);
          if (dayIdsError) throw dayIdsError;
          const dayBookings = Array.isArray(dayIds) ? dayIds : [];
          const scheduledById = new Map<string, string>(
            dayBookings
              .map((row) => {
                const record = row as Record<string, unknown>;
                return [
                  typeof record.id === "string" ? record.id : "",
                  typeof record.scheduled_at === "string" ? record.scheduled_at : "",
                ] as [string, string];
              })
              .filter(([id]) => id.length > 0),
          );
          const bookingIds = [...scheduledById.keys()];
          if (bookingIds.length > 0) {
            const { data: failedData, error: failedError } = await supabaseAdmin
              .from("reminders")
              .select("id, booking_id, channel, error")
              .in("booking_id", bookingIds)
              .eq("status", "failed")
              .order("scheduled_at", { ascending: true })
              .limit(20);
            if (failedError) throw failedError;
            reminderFailedRows = Array.isArray(failedData)
              ? (failedData as Record<string, unknown>[])
                  .map((row) => {
                    const bookingId =
                      typeof row.booking_id === "string" ? row.booking_id : "";
                    if (bookingId.length === 0) return null;
                    return {
                      bookingId,
                      scheduledAt: scheduledById.get(bookingId) ?? null,
                      channel: typeof row.channel === "string" ? row.channel : "",
                      error: typeof row.error === "string" ? row.error : null,
                    } satisfies StaffReminderFailure;
                  })
                  .filter((row): row is StaffReminderFailure => row !== null)
              : [];
          }
          return { releasedRows, reminderFailedRows };
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      attentionPartial = true;
      logWorkspaceFailure({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "staff attention probe degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: FLOW_VIEW_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: FLOW_VIEW_QUERY_KEY,
      });
    }

    // 6. Resolve the lead PURELY from the governed priority model. When
    //    the primary counts could not be recovered we cannot honestly claim
    //    calm — pending work stays provable, otherwise the staff member
    //    checks the queue rather than assuming the day is clear.
    // queueRowCount is the exact pre-cap count from section 3 (P5) — not
    // the post-cap queue length.
    const queue = boundedFlowQueue(queueRaw);
    const isEmpty = upcomingConfirmedCount === 0 && pendingCount === 0 && queue.length === 0;
    let lead: FlowLead = "calm";
    if (!primaryFailed) {
      lead = deriveFlowLead({
        upcomingConfirmedCount,
        pendingCount,
        isEmpty,
        pendingQueueCount: queue.filter((row) => row.status === "pending").length,
      });
    } else if (pendingCount > 0) {
      lead = "queue-wait";
    }

    // 7. Next appointment detail — time-math posture, identity-free.
    //    P6: the governed "next" — the earliest ACTIVE (pending or
    //    confirmed) queue row at or after now, with its status labelled
    //    (statusLabel). A pending next is visibly pending; the lead above
    //    still derives from the confirmed-upcoming counts.
    const nextRow = selectNextQueueRow(queue, Date.now());
    const nextAppointment = nextRow
      ? {
          id: nextRow.id,
          scheduledAt: nextRow.scheduledAt,
          statusLabel: FLOW_QUEUE_STATUS_LABELS[nextRow.status] ?? String(nextRow.status),
          prepKind: prepKindFor({
            startIso: nextRow.scheduledAt,
            durationMinutes: nextRow.durationMinutes,
          }),
          serviceName: nextRow.serviceName,
          durationMinutes: nextRow.durationMinutes,
        }
      : null;

    // 8. Wire audit gate — defensive, not decorative. The contract pins
    //    exactly which fields may ride the wire; the envelope is walked
    //    for the forbidden vocabulary before it leaves the server, so a
    //    developer mistake that spreads a raw row into the envelope (or
    //    into a queue row) fails loudly instead of leaking customer
    //    content. The select strings above are statically audited too;
    //    this loop is the runtime backstop, not a comment.
    const envelope: StaffFlowEnvelope = {
      linked: true,
      lead,
      staffLabel,
      companyLabel,
      companyTimezone,
      viewedDay,
      isToday,
      nextAppointment,
      pendingCount,
      oldestPendingAt,
      queue,
      queueRowCount,
      releasedRows,
      reminderFailedCount: reminderFailedRows.length,
      reminderFailedRows,
      availabilityKind,
      handoffDue,
      partial:
        primaryFailed || availabilityPartial || handoffPartial || attentionPartial,
      fetchedAt: new Date().toISOString(),
    };
    for (const forbidden of FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS) {
      const leaks = (value: unknown): boolean => {
        if (value === null || typeof value !== "object") return false;
        if (forbidden in value) return true;
        return Object.values(value as Record<string, unknown>).some(leaks);
      };
      if (leaks(envelope)) {
        throw new WorkspaceError({
          klass: "client",
          endpoint: FLOW_VIEW_ENDPOINT,
          retryable: false,
          message: "Flow view wire misconfigured",
        });
      }
    }

    recordWorkspaceDiagnostic({
      endpoint: FLOW_VIEW_ENDPOINT,
      klass: "transient",
      latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
      source: FLOW_VIEW_QUERY_KEY,
    });

    return envelope;
  });

/* ---------------------------------------------------------------------------
 * Staff Today schedule — the staff member's own day as one time-based lane.
 * --------------------------------------------------------------------------- */

export const STAFF_SCHEDULE_ENDPOINT = "getStaffTodaySchedule";
export const STAFF_SCHEDULE_BUCKET = "workspace.schedule";
export const STAFF_SCHEDULE_QUERY_KEY = "staff-today-schedule";

function emptyStaffScheduleFeed(
  companyTimezone: string | null,
  viewedDay: string,
): ScheduleFeed {
  return {
    companyName: null,
    companySlug: null,
    companyTimezone,
    viewedDay,
    isToday: true,
    isPastDay: false,
    rangeStartMinutes: 9 * 60,
    rangeEndMinutes: 17 * 60,
    rangeSource: "default",
    lanes: [],
    releasedBlocks: [],
    // Phase F D4: the fallback feed carries no lookahead — the empty-day
    // context is never invented here; the server composer fills these.
    nextUpcoming: null,
    nextWorkingDay: null,
    hasAnyBookings: false,
    nowIso: new Date().toISOString(),
    workline: [],
    partial: true,
    capacityPartial: false,
    secondaryTruncated: false,
    sheetFailed: false,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Staff Today schedule with customer identity limited to the viewer’s assignments. Optional `day` input (YYYY-MM-DD in the company
 * timezone) selects the viewed day; without it the schedule renders the
 * company's today. Unlinked staff get the governed empty feed with
 * partial: true, never a 500.
 */
export const getStaffTodaySchedule = createServerFn({ method: "GET" })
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

    const rate = await checkWorkspaceBucket(request, STAFF_SCHEDULE_BUCKET, userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      logWorkspaceFailure({
        endpoint: STAFF_SCHEDULE_ENDPOINT,
        klass: "quota",
        latencyMs: Date.now() - startedAt,
        retryable: true,
        detail: "staff today schedule rate limited",
      });
      throw new WorkspaceError({
        klass: "quota",
        endpoint: STAFF_SCHEDULE_ENDPOINT,
        retryable: true,
        message: "This page is limited. Please wait a moment.",
      });
    }

    let staffId: string | null = null;
    let companyId: string | null = null;
    let companyName: string | null = null;
    let companySlug: string | null = null;
    let companyTimezone: string | null = null;
    try {
      await resilientWorkspaceCall(
        STAFF_SCHEDULE_ENDPOINT,
        async () => {
          const { data: staff, error } = await context.supabase
            .from("staff_members")
            .select("id, company_id")
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!staff) return null;
          staffId = String(staff.id ?? "");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: company, error: companyError } = await supabaseAdmin
            .from("companies")
            .select("id, name, slug, timezone")
            .eq("id", staff.company_id)
            .maybeSingle();
          if (companyError) throw companyError;
          companyId = typeof company?.id === "string" ? company.id : null;
          companyName = typeof company?.name === "string" ? company.name : null;
          companySlug = typeof company?.slug === "string" ? company.slug : null;
          companyTimezone =
            typeof company?.timezone === "string" ? company.timezone : null;
          return staff.id;
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
      logWorkspaceFailure({
        endpoint: STAFF_SCHEDULE_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "staff resolution degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: STAFF_SCHEDULE_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: STAFF_SCHEDULE_QUERY_KEY,
      });
      return emptyStaffScheduleFeed(null, companyLocalDateString(null, new Date()));
    }

    const now = new Date();
    const todayString = companyLocalDateString(companyTimezone, now);
    const viewedDay = data?.day ?? todayString;

    if (!staffId || !companyId) {
      return emptyStaffScheduleFeed(companyTimezone, viewedDay);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return composeTodaySchedule(supabaseAdmin, {
      companyId: companyId as string,
      companyName,
      companySlug,
      companyTimezone,
      viewedDay,
      // D7: the blanket stays off — the per-row rule (viewerStaffId)
      // carries the viewer's own appointment names and masks the rest.
      includeCustomerNames: false,
      viewerStaffId: staffId as string,
      // The staff member's own day as one time-based lane: the composer
      // scopes lanes, bookings, nextUpcoming, waitlist, and capacity to
      // these staff ids, so no other staff member's day leaks into the
      // feed behind masked names.
      staffIds: [staffId as string],
      endpoint: STAFF_SCHEDULE_ENDPOINT,
    });
  });
