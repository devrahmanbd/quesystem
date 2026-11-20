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

    const { data: rows, error } = await context.supabase
      .from("bookings")
      .select("*, service:services(name, duration_minutes), staff:staff_members(display_name)")
      .eq("company_id", companyId)
      .order("scheduled_at", { ascending: false })
      .limit(input.limit);
    if (error) throw error;
    return rows ?? [];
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
