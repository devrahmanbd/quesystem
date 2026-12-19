/**
 * Manual recovery command vocabulary — pure types and outcome mapping
 * shared by the server functions (recovery-actions.functions.ts) and the
 * Recovery / Bookings UI. No database, session, or provider access here.
 */

export const RECOVERY_ACTIONS_ENDPOINT = "recoveryActions";
export const RELEASED_SLOT_BOARD_LIMIT = 50;
export const WAITING_ENTRY_LIMIT = 50;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export type RecoveryTaskAction = "start" | "complete" | "dismiss";

export interface ReleasedSlotBoardRow {
  bookingId: string;
  serviceId: string;
  serviceName: string | null;
  staffName: string | null;
  scheduledAt: string;
  releasedAt: string;
  status: "open" | "offered";
  waitingCount: number;
  offeredEntryId: string | null;
  offeredCustomerName: string | null;
  offerExpiresAt: string | null;
  notificationStatus: string | null;
  notificationChannel: string | null;
}

/** Exactly the six-field waitlist projection, waiting entries only. */
export interface WaitingEntryRow {
  id: string;
  customer_name: string;
  service_id: string;
  status: string;
  offer_expires_at: string | null;
  party_size: number;
}

export interface RecoveryOfferBoard {
  slots: ReleasedSlotBoardRow[];
  fetchedAt: string;
}

/**
 * One entry actually eligible for a released slot, from
 * list_eligible_waitlist_entries_for_recovery (20261219120000) — the
 * same predicate the offer RPC enforces. No contact data, no token.
 */
export interface EligibleWaitlistEntry {
  entryId: string;
  customerName: string;
  partySize: number;
  staffId: string | null;
  preferredFrom: string | null;
  preferredTo: string | null;
  createdAt: string;
}

export function parseEligibleWaitlistEntries(raw: unknown): EligibleWaitlistEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: EligibleWaitlistEntry[] = [];
  for (const item of raw as Array<Record<string, unknown>>) {
    if (typeof item.entry_id !== "string" || typeof item.created_at !== "string") continue;
    entries.push({
      entryId: item.entry_id,
      customerName:
        typeof item.customer_name === "string" ? item.customer_name : "Waitlist customer",
      partySize: typeof item.party_size === "number" ? item.party_size : 1,
      staffId: typeof item.staff_id === "string" ? item.staff_id : null,
      preferredFrom: typeof item.preferred_from === "string" ? item.preferred_from : null,
      preferredTo: typeof item.preferred_to === "string" ? item.preferred_to : null,
      createdAt: item.created_at,
    });
  }
  return entries;
}

export type ManualOfferResult =
  | {
      offered: true;
      entryId: string;
      bookingId: string;
      offerExpiresAt: string;
      channel: string;
      notificationStatus: "pending";
      replayed: boolean;
    }
  | { offered: false; reason: string; message: string };

export type RecoveryTaskResult =
  | { ok: true; taskId: string; status: string; replayed: boolean }
  | { ok: false; reason: string; message: string };

const OFFER_REASON_MESSAGES: Record<string, string> = {
  not_available: "This offer is not available for your role or no longer exists.",
  not_waiting: "That waitlist entry is no longer waiting.",
  no_open_slot: "No open released slot matches this waitlist entry right now.",
  slot_not_open: "That released slot is no longer open.",
  entry_does_not_match_slot: "That waitlist entry does not match this slot.",
  slot_already_offered: "This slot already has a live offer outstanding.",
  slot_unavailable: "This slot is no longer available to offer.",
  operation_conflict: "This action was already recorded differently. Refresh and try again.",
};

const TASK_REASON_MESSAGES: Record<string, string> = {
  not_available: "This task action is not available for your role or no longer exists.",
  invalid_transition: "That task has already moved on. Refresh the queue.",
  operation_conflict: "This action was already recorded differently. Refresh and try again.",
};

export function offerReasonMessage(reason: string): string {
  return OFFER_REASON_MESSAGES[reason] ?? "The offer could not be recorded. Refresh and try again.";
}

export function taskReasonMessage(reason: string): string {
  return TASK_REASON_MESSAGES[reason] ?? "The task could not be updated. Refresh and try again.";
}

/**
 * Honest notification label: only what the reminders row records.
 * `pending` is queued — never "sent"; `suppressed` means the router
 * recorded that no channel dispatched (channels ship OFF).
 */
export function notificationStateLabel(status: string | null, channel: string | null): string {
  const via = channel ? ` via ${channel}` : "";
  switch (status) {
    case "pending":
      return `Notification queued${via} — not sent yet`;
    case "suppressed":
      return `Notification suppressed${via} — channel off or not configured`;
    case "sent":
      return `Notification sent${via} (provider recorded)`;
    case "failed":
      return `Notification failed${via}`;
    case "cancelled":
      return "Notification cancelled — offer no longer live";
    default:
      return "Notification state not recorded yet";
  }
}

export function parseManualOfferOutcome(raw: unknown): ManualOfferResult {
  const row = (raw ?? {}) as Record<string, unknown>;
  if (
    row.offered === true &&
    typeof row.entry_id === "string" &&
    typeof row.booking_id === "string" &&
    typeof row.offer_expires_at === "string"
  ) {
    return {
      offered: true,
      entryId: row.entry_id,
      bookingId: row.booking_id,
      offerExpiresAt: row.offer_expires_at,
      channel: typeof row.channel === "string" ? row.channel : "in_app",
      notificationStatus: "pending",
      replayed: row.replayed === true,
    };
  }
  const reason = typeof row.reason === "string" ? row.reason : "not_available";
  return { offered: false, reason, message: offerReasonMessage(reason) };
}

export function parseRecoveryTaskOutcome(raw: unknown): RecoveryTaskResult {
  const row = (raw ?? {}) as Record<string, unknown>;
  if (row.ok === true && typeof row.task_id === "string" && typeof row.status === "string") {
    return {
      ok: true,
      taskId: row.task_id,
      status: row.status,
      replayed: row.replayed === true,
    };
  }
  const reason = typeof row.reason === "string" ? row.reason : "not_available";
  return { ok: false, reason, message: taskReasonMessage(reason) };
}
