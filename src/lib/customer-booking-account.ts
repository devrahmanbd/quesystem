import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const customerBookingAction = z.enum(["confirm", "reschedule", "cancel"]);
export type CustomerBookingAction = z.infer<typeof customerBookingAction>;

const customerBookingSnapshot = z.object({
  id: z.string().uuid(),
  serviceName: z.string().nullable(),
  staffNames: z.array(z.string()),
  scheduledAt: z.string(),
  status: z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]),
  version: z.number().int().positive(),
  confirmDeadline: z.string().nullable(),
  timezone: z.string(),
  actions: z.array(customerBookingAction),
  lateCancellation: z.boolean(),
});

export type CustomerBooking = z.infer<typeof customerBookingSnapshot>;

export function bookingAccountError(code: string) {
  switch (code) {
    case "PT409":
    case "40001":
      return {
        refresh: true,
        message:
          "This booking or its availability changed. Review the latest details and try again.",
      };
    case "PT404":
      return { refresh: true, message: "This booking is no longer available in your account." };
    case "PT422":
      return {
        refresh: true,
        message: "This action is no longer allowed under the business’s booking policy.",
      };
    case "PT429":
      return { refresh: false, message: "Too many availability requests. Try again later." };
    default:
      return { refresh: false, message: "Something went wrong. Try again." };
  }
}

export async function readCustomerBookingHistory(
  client: SupabaseClient,
  slug: string,
  offset: number,
) {
  const { data, error } = await client.rpc("list_customer_account_bookings", {
    _slug: slug,
    _offset: offset,
  });
  if (error) throw error;
  return customerBookingSnapshot.array().parse(data);
}

export async function readCustomerRescheduleSlots(
  client: SupabaseClient,
  slug: string,
  booking: Pick<CustomerBooking, "id" | "version">,
  date: string,
) {
  const { data, error } = await client.rpc("get_customer_account_reschedule_slots", {
    _slug: slug,
    _booking_id: booking.id,
    _expected_version: booking.version,
    _local_date: date,
  });
  if (error) throw error;
  return z.array(z.object({ start_at: z.string() })).parse(data);
}

export function parseCustomerBookingSnapshot(data: unknown): CustomerBooking {
  return customerBookingSnapshot.parse(data);
}
