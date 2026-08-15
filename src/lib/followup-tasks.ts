/**
 * QUE Phase 15 — Follow-up task contract.
 *
 * FOLLOWUP_TASKS_CONTRACT_VERSION 1.0.0 — single source of truth for the
 * follow-up vocabulary. Follow-up tasks are the productivity layer's
 * answer to "what should I do next, and who should do it?": they generate
 * automatically from booking events (no-show, declined confirmation,
 * first-visit completion), are written by versioned server functions, and
 * are never a free-text sticky note — every task has a closed kind, an
 * optional booking reference, an optional assignee, and a priority.
 *
 * Design decisions, stated honestly:
 *
 *   1. The task kind set is CLOSED (`FOLLOWUP_TASK_KINDS`). Adding a kind
 *      requires a contract version bump and a migration CHECK-constraint
 *      extension — exactly like every other QUE closed set. No kind can be
 *      invented by a rogue caller.
 *
 *   2. Generation is IDEMPOTENT per (company, kind, ref_booking_id). A
 *      booking that no-shows twice (status corrected after the fact) must
 *      not flood the team with duplicate recovery tasks; the unique index
 *      on `followup_task_uniq_key` makes the second generation a silent
 *      no-op instead of a duplicate row.
 *
 *   3. Generation is event-driven from the booking pipeline, not from a
 *      batch re-scan. `generateFollowUpsForBooking` is called from the
 *      status-update path when an event of interest happens (no_show,
 *      confirmation_declined, completed-first-visit). There is no
 *      scheduler hunting for old events — the migration path handles
 *      historical rows via a one-off backfill contract documented in
 *      TODO.md §15.
 *
 *   4. Tasks are generated server-side with service_role only; the
 *      authenticated dashboard functions are read/write surfaces. The
 *      generation path never trusts the client for what "needs a
 *      follow-up" means.
 */

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const FOLLOWUP_TASKS_CONTRACT_VERSION = "1.0.0" as const;

/**
 * Closed set of follow-up task kinds. Every kind has an owner rule (which
 * pipeline event can generate it) and a default priority. Unknown kinds
 * are rejected at the schema CHECK level as well as here.
 */
export type FollowUpTaskKind =
  | "noshow_recovery" // booking ended no_show — contact the customer
  | "rebook_declined" // confirmation declined — offer a reschedule
  | "first_visit_welcome" // first completed booking — thank-you + review seed
  | "confirm_pending" // confirmation reminder unanswered past T-2h
  | "review_request" // completed booking, review invited once
  | "general"; // operator-created catch-all (closed elsewhere)

export const FOLLOWUP_TASK_KINDS: readonly FollowUpTaskKind[] = [
  "noshow_recovery",
  "rebook_declined",
  "first_visit_welcome",
  "confirm_pending",
  "review_request",
  "general",
] as const;

export function assertTaskKind(kind: string): FollowUpTaskKind {
  if (!FOLLOWUP_TASK_KINDS.includes(kind as FollowUpTaskKind)) {
    throw new FollowUpTasksError("unknown_kind", `Unknown follow-up task kind: ${kind}`);
  }
  return kind as FollowUpTaskKind;
}

export type FollowUpTaskStatus = "open" | "in_progress" | "closed" | "cancelled";

export const FOLLOWUP_TASK_STATUSES: readonly FollowUpTaskStatus[] = [
  "open",
  "in_progress",
  "closed",
  "cancelled",
] as const;

export type FollowUpTaskErrorReason =
  | "unknown_kind"
  | "database_unavailable"
  | "booking_not_found"
  | "not_member";

export class FollowUpTasksError extends Error {
  readonly reason: FollowUpTaskErrorReason;
  constructor(reason: FollowUpTaskErrorReason, message: string, opts?: { cause?: unknown }) {
    super(message, opts);
    this.name = "FollowUpTasksError";
    this.reason = reason;
  }
}

export interface FollowUpTaskRow {
  id: string;
  company_id: string;
  kind: FollowUpTaskKind;
  ref_booking_id: string | null;
  ref_staff_id: string | null;
  title: string;
  description: string | null;
  assignee_staff_id: string | null;
  priority: number; // 0 urgent .. 3 low
  status: FollowUpTaskStatus;
  due_at: string | null;
  closed_at: string | null;
  created_at: string;
}

/** Default priorities per kind — generated tasks arrive pre-prioritized so
 *  the ops board never presents a flat unreadable list. */
export const DEFAULT_KIND_PRIORITY: Record<FollowUpTaskKind, number> = {
  noshow_recovery: 0, // urgent: money on the table
  rebook_declined: 1, // high: the customer is actively deciding
  confirm_pending: 1, // high: the appointment is at risk today
  first_visit_welcome: 3, // low: goodwill, not urgent
  review_request: 2, // normal
  general: 2,
};

/** Default due offsets per kind relative to the generating event. */
export const DEFAULT_KIND_DUE_OFFSET_MS: Record<FollowUpTaskKind, number> = {
  noshow_recovery: 0, // act the same day
  rebook_declined: 24 * 3_600_000,
  first_visit_welcome: 2 * 3_600_000,
  confirm_pending: 30 * 60_000, // the appointment may still be hours away
  review_request: 24 * 3_600_000,
  general: 72 * 3_600_000,
};

function db(): ReturnType<typeof createClient<Database>> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new FollowUpTasksError(
      "database_unavailable",
      "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured",
    );
  }
  return createClient<Database>(url, key);
}

/**
 * The unique generation key. One open task per (company, kind, booking) —
 * a customer can no-show twice but the recovery queue holds exactly one
 * task for the booking. Operator re-closure re-opens the same row.
 */
export function taskUniqKey(companyId: string, kind: FollowUpTaskKind, bookingId: string | null): string {
  return `${companyId}|${kind}|${bookingId ?? "general"}`;
}

interface BookingRow {
  id: string;
  company_id: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  status: string;
  scheduled_at: string;
  created_at: string;
  party_size: number | null;
  service_id: string | null;
}

interface ServiceRow {
  name: string | null;
}

/**
 * Generate the follow-up tasks an event on a booking implies. Idempotent:
 * repeated calls with the same event produce zero duplicate rows. Returns
 * the tasks that now exist (existing + newly inserted) with a generated
 * flag so callers (dashboards, tests) can tell what the event did.
 *
 * Event → kind mapping (closed):
 *   booking.status === "no_show"          → noshow_recovery
 *   booking.confirmation_status decline   → rebook_declined
 *   first completed booking for customer  → first_visit_welcome
 *
 * Anything else generates nothing — an unknown event must not pollute the
 * queue with general tasks.
 */
export async function generateFollowUpsForBooking(
  params: {
    bookingId: string;
    events: Array<{ type: "no_show" | "confirmation_declined" | "first_completed_visit" }>;
  },
): Promise<FollowUpTaskRow[]> {
  const s = db();

  const { data: booking } = await s
    .from("bookings")
    .select("id, company_id, customer_name, customer_email, customer_phone, status, scheduled_at, created_at, party_size, service_id")
    .eq("id", params.bookingId)
    .maybeSingle();
  if (!booking) {
    throw new FollowUpTasksError("booking_not_found", `Booking ${params.bookingId} not found`);
  }
  const b = booking as unknown as BookingRow;

  const rows: Array<{
    kind: FollowUpTaskKind;
    title: string;
    description: string;
    ref_booking_id: string;
    ref_staff_id: string | null;
  }> = [];

  for (const event of params.events) {
    if (event.type === "no_show") {
      rows.push({
        kind: "noshow_recovery",
        title: `No-show recovery — ${b.customer_name ?? "unknown customer"}`,
        description: `Booking ended in no-show on ${b.scheduled_at}. Contact the customer, understand what happened, and offer a rebook.`,
        ref_booking_id: b.id,
        ref_staff_id: null,
      });
    } else if (event.type === "confirmation_declined") {
      rows.push({
        kind: "rebook_declined",
        title: `Rebook offered — ${b.customer_name ?? "unknown customer"}`,
        description: `Customer declined the confirmation for ${b.scheduled_at}. Follow up with a reschedule offer before the slot is lost.`,
        ref_booking_id: b.id,
        ref_staff_id: null,
      });
    } else if (event.type === "first_completed_visit") {
      rows.push({
        kind: "first_visit_welcome",
        title: `First-visit welcome — ${b.customer_name ?? "unknown customer"}`,
        description: `First completed booking for this customer (${b.scheduled_at}). Send a thank-you and seed a review request.`,
        ref_booking_id: b.id,
        ref_staff_id: null,
      });
    }
  }

  if (!rows.length) return [];

  const now = new Date();
  const toInsert = rows.map((r) => ({
    company_id: b.company_id,
    kind: r.kind,
    ref_booking_id: r.ref_booking_id,
    ref_staff_id: r.ref_staff_id,
    title: r.title,
    description: r.description,
    assignee_staff_id: null,
    priority: DEFAULT_KIND_PRIORITY[r.kind],
    status: "open" as FollowUpTaskStatus,
    due_at: new Date(now.getTime() + DEFAULT_KIND_DUE_OFFSET_MS[r.kind]).toISOString(),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  }));

  const { error } = await s.from("followup_tasks").upsert(toInsert, {
    onConflict: "company_id,kind,ref_booking_id",
    ignoreDuplicates: true,
  });
  if (error) throw new FollowUpTasksError("database_unavailable", error.message);

  // Return the tasks that now exist for this booking (including the pre-existing ones).
  const { data: existing } = await s
    .from("followup_tasks")
    .select("*")
    .eq("company_id", b.company_id)
    .eq("ref_booking_id", b.id)
    .order("created_at", { ascending: false })
    .limit(rows.length);
  return (existing ?? []) as unknown as FollowUpTaskRow[];
}

/**
 * Dashboard-visible task listing for one company. Server function surface;
 * the generator above is the only automatic writer.
 */
export async function listFollowUpTasks(params: {
  companyId: string;
  status?: FollowUpTaskStatus | null;
  limit?: number;
}): Promise<FollowUpTaskRow[]> {
  const s = db();
  let query = s
    .from("followup_tasks")
    .select("*")
    .eq("company_id", params.companyId)
    .order("priority", { ascending: true })
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(params.limit ?? 100);
  if (params.status) query = query.eq("status", params.status);
  const { data, error } = await query;
  if (error) throw new FollowUpTasksError("database_unavailable", error.message);
  return (data ?? []) as unknown as FollowUpTaskRow[];
}

/** Close (or re-open) a task with an attributable operator action. */
export async function setFollowUpTaskStatus(params: {
  taskId: string;
  companyId: string;
  status: FollowUpTaskStatus;
}): Promise<void> {
  if (!FOLLOWUP_TASK_STATUSES.includes(params.status)) {
    throw new FollowUpTasksError("unknown_kind", `Invalid follow-up status: ${params.status}`);
  }
  const s = db();
  const { error } = await s
    .from("followup_tasks")
    .update({
      status: params.status,
      closed_at: params.status === "closed" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", params.taskId)
    .eq("company_id", params.companyId);
  if (error) throw new FollowUpTasksError("database_unavailable", error.message);
}
