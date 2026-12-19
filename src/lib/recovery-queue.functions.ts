/**
 * Quiet Momentum dashboard reminder: Recovery is a governed operational queue,
 * not an automation console. This reader keeps customer-adjacent task content
 * behind the same owner-only server authority as booking operations.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  FOLLOWUP_TASK_KINDS,
  type FollowUpTaskKind,
  type FollowUpTaskStatus,
} from "@/lib/followup-tasks";
import { resolveBookingOperationsCompanyId } from "@/lib/booking-operations.functions";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { resilientWorkspaceCall, WorkspaceError } from "@/lib/workspace-error.server";

export const RECOVERY_QUEUE_ENDPOINT = "getRecoveryQueue";
export const RECOVERY_QUEUE_LIMIT = 50;
/** Server fetch cap before scoping; counts are exact below this and the
 *  snapshot flags truncation at/above it instead of claiming exactness. */
export const RECOVERY_QUEUE_FETCH_LIMIT = 500;
const ACTIVE_RECOVERY_STATUSES: readonly FollowUpTaskStatus[] = ["open", "in_progress"];

export type RecoveryTaskStatus = (typeof ACTIVE_RECOVERY_STATUSES)[number];

export interface RecoveryQueueTask {
  id: string;
  kind: FollowUpTaskKind;
  title: string;
  description: string | null;
  priority: 0 | 1 | 2 | 3;
  status: RecoveryTaskStatus;
  dueAt: string | null;
  createdAt: string;
  /** Staff/location association derived from the referenced booking;
   *  null when the task has no referenced booking. */
  staffId: string | null;
  locationId: string | null;
}

export interface RecoverySlotMatch {
  bookingId: string;
  serviceName: string | null;
  staffName: string | null;
  scheduledAt: string;
  status: "open" | "offered";
  /** Eligible waiting entries for this slot (service/staff/time window),
   *  counted inside list_released_slots_for_recovery — never estimated. */
  waitingCount: number;
  offeredCustomerName: string | null;
}

export interface RecoveryQueueSnapshot {
  tasks: RecoveryQueueTask[];
  openCount: number;
  urgentCount: number;
  overdueCount: number;
  /** Released slots with real eligible waitlist matches; empty unless
   *  includeSlotMatches was requested. */
  slotMatches: RecoverySlotMatch[];
  /** Released slots (within board read) having at least one eligible
   *  waitlist match, or already offered. */
  slotsWithEligibleMatches: number;
  /** True when the task fetch hit its cap; counts may be incomplete. */
  truncated: boolean;
  fetchedAt: string;
}

export interface RecoveryQueueInput {
  staffId?: string;
  locationId?: string;
  /** ISO instants bounding task created_at. */
  createdFrom?: string;
  createdTo?: string;
  includeSlotMatches?: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseRecoveryQueueInput(input: unknown): RecoveryQueueInput {
  if (input === undefined || input === null) return {};
  if (typeof input !== "object") throw new Error("Invalid recovery queue request.");
  const raw = input as Record<string, unknown>;
  const parsed: RecoveryQueueInput = {};
  for (const field of ["staffId", "locationId"] as const) {
    const value = raw[field];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "string" || !UUID_RE.test(value)) {
      throw new Error(`Invalid ${field}.`);
    }
    parsed[field] = value;
  }
  for (const field of ["createdFrom", "createdTo"] as const) {
    const value = raw[field];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
      throw new Error(`Invalid ${field}.`);
    }
    parsed[field] = value;
  }
  parsed.includeSlotMatches = raw.includeSlotMatches === true;
  return parsed;
}

function isFollowUpTaskKind(value: unknown): value is FollowUpTaskKind {
  return typeof value === "string" && FOLLOWUP_TASK_KINDS.includes(value as FollowUpTaskKind);
}

function isRecoveryTaskStatus(value: unknown): value is RecoveryTaskStatus {
  return (
    typeof value === "string" && ACTIVE_RECOVERY_STATUSES.includes(value as RecoveryTaskStatus)
  );
}

function isPriority(value: unknown): value is 0 | 1 | 2 | 3 {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3;
}

/**
 * Owner-authorized recovery worklist reader. Mutations live in
 * recovery-actions.functions.ts behind protected, audited RPCs
 * (20261215160000); this reader itself stays side-effect free. Rescheduling,
 * delivery dispatch, voice calling, and replay remain unavailable. Direct
 * route navigation cannot bypass this function.
 */
export const getRecoveryQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(parseRecoveryQueueInput)
  .handler(async ({ data, context }): Promise<RecoveryQueueSnapshot> => {
    const request = getRequest();
    const rate = await checkWorkspaceBucket(request, "workspace.recovery", context.userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      throw new WorkspaceError({
        klass: "quota",
        endpoint: RECOVERY_QUEUE_ENDPOINT,
        retryable: true,
        message: "The recovery queue is limited. Please wait a moment.",
      });
    }

    const supabase = context.supabase;
    const companyId = await resolveBookingOperationsCompanyId(supabase, context.userId);
    if (!companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: RECOVERY_QUEUE_ENDPOINT,
        retryable: false,
        message: "Recovery queue access is not available for this role.",
        internal: { httpStatus: 403 },
      });
    }

    const rows = await resilientWorkspaceCall(
      RECOVERY_QUEUE_ENDPOINT,
      async () => {
        const { data, error } = await supabase
          .from("followup_tasks")
          .select(
            "id, kind, title, description, priority, status, due_at, created_at, ref_booking_id",
          )
          .eq("company_id", companyId)
          .in("status", ACTIVE_RECOVERY_STATUSES)
          .order("priority", { ascending: true })
          .order("due_at", { ascending: true, nullsFirst: false })
          .limit(RECOVERY_QUEUE_FETCH_LIMIT);
        if (error) throw error;
        return Array.isArray(data) ? data : [];
      },
      { maxAttempts: 2, deadlineMs: 5_000 },
    );

    // Scoped follow-up projection: a task's staff/location association is
    // its referenced booking (primary or secondary assignment). Tasks with
    // no referenced booking cannot claim a staff/location scope and are
    // withheld from filtered reads rather than shown unfiltered.
    let scopedRows = rows as Array<Record<string, unknown>>;
    if (data.createdFrom || data.createdTo) {
      scopedRows = scopedRows.filter((row) => {
        if (typeof row.created_at !== "string") return false;
        const created = Date.parse(row.created_at);
        if (data.createdFrom && created < Date.parse(data.createdFrom)) return false;
        if (data.createdTo && created >= Date.parse(data.createdTo)) return false;
        return true;
      });
    }
    const associationByBooking = new Map<string, Record<string, unknown>>();
    {
      const bookingIds = scopedRows.flatMap((row) =>
        typeof row.ref_booking_id === "string" ? [row.ref_booking_id] : [],
      );
      if (bookingIds.length) {
        const { data: bookingRows, error: bookingError } = await supabase
          .from("bookings")
          .select("id, staff_id, assigned_staff_ids, location_id")
          .eq("company_id", companyId)
          .in("id", bookingIds);
        if (bookingError) throw bookingError;
        for (const booking of (bookingRows ?? []) as Array<Record<string, unknown>>) {
          if (typeof booking.id === "string") associationByBooking.set(booking.id, booking);
        }
      }
    }
    if (data.staffId || data.locationId) {
      const bookingsById = associationByBooking;
      scopedRows = scopedRows.filter((row) => {
        const booking =
          typeof row.ref_booking_id === "string" ? bookingsById.get(row.ref_booking_id) : undefined;
        if (!booking) return false;
        if (data.locationId && booking.location_id !== data.locationId) return false;
        if (data.staffId) {
          const assigned = Array.isArray(booking.assigned_staff_ids)
            ? booking.assigned_staff_ids
            : [];
          if (booking.staff_id !== data.staffId && !assigned.includes(data.staffId)) return false;
        }
        return true;
      });
    }

    const now = Date.now();
    const tasks: RecoveryQueueTask[] = [];
    for (const row of scopedRows) {
      if (
        typeof row.id !== "string" ||
        !isFollowUpTaskKind(row.kind) ||
        typeof row.title !== "string" ||
        !isPriority(row.priority) ||
        !isRecoveryTaskStatus(row.status) ||
        typeof row.created_at !== "string"
      ) {
        continue;
      }
      tasks.push({
        id: row.id,
        kind: row.kind,
        title: row.title,
        description: typeof row.description === "string" ? row.description : null,
        priority: row.priority,
        status: row.status,
        dueAt: typeof row.due_at === "string" ? row.due_at : null,
        createdAt: row.created_at,
        staffId:
          typeof row.ref_booking_id === "string" &&
          typeof associationByBooking.get(row.ref_booking_id)?.staff_id === "string"
            ? (associationByBooking.get(row.ref_booking_id)?.staff_id as string)
            : null,
        locationId:
          typeof row.ref_booking_id === "string" &&
          typeof associationByBooking.get(row.ref_booking_id)?.location_id === "string"
            ? (associationByBooking.get(row.ref_booking_id)?.location_id as string)
            : null,
      });
    }

    // Authorized eligible waitlist-to-slot matches: eligibility (service,
    // staff, preferred window) is counted inside the owner-checked
    // list_released_slots_for_recovery RPC; this layer only scopes the
    // returned slots to the requested staff/location via their booking.
    const slotMatches: RecoverySlotMatch[] = [];
    let slotsWithEligibleMatches = 0;
    if (data.includeSlotMatches) {
      const { data: slotRows, error: slotError } = await supabase.rpc(
        "list_released_slots_for_recovery" as never,
      );
      if (slotError) throw slotError;
      const candidates = (Array.isArray(slotRows) ? slotRows : []).filter(
        (raw: Record<string, unknown>) =>
          raw.company_id === companyId &&
          typeof raw.booking_id === "string" &&
          typeof raw.scheduled_at === "string" &&
          ((typeof raw.waiting_count === "number" && raw.waiting_count > 0) ||
            raw.status === "offered"),
      ) as Array<Record<string, unknown>>;
      let scopeByBooking = new Map<string, Record<string, unknown>>();
      if ((data.staffId || data.locationId) && candidates.length) {
        const { data: bookingRows, error: bookingError } = await supabase
          .from("bookings")
          .select("id, staff_id, assigned_staff_ids, location_id")
          .eq("company_id", companyId)
          .in(
            "id",
            candidates.map((raw) => raw.booking_id as string),
          );
        if (bookingError) throw bookingError;
        scopeByBooking = new Map(
          ((bookingRows ?? []) as Array<Record<string, unknown>>).flatMap((booking) =>
            typeof booking.id === "string" ? [[booking.id, booking] as const] : [],
          ),
        );
      }
      for (const raw of candidates) {
        if (data.staffId || data.locationId) {
          const booking = scopeByBooking.get(raw.booking_id as string);
          if (!booking) continue;
          if (data.locationId && booking.location_id !== data.locationId) continue;
          if (data.staffId) {
            const assigned = Array.isArray(booking.assigned_staff_ids)
              ? booking.assigned_staff_ids
              : [];
            if (booking.staff_id !== data.staffId && !assigned.includes(data.staffId)) continue;
          }
        }
        slotsWithEligibleMatches += 1;
        if (slotMatches.length >= 10) continue;
        slotMatches.push({
          bookingId: raw.booking_id as string,
          serviceName: typeof raw.service_name === "string" ? raw.service_name : null,
          staffName: typeof raw.staff_name === "string" ? raw.staff_name : null,
          scheduledAt: raw.scheduled_at as string,
          status: raw.status === "offered" ? "offered" : "open",
          waitingCount: typeof raw.waiting_count === "number" ? raw.waiting_count : 0,
          offeredCustomerName:
            typeof raw.offered_customer_name === "string" ? raw.offered_customer_name : null,
        });
      }
    }

    return {
      tasks: tasks.slice(0, RECOVERY_QUEUE_LIMIT),
      slotMatches,
      slotsWithEligibleMatches,
      truncated: (rows as unknown[]).length >= RECOVERY_QUEUE_FETCH_LIMIT,
      openCount: tasks.length,
      urgentCount: tasks.filter((task) => task.priority <= 1).length,
      overdueCount: tasks.filter(
        (task) => task.dueAt !== null && new Date(task.dueAt).getTime() < now,
      ).length,
      fetchedAt: new Date().toISOString(),
    };
  });
