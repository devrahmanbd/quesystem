/**
 * Phase 2/4 booking operations: this module mirrors only generic database
 * transitions for UI discovery. Dedicated cancellation uses its own RPC; the
 * transition RPC and RLS remain authoritative.
 */
export const BOOKING_LIFECYCLE_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
] as const;

export type BookingLifecycleStatus = (typeof BOOKING_LIFECYCLE_STATUSES)[number];

const OPERATOR_TRANSITIONS: Readonly<
  Record<BookingLifecycleStatus, readonly BookingLifecycleStatus[]>
> = {
  pending: ["confirmed"],
  confirmed: ["completed", "no_show"],
  completed: [],
  cancelled: [],
  no_show: [],
};

export function operatorNextStatuses(
  status: BookingLifecycleStatus,
): readonly BookingLifecycleStatus[] {
  return OPERATOR_TRANSITIONS[status] ?? [];
}

export function isOperatorTransition(
  from: BookingLifecycleStatus,
  to: BookingLifecycleStatus,
): boolean {
  return operatorNextStatuses(from).includes(to);
}

export type BookingLifecycleFailure =
  "conflict" | "forbidden" | "invalid" | "unavailable" | "unknown";

export function classifyBookingLifecycleFailure(
  message: string | undefined,
): BookingLifecycleFailure {
  if (!message) return "unknown";
  if (message.includes("BOOKING_VERSION_CONFLICT")) return "conflict";
  if (message.includes("BOOKING_TRANSITION_FORBIDDEN")) return "forbidden";
  if (message.includes("BOOKING_TRANSITION_INVALID")) return "invalid";
  if (message.includes("BOOKING_OPERATIONS_UNAVAILABLE")) return "unavailable";
  return "unknown";
}
