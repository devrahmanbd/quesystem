/**
 * Phase 4 cancellation authority boundary. The database transaction remains the
 * final source of tenant, capability, state, version, audit, and durable-work truth.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveCallerCompanyId } from "./company-access";
import {
  classifyBookingCancellationFailure,
  authorizedOperatorBookingCancellationInput,
} from "./booking-cancellation";

export const cancelBookingForAuthorizedOperator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => authorizedOperatorBookingCancellationInput.parse(data))
  .handler(async ({ data, context }) => {
    // Resolve membership before the RPC so an unlinked session fails closed even
    // when it knows an otherwise-valid booking UUID.
    await resolveCallerCompanyId(context.supabase, context.userId);
    const { data: updated, error } = await (context.supabase as any).rpc(
      "cancel_booking_for_authorized_operator",
      {
        _booking_id: data.id,
        _expected_version: data.expectedVersion,
        _operation_id: data.operationId,
        _reason: data.reason,
      },
    );

    if (error) {
      const kind = classifyBookingCancellationFailure(error.message);
      if (kind === "conflict") throw new Error("BOOKING_CANCELLATION_CONFLICT");
      if (kind === "forbidden") throw new Error("BOOKING_CANCELLATION_FORBIDDEN");
      if (kind === "invalid") throw new Error("BOOKING_CANCELLATION_INVALID");
      throw new Error("BOOKING_CANCELLATION_UNAVAILABLE");
    }

    const row = Array.isArray(updated) ? updated[0] : updated;
    if (!row?.id) throw new Error("BOOKING_CANCELLATION_UNAVAILABLE");
    return row as {
      id: string;
      status: "cancelled";
      operation_version: number;
      cancelled_at: string | null;
      cancel_reason: string | null;
      updated_at: string;
      cancellation_work_id: string;
      cancellation_work_status: "pending" | "skipped" | "failed" | "completed";
    };
  });
