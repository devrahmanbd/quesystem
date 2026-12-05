/**
 * QUE Step 3 — Today schedule server composition (shared by the owner and
 * staff schedule endpoints).
 *
 * One composer, two doorways: getTodaySchedule (owner, whole business) and
 * getStaffTodaySchedule (staff, own lane only) both compose through here,
 * so the schedule can never drift between roles. The composer only reads
 * what the caller is allowed to see — the endpoint files own company
 * resolution, rate limiting, and the customer-name decision (staff rows
 * arrive identity-free).
 *
 * Capacity rule: a service is eligible for a staff member when its
 * assigned list is empty (unassigned — any staff can take it) or contains
 * that staff member. Free intervals are the union of queryAuthoritativeSlots
 * across the staff member's eligible active services, merged. The authority
 * is the only source of slots; nothing is invented.
 *
 * @module src/lib/today-schedule.server
 */

import {
  WorkspaceError,
  classifySupabaseError,
  logWorkspaceFailure,
  resilientWorkspaceCall,
} from "./workspace-error.server";
import { recordWorkspaceDiagnostic } from "./workspace-diagnostics.server";
import {
  companyDayBoundsForDate,
  companyLocalDateString,
  waitlistWindowTouchesDay,
} from "./decision-deck";
import { queryAuthoritativeSlots } from "./availability-authority.server";
import {
  aggregateReleasedBlocks,
  blockFromRow,
  deriveDayRange,
  deriveWorkline,
  dropRefilledReleasedBlocks,
  eligibleServicesForStaff,
  markConflicts,
  mergeWindows,
  minutesInTimezone,
  scheduleCustomerNameForRow,
  timeOfDayToMinutes,
  weekdayOfDayString,
  SCHEDULE_MAX_SLOT_QUERIES,
  type ScheduleBlock,
  type ScheduleFeed,
  type ScheduleLane,
  type ScheduleNextUpcoming,
  type ScheduleNextWorkingDay,
  type ScheduleTimeWindow,
} from "./today-schedule";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface ComposeScheduleOptions {
  companyId: string;
  companyName: string | null;
  companySlug: string | null;
  companyTimezone: string | null;
  viewedDay: string;
  /** When set, only these staff members are composed (staff view). */
  staffIds?: string[] | null;
  /**
   * Owner rows carry customer names; a staff feed carries a name only for
   * rows assigned to the viewer (D7). includeCustomerNames is the owner
   * blanket; viewerStaffId is the per-row staff rule.
   */
  includeCustomerNames: boolean;
  /**
   * D7 — the viewing staff member's id. When set, a row's customer name
   * is included only when the row's staff assignment is this viewer.
   * Omitted for the owner feed (includeCustomerNames governs there).
   */
  viewerStaffId?: string | null;
  endpoint: string;
}

interface ServiceRow {
  id: string;
  name: string | null;
  duration_minutes: number | null;
  buffer_before_min: number | null;
  buffer_after_min: number | null;
  assignment_mode: string | null;
  assigned_staff_ids: string[] | null;
  sort_order: number | null;
}

interface StaffRow {
  id: string;
  display_name: string | null;
  sort_order: number | null;
}

function asRecord(row: unknown): Record<string, unknown> {
  return (row ?? {}) as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

export async function composeTodaySchedule(
  supabase: SupabaseClient<Database>,
  options: ComposeScheduleOptions,
): Promise<ScheduleFeed> {
  const { endpoint } = options;
  const startedAt = Date.now();
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const timezone = options.companyTimezone;
  const todayString = companyLocalDateString(timezone, now);
  const viewedDay = options.viewedDay;
  const day = companyDayBoundsForDate(timezone, viewedDay);
  const isToday = viewedDay === todayString;
  const isPastDay = viewedDay < todayString;
  const weekday = weekdayOfDayString(viewedDay);

  const fail = (detail: string, raw: unknown) => {
    const klass = raw instanceof WorkspaceError ? raw.klass : classifySupabaseError(raw);
    logWorkspaceFailure({ endpoint, klass, latencyMs: Date.now() - startedAt, detail });
  };

  // 1. Bookings for the viewed day, every status — the schedule shows the
  //    whole day, including cancelled (released) and finished work.
  let bookingRows: Record<string, unknown>[] = [];
  let sheetFailed = false;
  try {
    bookingRows = await resilientWorkspaceCall(
      endpoint,
      async () => {
        let query = supabase
          .from("bookings")
          .select(
            "id, customer_name, scheduled_at, status, operation_version, staff_id, assigned_staff_ids, service_id, confirm_deadline, updated_at, cancel_reason, cancelled_at, service:services(name, duration_minutes, buffer_before_min, buffer_after_min), staff:staff_members(display_name)",
          )
          .eq("company_id", options.companyId)
          .gte("scheduled_at", day.startIso)
          .lt("scheduled_at", day.endIso)
          .order("scheduled_at", { ascending: true })
          .limit(200);
        if (options.viewerStaffId != null) {
          // Staff self view: the complete assignment model — the
          // viewer's primaries AND the bookings they serve as a
          // secondary assignee. The staffIds lane filter alone
          // (primary only) silently dropped secondary assignments.
          query = query.or(
            `staff_id.eq.${options.viewerStaffId},assigned_staff_ids.cs.{${options.viewerStaffId}}`,
          );
        } else if (options.staffIds && options.staffIds.length > 0) {
          query = query.in("staff_id", options.staffIds);
        }
        const { data, error } = await query;
        if (error) throw error;
        return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      },
      { maxAttempts: 2 },
    );
  } catch (raw) {
    sheetFailed = true;
    fail("schedule bookings degraded", raw);
  }

  // 2. Staff, services, availability, overrides, time off, waitlist, and
  //    the has-any-bookings flag — each partial on its own, never fatal.
  let staffRows: StaffRow[] = [];
  let serviceRows: ServiceRow[] = [];
  let availabilityRows: Record<string, unknown>[] = [];
  let overrideRows: Record<string, unknown>[] = [];
  let timeOffRows: Record<string, unknown>[] = [];
  let waitingRows: Record<string, unknown>[] = [];
  let hasAnyBookings = false;
  let secondaryPartial = false;

  const staffIds = options.staffIds ?? null;
  try {
    const [staffResult, serviceResult, overrideResult, waitlistResult, anyResult] =
      await Promise.all([
        resilientWorkspaceCall(
          endpoint,
          async () => {
            let query = supabase
              .from("staff_members")
              .select("id, display_name, sort_order")
              .eq("company_id", options.companyId)
              .order("sort_order");
            if (staffIds && staffIds.length > 0) query = query.in("id", staffIds);
            const { data, error } = await query.limit(50);
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule staff degraded", raw);
          return [];
        }),
        resilientWorkspaceCall(
          endpoint,
          async () => {
            const { data, error } = await supabase
              .from("services")
              .select(
                "id, name, duration_minutes, buffer_before_min, buffer_after_min, assignment_mode, assigned_staff_ids, sort_order",
              )
              .eq("company_id", options.companyId)
              .eq("is_active", true)
              .order("sort_order")
              .limit(100);
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule services degraded", raw);
          return [];
        }),
        resilientWorkspaceCall(
          endpoint,
          async () => {
            let query = supabase
              .from("staff_hour_overrides")
              .select("staff_id, is_closed, start_time, end_time")
              .eq("company_id", options.companyId)
              .eq("override_date", viewedDay);
            if (staffIds && staffIds.length > 0) query = query.in("staff_id", staffIds);
            const { data, error } = await query.limit(100);
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule overrides degraded", raw);
          return [];
        }),
        resilientWorkspaceCall(
          endpoint,
          async () => {
            const query = supabase
              .from("waitlist")
              .select(
                "id, customer_name, service_id, staff_id, preferred_from, preferred_to, created_at",
              )
              .eq("company_id", options.companyId)
              .eq("status", "waiting")
              .order("created_at", { ascending: true })
              .limit(20);
            const { data, error } = await query;
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule waitlist degraded", raw);
          return [];
        }),
        resilientWorkspaceCall(
          endpoint,
          async () => {
            const { count, error } = await supabase
              .from("bookings")
              .select("id", { count: "exact", head: true })
              .eq("company_id", options.companyId)
              .limit(1);
            if (error) throw error;
            return (count ?? 0) > 0;
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule has-bookings degraded", raw);
          return false;
        }),
      ]);
    staffRows = staffResult as StaffRow[];
    serviceRows = serviceResult as ServiceRow[];
    overrideRows = overrideResult as Record<string, unknown>[];
    waitingRows = waitlistResult as Record<string, unknown>[];
    hasAnyBookings = anyResult as boolean;

    // Phase B — availability and time off carry no company column, so
    // they are scoped by the staff ids of THIS company. The staff list
    // is the tenant boundary; an unfiltered read must never happen.
    const knownStaffIds = staffRows.map((row) => row.id);
    if (knownStaffIds.length > 0 && weekday !== null) {
      const [availabilityResult, timeOffResult] = await Promise.all([
        resilientWorkspaceCall(
          endpoint,
          async () => {
            const { data, error } = await supabase
              .from("staff_availability")
              .select("staff_id, start_time, end_time")
              .in("staff_id", knownStaffIds)
              .eq("weekday", weekday)
              .limit(200);
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule availability degraded", raw);
          return [];
        }),
        resilientWorkspaceCall(
          endpoint,
          async () => {
            const { data, error } = await supabase
              .from("staff_time_off")
              .select("staff_id, starts_at, ends_at")
              .in("staff_id", knownStaffIds)
              .lt("starts_at", day.endIso)
              .gt("ends_at", day.startIso)
              .limit(100);
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          },
          { maxAttempts: 2 },
        ).catch((raw) => {
          secondaryPartial = true;
          fail("schedule time-off degraded", raw);
          return [];
        }),
      ]);
      availabilityRows = availabilityResult as Record<string, unknown>[];
      timeOffRows = timeOffResult as Record<string, unknown>[];
    }
  } catch (raw) {
    secondaryPartial = true;
    fail("schedule secondary reads degraded", raw);
  }

  // P8: a capped secondary read returning exactly its limit may have
  // silently dropped rows — flag the feed the way capacityPartial
  // already flags the 16-combo cap. Exactly-at-limit may genuinely hold
  // exactly that many rows; the flag means "may be truncated". Staff
  // past 50 fall into the "Unassigned" lane and services past 100 get
  // no capacity, so a set flag means lanes or capacity may be
  // misattributed, not merely short. (The waitlist 20-row window is
  // not flagged here — the deck's P9 count covers the waitlist total.)
  const secondaryTruncated =
    bookingRows.length === 200 ||
    staffRows.length === 50 ||
    serviceRows.length === 100 ||
    overrideRows.length === 100 ||
    availabilityRows.length === 200 ||
    timeOffRows.length === 100;

  // 3. Failed reminders for the viewed day's bookings — the AT RISK source
  //    for message failure. Needs the booking ids first.
  let reminderFailures: {
    id: string;
    bookingId: string;
    channel: string;
    waveKey: string;
    error: string | null;
  }[] = [];
  const canSeeCustomer = (record: Record<string, unknown>) =>
    options.includeCustomerNames ||
    (options.viewerStaffId != null && options.viewerStaffId === record.staff_id) ||
    (options.viewerStaffId != null &&
      Array.isArray(record.assigned_staff_ids) &&
      (record.assigned_staff_ids as unknown[]).includes(options.viewerStaffId));
  const bookingIds = bookingRows
    .filter((row) => canSeeCustomer(asRecord(row)))
    .map((row) => String(asRecord(row).id ?? ""))
    .filter(Boolean);
  if (bookingIds.length > 0) {
    try {
      reminderFailures = await resilientWorkspaceCall(
        endpoint,
        async () => {
          const { data, error } = await supabase
            .from("reminders")
            .select("id, booking_id, channel, wave_key, status, scheduled_at, sent_at, error")
            .in("booking_id", bookingIds)
            .eq("status", "failed")
            .order("scheduled_at", { ascending: true })
            .limit(20);
          if (error) throw error;
          return (Array.isArray(data) ? data : []).map((row) => {
            const record = asRecord(row);
            return {
              id: String(record.id ?? ""),
              bookingId: String(record.booking_id ?? ""),
              channel: String(record.channel ?? ""),
              waveKey: String(record.wave_key ?? ""),
              error: asString(record.error),
            };
          });
        },
        { maxAttempts: 2 },
      );
    } catch (raw) {
      secondaryPartial = true;
      fail("schedule reminder failures degraded", raw);
    }
  }

  // 3b. Empty-day context (D4). Next upcoming booking: the earliest
  //    pending/confirmed booking at or after now, any day. Next working
  //    day: the first day after the viewed day, within 14 days, on which
  //    any in-scope staff member has working hours (availability row, or
  //    a non-closed override). Both degrade to null on failure — the empty
  //    day shows less, never invented context.
  let nextUpcoming: ScheduleNextUpcoming | null = null;
  let nextWorkingDay: ScheduleNextWorkingDay | null = null;
  try {
    const nextRow = await resilientWorkspaceCall(
      endpoint,
      async () => {
        let query = supabase
          .from("bookings")
          .select(
            "id, customer_name, scheduled_at, status, staff_id, assigned_staff_ids, service:services(name), staff:staff_members(display_name)",
          )
          .eq("company_id", options.companyId)
          .in("status", ["pending", "confirmed"])
          .gte("scheduled_at", nowIso)
          .order("scheduled_at", { ascending: true })
          .limit(1);
        if (options.viewerStaffId != null) {
          query = query.or(
            `staff_id.eq.${options.viewerStaffId},assigned_staff_ids.cs.{${options.viewerStaffId}}`,
          );
        } else if (staffIds && staffIds.length > 0) query = query.in("staff_id", staffIds);
        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        return data as Record<string, unknown> | null;
      },
      { maxAttempts: 2 },
    );
    if (nextRow) {
      const record = asRecord(nextRow);
      const service = asRecord(record.service);
      const staff = asRecord(record.staff);
      const scheduledAt = asString(record.scheduled_at);
      const status = asString(record.status);
      if (scheduledAt && (status === "pending" || status === "confirmed")) {
        nextUpcoming = {
          id: String(record.id ?? ""),
          scheduledAt,
          customerName: scheduleCustomerNameForRow({
            includeCustomerNames: options.includeCustomerNames,
            viewerStaffId: options.viewerStaffId,
            rowStaffId: asString(record.staff_id),
            rowAssignedStaffIds: Array.isArray(record.assigned_staff_ids)
              ? (record.assigned_staff_ids as string[])
              : null,
            customerName: asString(record.customer_name),
          }),
          serviceName: asString(service.name),
          staffDisplayName: asString(staff.display_name),
          status,
        };
      }
    }
  } catch (raw) {
    secondaryPartial = true;
    fail("schedule next upcoming degraded", raw);
  }
  try {
    const knownStaffIds = staffRows.map((row) => row.id);
    if (knownStaffIds.length > 0) {
      const addDays = (dateString: string, days: number): string | null => {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
        if (!match) return null;
        const ms =
          Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) + days * 86_400_000;
        if (!Number.isFinite(ms)) return null;
        return new Date(ms).toISOString().slice(0, 10);
      };
      const windowEnd = addDays(viewedDay, 14);
      if (windowEnd !== null) {
        const [lookaheadAvailability, lookaheadOverrides] = await Promise.all([
          resilientWorkspaceCall(
            endpoint,
            async () => {
              const { data, error } = await supabase
                .from("staff_availability")
                .select("staff_id, weekday, start_time, end_time")
                .in("staff_id", knownStaffIds)
                .limit(500);
              if (error) throw error;
              return Array.isArray(data) ? data : [];
            },
            { maxAttempts: 2 },
          ),
          resilientWorkspaceCall(
            endpoint,
            async () => {
              let query = supabase
                .from("staff_hour_overrides")
                .select("staff_id, override_date, is_closed, start_time, end_time")
                .eq("company_id", options.companyId)
                .gt("override_date", viewedDay)
                .lte("override_date", windowEnd);
              if (staffIds && staffIds.length > 0) query = query.in("staff_id", staffIds);
              const { data, error } = await query.limit(200);
              if (error) throw error;
              return Array.isArray(data) ? data : [];
            },
            { maxAttempts: 2 },
          ),
        ]);
        const availabilityByStaff = new Map<
          string,
          { weekday: number; startMinutes: number | null; endMinutes: number | null }[]
        >();
        for (const row of lookaheadAvailability as Record<string, unknown>[]) {
          const record = asRecord(row);
          const id = String(record.staff_id ?? "");
          if (!id) continue;
          const list = availabilityByStaff.get(id) ?? [];
          list.push({
            weekday: typeof record.weekday === "number" ? record.weekday : -1,
            startMinutes: timeOfDayToMinutes(asString(record.start_time)),
            endMinutes: timeOfDayToMinutes(asString(record.end_time)),
          });
          availabilityByStaff.set(id, list);
        }
        const overrideByStaffDay = new Map<string, Record<string, unknown>>();
        for (const row of lookaheadOverrides as Record<string, unknown>[]) {
          const record = asRecord(row);
          overrideByStaffDay.set(
            `${String(record.staff_id ?? "")}|${String(record.override_date ?? "")}`,
            record,
          );
        }
        for (let offset = 1; offset <= 14; offset += 1) {
          const candidate = addDays(viewedDay, offset);
          if (candidate === null) break;
          const candidateWeekday = weekdayOfDayString(candidate);
          if (candidateWeekday === null) continue;
          const working: ScheduleNextWorkingDay["staff"] = [];
          for (const staff of staffRows) {
            const override = overrideByStaffDay.get(`${staff.id}|${candidate}`);
            if (override) {
              const closed =
                override.is_closed === true ||
                asString(override.start_time) === null ||
                asString(override.end_time) === null;
              if (closed) continue;
              const start = timeOfDayToMinutes(asString(override.start_time));
              const end = timeOfDayToMinutes(asString(override.end_time));
              if (start !== null && end !== null && end > start) {
                working.push({
                  staffDisplayName: staff.display_name ?? "Staff member",
                  startMinutes: start,
                  endMinutes: end,
                });
              }
              continue;
            }
            for (const window of availabilityByStaff.get(staff.id) ?? []) {
              if (
                window.weekday === candidateWeekday &&
                window.startMinutes !== null &&
                window.endMinutes !== null &&
                window.endMinutes > window.startMinutes
              ) {
                working.push({
                  staffDisplayName: staff.display_name ?? "Staff member",
                  startMinutes: window.startMinutes,
                  endMinutes: window.endMinutes,
                });
              }
            }
          }
          if (working.length > 0) {
            nextWorkingDay = { date: candidate, staff: working };
            break;
          }
        }
      }
    }
  } catch (raw) {
    secondaryPartial = true;
    fail("schedule next working day degraded", raw);
  }

  // 4. Shape blocks from the booking rows.
  const tz = day.timezone;
  const blocks: ScheduleBlock[] = [];
  for (const row of bookingRows) {
    const record = asRecord(row);
    const service = asRecord(record.service);
    const staff = asRecord(record.staff);
    const block = blockFromRow(
      {
        id: String(record.id ?? ""),
        customerName: scheduleCustomerNameForRow({
          includeCustomerNames: options.includeCustomerNames,
          viewerStaffId: options.viewerStaffId,
          rowStaffId: asString(record.staff_id),
          rowAssignedStaffIds: Array.isArray(record.assigned_staff_ids)
            ? (record.assigned_staff_ids as string[])
            : null,
          customerName: asString(record.customer_name),
        }),
        scheduledAt: asString(record.scheduled_at) ?? "",
        status: (asString(record.status) ?? "confirmed") as ScheduleBlock["status"],
        operationVersion: canSeeCustomer(record) ? asNumber(record.operation_version) : null,
        serviceName: asString(service.name),
        durationMinutes: asNumber(service.duration_minutes),
        staffDisplayName: asString(staff.display_name),
        serviceId: asString(record.service_id),
        staffId: asString(record.staff_id),
        bufferBeforeMin: asNumber(service.buffer_before_min),
        bufferAfterMin: asNumber(service.buffer_after_min),
        confirmDeadline: asString(record.confirm_deadline),
        updatedAt: asString(record.updated_at),
        cancelReason: canSeeCustomer(record) ? asString(record.cancel_reason) : null,
        cancelledAt: asString(record.cancelled_at),
      },
      tz,
      nowMs,
    );
    if (block) blocks.push(block);
  }
  // Released blocks that share one slot aggregate into a single block
  // (same staff, window, service) — the slot renders once, with the
  // count, and the drill-down lists every cancellation behind it.
  const conflicted = aggregateReleasedBlocks(dropRefilledReleasedBlocks(markConflicts(blocks)));

  // 5. Waitlist eligibility for released blocks.
  const waiting = waitingRows
    .map((row) => {
      const record = asRecord(row);
      const name = asString(record.customer_name);
      return {
        id: String(record.id ?? ""),
        // A nameless waiter still waits: the entry counts toward
        // eligibility with the neutral "Customer booking" label (the same
        // server-side fallback as the deck and the staff queue), never
        // dropped for lacking a name.
        customerName: name && name.length > 0 ? name : "Customer booking",
        serviceId: asString(record.service_id),
        staffId: asString(record.staff_id),
        preferredFrom: asString(record.preferred_from),
        preferredTo: asString(record.preferred_to),
      };
    })
    .filter((entry) => entry.id.length > 0)
    // Staff view: an entry preferring another staff member is not this
    // lane's recovery work; an entry with no staff preference counts.
    .filter(
      (entry) => staffIds === null || entry.staffId === null || staffIds.includes(entry.staffId),
    )
    .filter((entry) => waitlistWindowTouchesDay(entry.preferredFrom, entry.preferredTo, day))
    // D7: waitlist names are never rendered — only counts reach the UI —
    // but the feed still carries them, so a non-own entry's name is
    // masked here, after the validity and lane filters, so counts are
    // unaffected. A no-preference entry has no assigned appointment, so
    // it is masked for a staff viewer too.
    .map((entry) => ({
      ...entry,
      customerName:
        scheduleCustomerNameForRow({
          includeCustomerNames: options.includeCustomerNames,
          viewerStaffId: options.viewerStaffId,
          rowStaffId: entry.staffId,
          customerName: entry.customerName,
        }) ?? "",
    }));
  const releasedBlocks = conflicted
    .filter((block) => block.isReleased)
    .map((block) => ({
      ...block,
      waitlistEligible: waiting.some(
        (entry) =>
          (entry.serviceId === null || entry.serviceId === block.serviceId) &&
          (entry.staffId === null || entry.staffId === block.staffId),
      ),
    }));
  const releasedById = new Map(releasedBlocks.map((block) => [block.id, block]));
  const finalBlocks = conflicted.map((block) => releasedById.get(block.id) ?? block);

  // 6. Capacity: authority slots per (eligible service, staff), today and
  //    future days only. Past days carry no capacity by construction.
  let capacityPartial = false;
  const freeByStaff = new Map<string, ScheduleTimeWindow[]>();
  if (!isPastDay) {
    const combos: { staffId: string; service: ServiceRow }[] = [];
    for (const staff of staffRows) {
      for (const service of eligibleServicesForStaff(serviceRows, staff.id)) {
        combos.push({ staffId: staff.id, service });
      }
    }
    if (combos.length > SCHEDULE_MAX_SLOT_QUERIES) {
      capacityPartial = true;
    }
    const runnable = combos.slice(0, SCHEDULE_MAX_SLOT_QUERIES);
    await Promise.all(
      runnable.map(async ({ staffId, service }) => {
        try {
          const envelope = await queryAuthoritativeSlots(supabase, {
            companyId: options.companyId,
            serviceId: service.id,
            staffId,
            date: viewedDay,
          });
          const duration =
            typeof service.duration_minutes === "number" ? service.duration_minutes : 30;
          const intervals: ScheduleTimeWindow[] = [];
          for (const startAt of envelope.slots) {
            const startMinutes = minutesInTimezone(startAt, tz);
            if (startMinutes === null) continue;
            intervals.push({
              startMinutes,
              endMinutes: startMinutes + duration,
            });
          }
          const existing = freeByStaff.get(staffId) ?? [];
          freeByStaff.set(staffId, mergeWindows([...existing, ...intervals]));
        } catch (raw) {
          capacityPartial = true;
          fail("schedule capacity degraded", raw);
        }
      }),
    );
  }

  // 7. Lanes.
  const dayStartMs = Date.parse(day.startIso);
  const minutesSinceDayStart = (iso: string | null): number | null => {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms) || !Number.isFinite(dayStartMs)) return null;
    return Math.max(0, Math.min(24 * 60, Math.round((ms - dayStartMs) / 60_000)));
  };
  const lanes: ScheduleLane[] = [];
  for (const staff of staffRows) {
    const staffBlocks = finalBlocks.filter((block) => block.staffId === staff.id);
    const override = overrideRows.find((row) => String(asRecord(row).staff_id ?? "") === staff.id);
    const overrideRecord = override ? asRecord(override) : null;
    const closedByOverride =
      overrideRecord !== null &&
      (overrideRecord.is_closed === true ||
        asString(overrideRecord.start_time) === null ||
        asString(overrideRecord.end_time) === null);
    let workingWindows: ScheduleTimeWindow[] = [];
    if (overrideRecord !== null && !closedByOverride) {
      const start = timeOfDayToMinutes(asString(overrideRecord.start_time));
      const end = timeOfDayToMinutes(asString(overrideRecord.end_time));
      if (start !== null && end !== null && end > start) {
        workingWindows = [{ startMinutes: start, endMinutes: end }];
      }
    } else if (overrideRecord === null) {
      workingWindows = availabilityRows
        .filter((row) => String(asRecord(row).staff_id ?? "") === staff.id)
        .map((row) => {
          const record = asRecord(row);
          return {
            startMinutes: timeOfDayToMinutes(asString(record.start_time)),
            endMinutes: timeOfDayToMinutes(asString(record.end_time)),
          };
        })
        .filter(
          (window): window is ScheduleTimeWindow =>
            window.startMinutes !== null &&
            window.endMinutes !== null &&
            window.endMinutes > window.startMinutes,
        ) as ScheduleTimeWindow[];
    }
    const timeOffSpans: ScheduleTimeWindow[] = timeOffRows
      .filter((row) => String(asRecord(row).staff_id ?? "") === staff.id)
      .map((row) => {
        const record = asRecord(row);
        const start = minutesSinceDayStart(asString(record.starts_at));
        const end = minutesSinceDayStart(asString(record.ends_at));
        if (start === null || end === null || end <= start) return null;
        return { startMinutes: start, endMinutes: end };
      })
      .filter((span): span is ScheduleTimeWindow => span !== null);
    const freeIntervals = freeByStaff.get(staff.id) ?? [];
    const hasWork = workingWindows.length > 0 || staffBlocks.length > 0 || freeIntervals.length > 0;
    if (!hasWork && !closedByOverride) continue;
    lanes.push({
      staffId: staff.id,
      staffDisplayName: staff.display_name ?? "Staff member",
      workingWindows,
      timeOffSpans,
      closedByOverride,
      capacityState: isPastDay
        ? "past-day"
        : capacityPartial
          ? "partial"
          : workingWindows.length === 0
            ? "none-configured"
            : "available",
      freeIntervals,
      blocks: staffBlocks,
    });
  }
  // Bookings whose staff row is missing (deleted staff) still belong on the
  // day: render them under an unassigned lane instead of dropping them.
  const laneStaffIds = new Set(lanes.map((lane) => lane.staffId));
  const orphanBlocks = finalBlocks.filter(
    (block) => block.staffId === null || !laneStaffIds.has(block.staffId),
  );
  if (orphanBlocks.length > 0) {
    lanes.push({
      staffId: "unassigned",
      staffDisplayName: "Unassigned",
      workingWindows: [],
      timeOffSpans: [],
      closedByOverride: false,
      capacityState: isPastDay ? "past-day" : "none-configured",
      freeIntervals: [],
      blocks: orphanBlocks,
    });
  }

  // 8. Day range + Workline from the same rows.
  const allWindows = lanes.flatMap((lane) => lane.workingWindows);
  const range = deriveDayRange(allWindows, finalBlocks);
  const workline = deriveWorkline({
    blocks: finalBlocks,
    releasedBlocks,
    waiting: waiting.map((entry) => ({
      id: entry.id,
      customerName: entry.customerName,
      preferredFrom: entry.preferredFrom,
      preferredTo: entry.preferredTo,
    })),
    reminderFailures,
    nowMs,
    isToday,
    isPastDay,
    timezone: tz,
    // D7: a staff feed shows names only for the viewer's own rows, so the
    // workline may use the per-row names the composer already resolved;
    // an owner feed shows every name.
    showCustomerNames: options.includeCustomerNames || options.viewerStaffId != null,
  });

  recordWorkspaceDiagnostic({
    endpoint,
    klass: "transient",
    latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
    source: "today-schedule",
  });

  return {
    companyName: options.companyName,
    companySlug: options.companySlug,
    companyTimezone: options.companyTimezone,
    viewedDay,
    isToday,
    isPastDay,
    rangeStartMinutes: range.startMinutes,
    rangeEndMinutes: range.endMinutes,
    rangeSource: range.source,
    lanes,
    releasedBlocks,
    nextUpcoming,
    nextWorkingDay,
    hasAnyBookings,
    nowIso,
    workline,
    partial: secondaryPartial || capacityPartial || secondaryTruncated || sheetFailed,
    capacityPartial,
    secondaryTruncated,
    sheetFailed,
    fetchedAt: new Date().toISOString(),
  };
}
