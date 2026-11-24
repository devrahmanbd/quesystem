import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCallerCompanyId } from "./company-access";
import {
  BOOKING_LIFECYCLE_STATUSES,
  type BookingLifecycleStatus,
  classifyBookingLifecycleFailure,
} from "./booking-lifecycle";

// Owner OR member — matches the `is_company_member` rule used by RLS everywhere
// else. The previous owner-only lookup silently locked staff out of bookings.
const myCompanyId = resolveCallerCompanyId;

/**
 * D7 — own-customers-only masking for the booking queue. A staff member
 * sees identifiable customer fields (name, email, phone, form answers)
 * only on rows for appointments assigned to that staff member; every
 * other row is masked to null. Owners and super admins see the company
 * scope unmasked. An unresolvable staff identity masks every row
 * (fail closed). Pure, so the rule is unit-testable.
 */
export type BookingNameScope = "company" | "own" | "none";

export function maskBookingRowsForViewer<
  T extends {
    staff_id?: string | null;
    customer_name?: string | null;
    customer_email?: string | null;
    customer_phone?: string | null;
    question_answers?: unknown;
  },
>(rows: T[], scope: BookingNameScope, viewerStaffId: string | null): T[] {
  if (scope === "company") return rows;
  return rows.map((row) => {
    const own =
      scope === "own" &&
      viewerStaffId != null &&
      row.staff_id != null &&
      row.staff_id === viewerStaffId;
    if (own) return row;
    return {
      ...row,
      customer_name: null,
      customer_email: null,
      customer_phone: null,
      question_answers: null,
    };
  });
}

export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ limit: z.number().int().min(1).max(100).default(100) }).parse(data ?? {}),
  )
  .handler(async ({ data: input, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: canView, error: authorizationError } = await (context.supabase as any).rpc(
      "can_view_booking_queue",
      { _company_id: companyId },
    );
    if (authorizationError) throw new Error("BOOKING_OPERATIONS_UNAVAILABLE");
    if (!canView) throw new Error("BOOKING_TRANSITION_FORBIDDEN");

    // D7 — own-customers-only: resolve the viewer's name scope the same
    // way the Customers page does (owner or super admin sees the company;
    // anyone else must resolve to a staff row in this company and sees
    // only their own appointments' customers; an unresolvable identity
    // masks every row). Masking is a visibility rule inside the existing
    // permission model — no grant or RLS access is widened here.
    const [{ data: ownedCompany }, { data: isSuperAdmin }] = await Promise.all([
      context.supabase
        .from("companies")
        .select("id")
        .eq("id", companyId)
        .eq("owner_id", context.userId)
        .maybeSingle(),
      (context.supabase as any).rpc("has_role", {
        _user_id: context.userId,
        _role: "super_admin",
      }),
    ]);
    let scope: BookingNameScope = "company";
    let viewerStaffId: string | null = null;
    if (!ownedCompany && isSuperAdmin !== true) {
      const { data: staffRow, error: staffError } = await context.supabase
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (staffError) throw staffError;
      if (staffRow?.id) {
        scope = "own";
        viewerStaffId = staffRow.id as string;
      } else {
        scope = "none";
      }
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The permission check above authorizes the operational queue. Only
    // the projected, viewer-masked rows leave this server function.
    const { data: rows, error } = await supabaseAdmin
      .from("bookings")
      .select("id, staff_id, customer_name, customer_email, customer_phone, question_answers, scheduled_at, created_at, status, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)")
      .eq("company_id", companyId)
      .order("scheduled_at", { ascending: false })
      .limit(input.limit);
    if (error) throw error;
    return maskBookingRowsForViewer(rows ?? [], scope, viewerStaffId);
  });

/**
 * The caller's company timezone (owner or member), for day-scoping
 * dashboard surfaces in the company day. The dashboard calendar defaults
 * to the company day, never the viewer's local day; a missing or invalid
 * stored timezone resolves to null here and every consumer falls back to
 * UTC (the companyDayBounds rule). Read-only, tenant-scoped by the same
 * company resolution listMyBookings uses.
 */
export const getMyCompanyTimezone = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("companies")
      .select("timezone")
      .eq("id", companyId)
      .maybeSingle();
    if (error) throw error;
    const timezone = (data as { timezone?: unknown } | null)?.timezone;
    return { timezone: typeof timezone === "string" ? timezone : null };
  });

const statusSchema = z.enum(BOOKING_LIFECYCLE_STATUSES);

const transitionInput = z.object({
  id: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  status: statusSchema,
  operationId: z.string().uuid(),
});

/**
 * The database RPC locks the booking row, validates tenant-scoped permission,
 * checks the expected version, writes the immutable audit event, and blocks
 * direct table updates. This function intentionally schedules no reminders or
 * customer/provider side effects.
 */
export const transitionBookingForOperator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => transitionInput.parse(data))
  .handler(async ({ data, context }) => {
    await myCompanyId(context.supabase, context.userId);
    const { data: updated, error } = await (context.supabase as any).rpc(
      "transition_booking_for_operator",
      {
        _booking_id: data.id,
        _expected_version: data.expectedVersion,
        _next_status: data.status,
        _operation_id: data.operationId,
      },
    );
    if (error) {
      const kind = classifyBookingLifecycleFailure(error.message);
      if (error.code === "40001") throw new Error("BOOKING_VERSION_CONFLICT");
      if (error.code === "42501") throw new Error("BOOKING_TRANSITION_FORBIDDEN");
      if (error.code === "22023") throw new Error("BOOKING_TRANSITION_INVALID");
      if (kind === "unavailable") throw new Error("BOOKING_OPERATIONS_UNAVAILABLE");
      throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    }
    const row = Array.isArray(updated) ? updated[0] : updated;
    if (!row?.id) throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    return row as {
      id: string;
      status: BookingLifecycleStatus;
      operation_version: number;
      cancelled_at: string | null;
      cancel_reason: string | null;
      updated_at: string;
    };
  });

const rescheduleInput = z.object({
  id: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  scheduledAt: z.string().min(10),
  operationId: z.string().uuid(),
});

/**
 * Operator reschedule (Finding 8). Same authority as the operator
 * transition above: the database RPC locks the booking row, validates
 * tenant-scoped bookings.edit, checks the expected version, re-validates
 * the slot through the authoritative evaluator, recomputes the confirm
 * deadline from the new time, demotes a confirmed booking to pending,
 * and writes the immutable audit event. No UI path is added here.
 */
export const rescheduleBookingForOperator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => rescheduleInput.parse(data))
  .handler(async ({ data, context }) => {
    await myCompanyId(context.supabase, context.userId);
    const newStart = new Date(data.scheduledAt).getTime();
    if (Number.isNaN(newStart)) throw new Error("BOOKING_TRANSITION_INVALID");
    const { data: updated, error } = await (context.supabase as any).rpc(
      "reschedule_booking_for_operator",
      {
        _booking_id: data.id,
        _expected_version: data.expectedVersion,
        _scheduled_at: new Date(newStart).toISOString(),
        _operation_id: data.operationId,
      },
    );
    if (error) {
      if (error.code === "40001") throw new Error("BOOKING_VERSION_CONFLICT");
      if (error.code === "42501") throw new Error("BOOKING_TRANSITION_FORBIDDEN");
      if (error.code === "22023") throw new Error("BOOKING_TRANSITION_INVALID");
      throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    }
    const row = Array.isArray(updated) ? updated[0] : updated;
    if (!row?.id) throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    return row as {
      id: string;
      status: BookingLifecycleStatus;
      operation_version: number;
      scheduled_at: string;
      confirm_deadline: string | null;
      cancelled_at: string | null;
      cancel_reason: string | null;
      updated_at: string;
    };
  });
