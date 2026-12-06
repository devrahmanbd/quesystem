/**
 * Phase 4 cancellation contract: authorized operators can cancel only live bookings through
 * the dedicated server/RPC command. It never schedules provider work itself.
 */
import { z } from "zod";
import type { BookingLifecycleStatus } from "./booking-lifecycle";

export const AUTHORIZED_OPERATOR_CANCELLABLE_STATUSES = [
  "pending",
  "confirmed",
] as const satisfies readonly BookingLifecycleStatus[];
export const BOOKING_CANCELLATION_REASON_MAX_LENGTH = 500;

export const authorizedOperatorBookingCancellationInput = z.object({
  id: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  operationId: z.string().uuid(),
  reason: z.string().trim().min(1).max(BOOKING_CANCELLATION_REASON_MAX_LENGTH),
});

export type AuthorizedOperatorBookingCancellationInput = z.infer<
  typeof authorizedOperatorBookingCancellationInput
>;

export function canAuthorizedOperatorCancelBooking(status: BookingLifecycleStatus): boolean {
  return (AUTHORIZED_OPERATOR_CANCELLABLE_STATUSES as readonly BookingLifecycleStatus[]).includes(
    status,
  );
}

export function classifyBookingCancellationFailure(
  message?: string,
): "conflict" | "forbidden" | "invalid" | "unavailable" {
  const normalized = message?.toLowerCase() ?? "";
  if (/version_conflict|operation_conflict|40001|pt409/.test(normalized)) return "conflict";
  if (/forbidden|unauthenticated|42501|28000/.test(normalized)) return "forbidden";
  if (/invalid|cancellation_required|22023/.test(normalized)) return "invalid";
  return "unavailable";
}
