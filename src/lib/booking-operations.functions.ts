/**
 * Booking operations visibility — P1 read-only facade.
 *
 * This endpoint returns only tenant-scoped aggregates and a bounded
 * lifecycle signal. It never returns booking ids, reminder delivery
 * targets, provider details, task content, task references, or controls
 * that change operational state.
 *
 * Phase C: the lifecycle signal names the customer and service of each
 * recent event. The surface is owner-only (see
 * resolveBookingOperationsCompanyId), and the same owner already sees
 * customer names in the bookings table on the same page — naming the
 * rows only makes identical-looking events distinguishable (two
 * cancellations in the same minute rendered as the same row twice).
 * Reminder and follow-up sections stay aggregate-only.
 *
 * Phase C follow-up: the lifecycle signal reads the event ledger
 * (`booking_lifecycle_events`), so each row carries its own event time
 * (`created_at`). It used to read `bookings.updated_at` — a batch touch
 * (seed/migration) stamps every row with one shared instant, which the
 * timeline then rendered as the same timestamp on every row. A row with
 * no recorded event has no row here; times are never fabricated.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { WorkspaceError } from "@/lib/workspace-error.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const BOOKING_OPERATIONS_ENDPOINT = "getBookingOperationsSnapshot";

/**
 * Home reporting registration re-export (contract 1.0.0).
 *
 * TanStack Start only registers a createServerFn in the built server
 * registry when the fn is imported by client-reachable code. The reporting
 * feed lives in reporting.functions.ts, which no route imports; until the
 * Home UI (Codex) imports it directly, it is re-exported here: this module
 * is imported by the bookings route, which pulls it into the client graph
 * and registers the fn. Do not remove this re-export without re-running
 * the registry proof (grep the built server registry for the fn id).
 */
export { getHomeReporting } from "./reporting.functions";
export const BOOKING_OPERATIONS_LIFECYCLE_LIMIT = 12;
export const BOOKING_OPERATIONS_FOLLOW_UP_LIMIT = 100;
export const BOOKING_OPERATIONS_REMINDER_LIMIT = 250;
export const BOOKING_OPERATIONS_REMINDER_WINDOW_HOURS = 48;

const LIFECYCLE_STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;
const FOLLOW_UP_KINDS = [
  "noshow_recovery",
  "rebook_declined",
  "first_visit_welcome",
  "confirm_pending",
  "review_request",
  "general",
] as const;

type LifecycleStatus = (typeof LIFECYCLE_STATUSES)[number];
type FollowUpKind = (typeof FOLLOW_UP_KINDS)[number];
export type BookingOperationsSectionStatus = "ok" | "unavailable";

export interface BookingOperationsSnapshot {
  lifecycle: {
    status: BookingOperationsSectionStatus;
    unavailableReason: string | null;
    recent: Array<{
      occurredAt: string;
      status: LifecycleStatus;
      customerName: string | null;
      serviceName: string | null;
    }>;
  };
  reminders: {
    status: BookingOperationsSectionStatus;
    unavailableReason: string | null;
    scheduledSoon: number;
    pending: number;
    sent: number;
    failed: number;
    suppressed: number;
    cancelled: number;
    // The unit is reminder messages, not bookings: one booking spawns
    // several reminder rows (waves × channels), so the five status counts
    // sum to `total`, and `total` is scoped by `bookingsWithReminders`.
    // Showing only a subset (as before) made the numbers uncheckable.
    total: number;
    bookingsWithReminders: number;
    // True when the 250-row cap was hit: the counts are then a prefix
    // sample (oldest scheduled first), not the whole table.
    capped: boolean;
    earliestScheduledAt: string | null;
    windowHours: number;
  };
  followUps: {
    status: BookingOperationsSectionStatus;
    unavailableReason: string | null;
    open: number;
    urgent: number;
    overdue: number;
    byKind: Record<FollowUpKind, number>;
  };
  partial: boolean;
  fetchedAt: string;
}

function isLifecycleStatus(value: unknown): value is LifecycleStatus {
  return typeof value === "string" && (LIFECYCLE_STATUSES as readonly string[]).includes(value);
}

function isFollowUpKind(value: unknown): value is FollowUpKind {
  return typeof value === "string" && (FOLLOW_UP_KINDS as readonly string[]).includes(value);
}

function emptyFollowUpsByKind(): Record<FollowUpKind, number> {
  return {
    noshow_recovery: 0,
    rebook_declined: 0,
    first_visit_welcome: 0,
    confirm_pending: 0,
    review_request: 0,
    general: 0,
  };
}

function unavailableReason() {
  return "This operational source is temporarily unavailable.";
}

/**
 * P1 authorizes a company owner or a company member explicitly marked owner.
 * `app_role` has no manager/admin value today, so a generic membership,
 * `bookings.view`, or a staff relationship is deliberately insufficient for
 * this aggregate operations surface. A future manager role requires a
 * separately governed role-schema and authorization change.
 */
export async function resolveBookingOperationsCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  const { data: owned, error: ownedError } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .limit(1)
    .maybeSingle();
  if (ownedError) throw ownedError;
  if (owned?.id) return String(owned.id);

  const { data: managerMembership, error: membershipError } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", userId)
    .in("role", ["owner"])
    .limit(1)
    .maybeSingle();
  if (membershipError) throw membershipError;
  return managerMembership?.company_id ? String(managerMembership.company_id) : null;
}

export const getBookingOperationsSnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const request = getRequest();
    const rate = await checkWorkspaceBucket(
      request,
      "workspace.booking-operations",
      context.userId,
    );
    if (!rate.ok && rate.reason === "rate_limited") {
      throw new WorkspaceError({
        klass: "quota",
        endpoint: BOOKING_OPERATIONS_ENDPOINT,
        retryable: true,
        message: "This operations summary is limited. Please wait a moment.",
      });
    }

    const supabase = context.supabase;
    const companyId = await resolveBookingOperationsCompanyId(supabase, context.userId);
    if (!companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: BOOKING_OPERATIONS_ENDPOINT,
        retryable: false,
        message: "Booking operations visibility is not available for this role.",
        internal: { httpStatus: 403 },
      });
    }

    const now = new Date();
    const windowEnd = new Date(
      now.getTime() + BOOKING_OPERATIONS_REMINDER_WINDOW_HOURS * 60 * 60 * 1000,
    );
    const snapshot: BookingOperationsSnapshot = {
      lifecycle: {
        status: "ok",
        unavailableReason: null,
        recent: [],
      },
      reminders: {
        status: "ok",
        unavailableReason: null,
        scheduledSoon: 0,
        pending: 0,
        sent: 0,
        failed: 0,
        suppressed: 0,
        cancelled: 0,
        total: 0,
        bookingsWithReminders: 0,
        capped: false,
        earliestScheduledAt: null,
        windowHours: BOOKING_OPERATIONS_REMINDER_WINDOW_HOURS,
      },
      followUps: {
        status: "ok",
        unavailableReason: null,
        open: 0,
        urgent: 0,
        overdue: 0,
        byKind: emptyFollowUpsByKind(),
      },
      partial: false,
      fetchedAt: now.toISOString(),
    };

    // Lifecycle activity comes from the event ledger, not from bookings:
    // each event row carries its own created_at (the time the transition
    // happened), its next_status, and the booking it belongs to (for the
    // customer/service names). bookings.updated_at is NOT an event time —
    // one batch touch stamps every booking with the same instant, which is
    // exactly the shared-timestamp defect this replaced. A booking with no
    // recorded event simply has no row; no timestamp is ever fabricated.
    try {
      const { data, error } = await supabase
        .from("booking_lifecycle_events")
        .select("created_at, next_status, booking:bookings(customer_name, service:services(name))")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(BOOKING_OPERATIONS_LIFECYCLE_LIMIT);
      if (error) throw error;
      snapshot.lifecycle.recent = Array.isArray(data)
        ? data
            .map((row: Record<string, unknown>) => {
              const booking = row.booking as {
                customer_name?: string | null;
                service?: { name?: string | null } | null;
              } | null;
              const service = booking?.service as { name?: string | null } | null;
              return {
                occurredAt: typeof row.created_at === "string" ? row.created_at : "",
                status: row.next_status,
                customerName:
                  typeof booking?.customer_name === "string" ? booking.customer_name : null,
                serviceName: service?.name ?? null,
              };
            })
            .filter(
              (
                row,
              ): row is {
                occurredAt: string;
                status: LifecycleStatus;
                customerName: string | null;
                serviceName: string | null;
              } => row.occurredAt.length > 0 && isLifecycleStatus(row.status),
            )
            .slice(0, BOOKING_OPERATIONS_LIFECYCLE_LIMIT)
        : [];
    } catch {
      snapshot.lifecycle.status = "unavailable";
      snapshot.lifecycle.unavailableReason = unavailableReason();
      snapshot.partial = true;
    }

    try {
      const { data, error } = await supabase
        .from("reminders")
        .select("status, scheduled_at, booking_id")
        .eq("company_id", companyId)
        .order("scheduled_at", { ascending: true })
        .limit(BOOKING_OPERATIONS_REMINDER_LIMIT);
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      const futureTimes: string[] = [];
      const reminderBookingIds = new Set<string>();
      for (const row of rows as Array<Record<string, unknown>>) {
        const status = typeof row.status === "string" ? row.status : "";
        const scheduledAt = typeof row.scheduled_at === "string" ? row.scheduled_at : null;
        if (status === "pending") snapshot.reminders.pending += 1;
        if (status === "sent") snapshot.reminders.sent += 1;
        if (status === "failed") snapshot.reminders.failed += 1;
        if (status === "suppressed") snapshot.reminders.suppressed += 1;
        if (status === "cancelled") snapshot.reminders.cancelled += 1;
        snapshot.reminders.total += 1;
        if (typeof row.booking_id === "string" && row.booking_id) {
          reminderBookingIds.add(row.booking_id);
        }
        if (!scheduledAt) continue;
        const scheduledTime = new Date(scheduledAt).getTime();
        if (scheduledTime >= now.getTime() && scheduledTime <= windowEnd.getTime()) {
          snapshot.reminders.scheduledSoon += 1;
          futureTimes.push(scheduledAt);
        }
      }
      snapshot.reminders.bookingsWithReminders = reminderBookingIds.size;
      snapshot.reminders.capped = rows.length >= BOOKING_OPERATIONS_REMINDER_LIMIT;
      snapshot.reminders.earliestScheduledAt = futureTimes.sort()[0] ?? null;
    } catch {
      snapshot.reminders.status = "unavailable";
      snapshot.reminders.unavailableReason = unavailableReason();
      snapshot.partial = true;
    }

    try {
      // booking_operations_followup_summary is absent from the generated
      // Functions union (stale generated types); the result is Json.
      const { data, error } = await supabase.rpc(
        "booking_operations_followup_summary" as never,
        {
          _company_id: companyId,
          _limit: BOOKING_OPERATIONS_FOLLOW_UP_LIMIT,
        } as never,
      );
      if (error || !Array.isArray(data)) throw error ?? new Error("Invalid follow-up summary");
      for (const row of data as unknown as Array<{
        total: number;
        urgent: number;
        overdue: number;
        kind: string;
      }>) {
        snapshot.followUps.open += row.total;
        snapshot.followUps.urgent += row.urgent;
        snapshot.followUps.overdue += row.overdue;
        const kind: unknown = row.kind;
        if (isFollowUpKind(kind)) snapshot.followUps.byKind[kind] += row.total;
      }
    } catch {
      snapshot.followUps.status = "unavailable";
      snapshot.followUps.unavailableReason = unavailableReason();
      snapshot.partial = true;
    }

    return snapshot;
  });
