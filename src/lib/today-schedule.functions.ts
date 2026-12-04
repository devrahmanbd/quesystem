/**
 * QUE Step 3 — Today schedule server functions (owner doorway).
 *
 * getTodaySchedule: the owner's whole-business day as lanes x time blocks,
 * composed by src/lib/today-schedule.server.ts. getBookingHistory: the
 * lifecycle + reminder history the appointment detail drawer shows when a
 * booking is opened — only what genuinely happened, never synthesized.
 *
 * The staff doorway lives in src/lib/flow-view.functions.ts
 * (getStaffTodaySchedule) so the staff surface never imports an owner
 * endpoint. Both compose through the same module.
 *
 * @module src/lib/today-schedule.functions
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
} from "@/lib/decision-deck";
import { composeTodaySchedule } from "@/lib/today-schedule.server";
import type {
  BookingHistory,
  BookingHistoryEntry,
  BookingReminderEntry,
  ScheduleFeed,
} from "@/lib/today-schedule";

export const TODAY_SCHEDULE_ENDPOINT = "getTodaySchedule";
export const TODAY_SCHEDULE_BUCKET = "workspace.schedule";
export const TODAY_SCHEDULE_QUERY_KEY = "today-schedule";
export const BOOKING_HISTORY_ENDPOINT = "getBookingHistory";

function emptyScheduleFeed(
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
 * Owner Today schedule. Optional `day` input (YYYY-MM-DD in the company
 * timezone) selects the viewed day; without it the schedule renders the
 * company's today. Rate-limited through the workspace.schedule bucket.
 */
export const getTodaySchedule = createServerFn({ method: "GET" })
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

    const rate = await checkWorkspaceBucket(request, TODAY_SCHEDULE_BUCKET, userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      logWorkspaceFailure({
        endpoint: TODAY_SCHEDULE_ENDPOINT,
        klass: "quota",
        latencyMs: Date.now() - startedAt,
        retryable: true,
        detail: "today schedule rate limited",
      });
      throw new WorkspaceError({
        klass: "quota",
        endpoint: TODAY_SCHEDULE_ENDPOINT,
        retryable: true,
        message: "This page is limited. Please wait a moment.",
      });
    }

    let companyId: string | null = null;
    let companyName: string | null = null;
    let companySlug: string | null = null;
    let companyTimezone: string | null = null;
    try {
      await resilientWorkspaceCall(
        TODAY_SCHEDULE_ENDPOINT,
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
        endpoint: TODAY_SCHEDULE_ENDPOINT,
        klass,
        latencyMs: Date.now() - startedAt,
        detail: "owner company resolution degraded",
      });
      recordWorkspaceDiagnostic({
        endpoint: TODAY_SCHEDULE_ENDPOINT,
        klass,
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: TODAY_SCHEDULE_QUERY_KEY,
      });
      return emptyScheduleFeed(
        null,
        companyLocalDateString(null, new Date()),
      );
    }

    const now = new Date();
    const todayString = companyLocalDateString(companyTimezone, now);
    const viewedDay = data?.day ?? todayString;
    // Bounds are validated here so an invalid requested day cannot reach
    // the composer: companyDayBoundsForDate falls back to today.
    void companyDayBoundsForDate(companyTimezone, viewedDay);

    if (!companyId) {
      return emptyScheduleFeed(companyTimezone, viewedDay);
    }

    return composeTodaySchedule(context.supabase, {
      companyId: companyId as string,
      companyName,
      companySlug,
      companyTimezone,
      viewedDay,
      includeCustomerNames: true,
      endpoint: TODAY_SCHEDULE_ENDPOINT,
    });
  });

/**
 * Booking history for the appointment detail drawer: lifecycle transitions
 * (status, versions, actor, time) and reminder attempts (channel, wave,
 * status, time, failure). No contact fields cross the wire. The caller
 * must own the booking's company or be a staff member of it; anyone else
 * gets a permission failure, never another tenant's history.
 */
export const getBookingHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z.object({ bookingId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }): Promise<BookingHistory> => {
    const userId = context.userId;
    const startedAt = Date.now();

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: ownedCompanies, error: ownerError }, { data: memberships, error: staffError }] =
      await Promise.all([
        context.supabase.from("companies").select("id").eq("owner_id", userId),
        context.supabase.from("staff_members").select("id, company_id").eq("user_id", userId),
      ]);
    if (ownerError || staffError) throw ownerError ?? staffError;
    const companies = [
      ...(ownedCompanies ?? []).map((company) => company.id),
      ...(memberships ?? []).map((membership) => membership.company_id),
    ];
    const { data: booking, error: bookingError } = companies.length ? await supabaseAdmin
      .from("bookings")
      .select("id, company_id, staff_id, status")
      .eq("id", data.bookingId)
      .in("company_id", companies)
      .maybeSingle() : { data: null, error: null };
    if (bookingError) throw bookingError;
    if (!booking) {
      throw new WorkspaceError({
        klass: "not_found",
        endpoint: BOOKING_HISTORY_ENDPOINT,
        retryable: false,
        message: "That booking could not be found.",
      });
    }
    const companyId = booking.company_id as string;
    const bookingStatus =
      typeof booking.status === "string" ? (booking.status as string) : null;

    const [{ data: owned }, { data: staffRow }] = await Promise.all([
      context.supabase
        .from("companies")
        .select("id")
        .eq("id", companyId)
        .eq("owner_id", userId)
        .maybeSingle(),
      context.supabase
        .from("staff_members")
        .select("id, display_name")
        .eq("company_id", companyId)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    if (!owned && !staffRow) {
      logWorkspaceFailure({
        endpoint: BOOKING_HISTORY_ENDPOINT,
        klass: "permission",
        latencyMs: Date.now() - startedAt,
        detail: "booking history denied",
      });
      throw new WorkspaceError({
        klass: "permission",
        endpoint: BOOKING_HISTORY_ENDPOINT,
        retryable: false,
        message: "You cannot view this booking.",
      });
    }

    const mayReadReminders = Boolean(owned || staffRow?.id === booking.staff_id);
    const [{ data: events }, { data: reminders }, { data: company }] = await Promise.all([
      supabaseAdmin
        .from("booking_lifecycle_events")
        .select("id, previous_status, next_status, previous_version, next_version, created_at, actor_id")
        .eq("booking_id", data.bookingId)
        .order("created_at", { ascending: true })
        .limit(20),
      mayReadReminders ? supabaseAdmin
        .from("reminders")
        .select("id, channel, wave_key, status, scheduled_at, sent_at, error, provider")
        .eq("booking_id", data.bookingId)
        .order("scheduled_at", { ascending: true })
        .limit(20) : Promise.resolve({ data: [] }),
      supabaseAdmin
        .from("companies")
        .select("owner_id")
        .eq("id", companyId)
        .maybeSingle(),
    ]);

    const staffNames = new Map<string, string>();
    const actorIds = (Array.isArray(events) ? events : [])
      .map((event) => String((event as Record<string, unknown>).actor_id ?? ""))
      .filter(Boolean);
    if (actorIds.length > 0) {
      const { data: actors } = await supabaseAdmin
        .from("staff_members")
        .select("user_id, display_name")
        .eq("company_id", companyId)
        .in("user_id", actorIds);
      for (const actor of Array.isArray(actors) ? actors : []) {
        const record = actor as Record<string, unknown>;
        if (typeof record.user_id === "string" && typeof record.display_name === "string") {
          staffNames.set(record.user_id, record.display_name);
        }
      }
    }
    const ownerId =
      company && typeof (company as Record<string, unknown>).owner_id === "string"
        ? ((company as Record<string, unknown>).owner_id as string)
        : null;

    const historyEvents: BookingHistoryEntry[] = (Array.isArray(events) ? events : []).map(
      (event) => {
        const record = event as Record<string, unknown>;
        const actorId = String(record.actor_id ?? "");
        const actorKind: BookingHistoryEntry["actorKind"] =
          ownerId !== null && actorId === ownerId
            ? "owner"
            : staffNames.has(actorId)
              ? "staff"
              : "other";
        return {
          id: String(record.id ?? ""),
          previousStatus: String(record.previous_status ?? ""),
          nextStatus: String(record.next_status ?? ""),
          previousVersion:
            typeof record.previous_version === "number" ? record.previous_version : 0,
          nextVersion:
            typeof record.next_version === "number" ? record.next_version : 0,
          createdAt: String(record.created_at ?? ""),
          actorKind,
          actorLabel:
            actorKind === "owner"
              ? "Owner"
              : actorKind === "staff"
                ? (staffNames.get(actorId) ?? "Staff member")
                : "System",
        };
      },
    );
    const historyReminders: BookingReminderEntry[] = (
      Array.isArray(reminders) ? reminders : []
    )
      // Pending reminders were never cleared when a booking was
      // cancelled, so a cancelled booking still carries pending rows.
      // They are not pending work — never surface them as such.
      .filter(
        (reminder) =>
          bookingStatus !== "cancelled" ||
          String((reminder as Record<string, unknown>).status ?? "") !== "pending",
      )
      .map((reminder) => {
      const record = reminder as Record<string, unknown>;
      return {
        id: String(record.id ?? ""),
        channel: String(record.channel ?? ""),
        waveKey: String(record.wave_key ?? ""),
        status: String(record.status ?? ""),
        scheduledAt: String(record.scheduled_at ?? ""),
        sentAt: typeof record.sent_at === "string" ? record.sent_at : null,
        error: null,
        provider: typeof record.provider === "string" ? record.provider : null,
      };
    });

    return {
      bookingId: data.bookingId,
      events: historyEvents,
      reminders: historyReminders,
    };
  });
