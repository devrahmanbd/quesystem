import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type CustomerBookingAction = "confirm" | "reschedule" | "cancel";
export type CustomerBookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

type AccountScope = { companyId: string; accountId: string };
const accountProjection =
  "id, scheduled_at, status, operation_version, confirm_deadline, staff_id, services(name,is_event,allow_self_cancel,allow_self_reschedule,cancellation_window_hours,cancellation_cutoff_hours,cancellation_fee_cents,reschedule_cutoff_hours), staff_members(display_name)";

function accountBookings({ companyId, accountId }: AccountScope) {
  return supabase
    .from("bookings")
    .select(accountProjection)
    .eq("company_id", companyId)
    .eq("customer_account_id", accountId);
}

type CustomerBookingRow = NonNullable<Awaited<ReturnType<typeof accountBookings>>["data"]>[number];

export function toCustomerBooking(row: CustomerBookingRow, timezone: string, now = Date.now()) {
  const service = row.services;
  const start = Date.parse(row.scheduled_at);
  const hoursUntilStart = (start - now) / 3_600_000;
  const actions: CustomerBookingAction[] = [];
  const cancelCutoff = service?.cancellation_cutoff_hours ?? service?.cancellation_window_hours ?? 24;
  const rescheduleCutoff = service?.reschedule_cutoff_hours ?? service?.cancellation_window_hours ?? 24;
  const lateCancellation = hoursUntilStart < cancelCutoff && (service?.cancellation_fee_cents ?? 0) > 0;

  // Presentation hints from the linked booking. The RPCs enforce policy and
  // version again when the customer submits an action.
  if (hoursUntilStart > 0 && row.operation_version > 0 && (row.status === "pending" || row.status === "confirmed")) {
    if (row.status === "pending" && (!row.confirm_deadline || now <= Date.parse(row.confirm_deadline))) {
      actions.push("confirm");
    }
    if (service && row.staff_id && !service.is_event && service.allow_self_reschedule !== false &&
      hoursUntilStart >= rescheduleCutoff) {
      actions.push("reschedule");
    }
    if (service && service.allow_self_cancel !== false && (hoursUntilStart >= cancelCutoff || lateCancellation)) {
      actions.push("cancel");
    }
  }

  return {
    id: row.id,
    serviceName: service?.name ?? null,
    staffNames: row.staff_members?.display_name ? [row.staff_members.display_name] : [],
    scheduledAt: row.scheduled_at,
    status: row.status as CustomerBookingStatus,
    version: row.operation_version,
    confirmDeadline: row.confirm_deadline,
    timezone,
    actions,
    lateCancellation,
  };
}

export type CustomerBooking = ReturnType<typeof toCustomerBooking>;

export async function readCustomerBookingHistory(scope: AccountScope, offset: number, pageSize: number) {
  const { data, error } = await accountBookings(scope)
    .order("scheduled_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize);
  if (error) throw error;
  return data ?? [];
}

export async function readCustomerBooking(scope: AccountScope, bookingId: string) {
  const { data, error } = await accountBookings(scope).eq("id", bookingId).maybeSingle();
  if (error) throw error;
  return data;
}

const actionRpc: Record<CustomerBookingAction, string> = {
  confirm: "confirm_booking_for_session_customer",
  reschedule: "reschedule_booking_for_session_customer",
  cancel: "cancel_booking_for_session_customer",
};

type BookingChange = Pick<CustomerBooking, "id" | "version"> & (
  | { action: "confirm" }
  | { action: "reschedule"; scheduledAt: string }
  | { action: "cancel"; reason: string }
);

export async function changeCustomerBooking(change: BookingChange) {
  const { data, error } = await (supabase as SupabaseClient).rpc(actionRpc[change.action], {
    _booking_id: change.id,
    _expected_version: change.version,
    ...(change.action === "reschedule" && { _scheduled_at: change.scheduledAt }),
    ...(change.action === "cancel" && { _reason: change.reason }),
  });
  if (error) throw error;
  if (data?.ok !== true || data.booking_id !== change.id) {
    throw new Error("Unexpected booking action response");
  }
}

export async function readCustomerRescheduleSlots(bookingId: string, date: string) {
  const { data, error } = await (supabase as SupabaseClient).rpc(
    "reschedule_offered_slots_for_session_customer",
    { _booking_id: bookingId, _local_date: date },
  );
  if (error) throw error;
  return (data ?? []) as { start_at: string }[];
}

export function bookingAccountError(error: unknown): { refresh: boolean; message: string } {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === "PT409" || code === "40001") {
    return { refresh: true, message: "This booking changed. Review the latest details and try again." };
  }
  if (code === "42501" || code === "PGRST301" || message === "Booking not found.") {
    return { refresh: true, message: "This booking is no longer available to change in your account." };
  }
  if (message === "That time is no longer available." || message === "slot_not_offered") {
    return { refresh: true, message: "That time is no longer offered. Check the available times again." };
  }
  if (code === "P0001") {
    return { refresh: true, message: "The business’s booking policy or availability no longer allows this change." };
  }
  return { refresh: false, message: "Booking changes are temporarily unavailable. Please try again." };
}
