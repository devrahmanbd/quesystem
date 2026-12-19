/**
 * Manual recovery commands — the mutation half of the Recovery workspace.
 *
 * The queue reader (recovery-queue.functions.ts) stays read-only; every
 * command here delegates to a protected definer RPC
 * (migration 20261215160000) that re-checks owner authority, derives the
 * tenant/recipient/channel/expiry from the rows themselves, and writes an
 * append-only audit event in the same transaction. This layer only
 * authenticates the session, rate-limits, validates id shapes, and maps
 * the RPC outcome to a typed result. It never accepts a recipient,
 * channel, expiry, or company id from the client, and it never claims
 * delivery: an offer's notification is `pending` (queued) until the
 * notification router records suppressed/sent/failed on dispatch.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveBookingOperationsCompanyId } from "@/lib/booking-operations.functions";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { WorkspaceError } from "@/lib/workspace-error.server";

import {
  isUuid,
  parseEligibleWaitlistEntries,
  parseManualOfferOutcome,
  parseRecoveryTaskOutcome,
  RECOVERY_ACTIONS_ENDPOINT,
  RELEASED_SLOT_BOARD_LIMIT,
  type EligibleWaitlistEntry,
  type ManualOfferResult,
  type RecoveryOfferBoard,
  type RecoveryTaskAction,
  type RecoveryTaskResult,
  type ReleasedSlotBoardRow,
  type WaitingEntryRow,
} from "@/lib/recovery-actions";

export {
  notificationStateLabel,
  type EligibleWaitlistEntry,
  type ManualOfferResult,
  type RecoveryOfferBoard,
  type RecoveryTaskAction,
  type RecoveryTaskResult,
  type ReleasedSlotBoardRow,
  type WaitingEntryRow,
} from "@/lib/recovery-actions";

async function assertRecoveryActionBudget(userId: string): Promise<void> {
  const rate = await checkWorkspaceBucket(getRequest(), "workspace.recovery-actions", userId);
  if (!rate.ok && rate.reason === "rate_limited") {
    throw new WorkspaceError({
      klass: "quota",
      endpoint: RECOVERY_ACTIONS_ENDPOINT,
      retryable: true,
      message: "Recovery actions are limited. Please wait a moment.",
    });
  }
}

function assertUuidInput(value: unknown, field: string): string {
  if (!isUuid(value)) {
    throw new WorkspaceError({
      klass: "client",
      endpoint: RECOVERY_ACTIONS_ENDPOINT,
      retryable: false,
      message: `Invalid ${field}.`,
    });
  }
  return value;
}

/**
 * Released-slot board for the Recovery page: open/offered future slots
 * (owner-derived inside the RPC). waitingCount is the eligible count
 * under the offer predicate (20261219120000); the candidates for a slot
 * come from getEligibleWaitlistEntries, never a service-only filter.
 * No token, no contact fields ever leave through here.
 */
export const getRecoveryOfferBoard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }): Promise<RecoveryOfferBoard> => {
    await assertRecoveryActionBudget(context.userId);
    const supabase = context.supabase;
    const companyId = await resolveBookingOperationsCompanyId(supabase, context.userId);
    if (!companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: RECOVERY_ACTIONS_ENDPOINT,
        retryable: false,
        message: "Recovery queue access is not available for this role.",
        internal: { httpStatus: 403 },
      });
    }

    const { data: slotRows, error: slotError } = await supabase.rpc(
      "list_released_slots_for_recovery" as never,
    );
    if (slotError) throw slotError;

    const slots: ReleasedSlotBoardRow[] = [];
    for (const raw of (Array.isArray(slotRows) ? slotRows : []) as Array<Record<string, unknown>>) {
      if (raw.company_id !== companyId) continue;
      if (typeof raw.booking_id !== "string" || typeof raw.scheduled_at !== "string") continue;
      slots.push({
        bookingId: raw.booking_id,
        serviceId: typeof raw.service_id === "string" ? raw.service_id : "",
        serviceName: typeof raw.service_name === "string" ? raw.service_name : null,
        staffName: typeof raw.staff_name === "string" ? raw.staff_name : null,
        scheduledAt: raw.scheduled_at,
        releasedAt: typeof raw.released_at === "string" ? raw.released_at : raw.scheduled_at,
        status: raw.status === "offered" ? "offered" : "open",
        waitingCount: typeof raw.waiting_count === "number" ? raw.waiting_count : 0,
        offeredEntryId: typeof raw.offered_entry_id === "string" ? raw.offered_entry_id : null,
        offeredCustomerName:
          typeof raw.offered_customer_name === "string" ? raw.offered_customer_name : null,
        offerExpiresAt: typeof raw.offer_expires_at === "string" ? raw.offer_expires_at : null,
        notificationStatus:
          typeof raw.notification_status === "string" ? raw.notification_status : null,
        notificationChannel:
          typeof raw.notification_channel === "string" ? raw.notification_channel : null,
      });
      if (slots.length >= RELEASED_SLOT_BOARD_LIMIT) break;
    }

    return {
      slots,
      fetchedAt: new Date().toISOString(),
    };
  });

/**
 * Entries actually eligible for one released slot (owner only, incl.
 * member-owners). Delegates to the definer RPC that mirrors the offer
 * predicate — service, staff, preferred window, party size and
 * authoritative availability at the released location — so every entry
 * in the dropdown can really be offered, and its length equals the
 * board waitingCount for the slot.
 */
export const getEligibleWaitlistEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { bookingId: string }) => d)
  .handler(async ({ data, context }): Promise<EligibleWaitlistEntry[]> => {
    await assertRecoveryActionBudget(context.userId);
    const { data: rows, error } = await context.supabase.rpc(
      "list_eligible_waitlist_entries_for_recovery" as never,
      { _booking_id: assertUuidInput(data.bookingId, "bookingId") } as never,
    );
    if (error) throw error;
    return parseEligibleWaitlistEntries(rows);
  });

/** Offer one exact released slot to one exact waiting entry (owner only). */
export const offerReleasedSlotToWaitlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { bookingId: string; waitlistEntryId: string; operationId: string }) => d)
  .handler(async ({ data, context }): Promise<ManualOfferResult> => {
    await assertRecoveryActionBudget(context.userId);
    const { data: outcome, error } = await context.supabase.rpc(
      "offer_released_slot_to_waitlist_for_operator" as never,
      {
        _booking_id: assertUuidInput(data.bookingId, "bookingId"),
        _waitlist_entry_id: assertUuidInput(data.waitlistEntryId, "waitlistEntryId"),
        _operation_id: assertUuidInput(data.operationId, "operationId"),
      } as never,
    );
    if (error) throw error;
    return parseManualOfferOutcome(outcome);
  });

/**
 * Offer the oldest matching open released slot to a waiting entry
 * (Bookings waitlist disclosure). Slot derivation happens in SQL.
 */
export const offerWaitlistEntryToNextSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { waitlistEntryId: string; operationId: string }) => d)
  .handler(async ({ data, context }): Promise<ManualOfferResult> => {
    await assertRecoveryActionBudget(context.userId);
    const { data: outcome, error } = await context.supabase.rpc(
      "offer_waitlist_entry_to_next_slot_for_operator" as never,
      {
        _waitlist_entry_id: assertUuidInput(data.waitlistEntryId, "waitlistEntryId"),
        _operation_id: assertUuidInput(data.operationId, "operationId"),
      } as never,
    );
    if (error) throw error;
    return parseManualOfferOutcome(outcome);
  });

/** Start / complete / dismiss one recovery queue task (owner only). */
export const transitionRecoveryTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { taskId: string; action: RecoveryTaskAction; operationId: string }) => d)
  .handler(async ({ data, context }): Promise<RecoveryTaskResult> => {
    await assertRecoveryActionBudget(context.userId);
    if (!["start", "complete", "dismiss"].includes(data.action)) {
      throw new WorkspaceError({
        klass: "client",
        endpoint: RECOVERY_ACTIONS_ENDPOINT,
        retryable: false,
        message: "Invalid task action.",
      });
    }
    const { data: outcome, error } = await context.supabase.rpc(
      "transition_recovery_task_for_operator" as never,
      {
        _task_id: assertUuidInput(data.taskId, "taskId"),
        _action: data.action,
        _operation_id: assertUuidInput(data.operationId, "operationId"),
      } as never,
    );
    if (error) throw error;
    return parseRecoveryTaskOutcome(outcome);
  });
