import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import { resolveCallerCompanyId } from "./company-access";
import {
  addCompanyDays,
  companyDayBoundsForDate,
  companyLocalDateString,
} from "./decision-deck";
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

/**
 * D7 — resolve the viewer's name scope for a bookings read. Owner or super
 * admin sees the company unmasked; anyone else must resolve to a staff row
 * in this company and sees only their own appointments' customers; an
 * unresolvable identity masks every row (fail closed). Shared by
 * listMyBookings and listBookingsInRange so the two reads can never drift
 * on who sees what. Masking is a visibility rule inside the existing
 * permission model — no grant or RLS access is widened here.
 */
export async function resolveBookingNameScope(
  supabase: any,
  userId: string,
  companyId: string,
): Promise<{ scope: BookingNameScope; viewerStaffId: string | null }> {
  const [{ data: ownedCompany }, { data: isSuperAdmin }] = await Promise.all([
    supabase.from("companies").select("id").eq("id", companyId).eq("owner_id", userId).maybeSingle(),
    (supabase as any).rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);
  if (ownedCompany || isSuperAdmin === true) {
    return { scope: "company", viewerStaffId: null };
  }
  const { data: staffRow, error: staffError } = await supabase
    .from("staff_members")
    .select("id")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (staffError) throw staffError;
  if (staffRow?.id) {
    return { scope: "own", viewerStaffId: staffRow.id as string };
  }
  return { scope: "none", viewerStaffId: null };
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
    // way the Customers page does (see resolveBookingNameScope above).
    const { scope, viewerStaffId } = await resolveBookingNameScope(
      context.supabase,
      context.userId,
      companyId,
    );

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
 * Calendar Day/Week/Month range read (P1, 2026-11-25). The calendar had no
 * range query: Month/Week/Day were three renderings of one unfiltered
 * listMyBookings call capped at the 100 most recent bookings company-wide,
 * so navigating months never fetched that month and booking 101 silently
 * left every view. This function is the range-scoped replacement: the
 * caller asks for company-local dates [from, to] and gets that range,
 * chronological, with the same D7 masking and the same company resolution
 * + can_view_booking_queue gate as listMyBookings. listMyBookings is
 * unchanged (the Bookings page consumes it).
 *
 * Cap: BOOKING_RANGE_MAX_ROWS rows per range (not per company), with an
 * explicit truncation indicator — never a silent drop. When the guard is
 * hit, `truncated` is true, `total` is the exact count in the range, and
 * `truncatedDays` names the company-local days whose data may be
 * incomplete (from the last returned row's day through `to` — the ASC
 * order means the dropped rows are the latest in the range). The UI
 * renders "Showing N of M" from these fields; it never has to guess.
 */
export const BOOKING_RANGE_MAX_ROWS = 500;
/** A range may span at most 62 company-local days (two months: a month
 * view plus its lead/trail cells is at most 42 days). Wider asks are
 * rejected rather than silently truncated. */
export const BOOKING_RANGE_MAX_DAYS = 62;

export interface BookingRangeBounds {
  startIso: string;
  endIso: string;
  timezone: string;
}

/**
 * Absolute [start, end) bounds of a company-local date range: the start
 * of `from` through the end of `to` (the next local midnight after `to`),
 * in the company timezone (invalid/missing zone falls back to UTC, the
 * companyDayBounds rule). Pure, so the timezone-boundary behaviour is
 * unit-testable without a database.
 */
export function bookingRangeBounds(
  timezone: string | null,
  from: string,
  to: string,
): BookingRangeBounds {
  const start = companyDayBoundsForDate(timezone, from);
  const end = companyDayBoundsForDate(timezone, to);
  return { startIso: start.startIso, endIso: end.endIso, timezone: start.timezone };
}

/** Ordering + span rule for a range input. Throws on from > to or on a
 * span wider than BOOKING_RANGE_MAX_DAYS days. Pure and unit-tested. */
export function assertBookingRange(from: string, to: string): void {
  if (from > to) throw new Error("BOOKING_RANGE_INVALID");
  const fromMs = Date.parse(`${from}T12:00:00.000Z`);
  const toMs = Date.parse(`${to}T12:00:00.000Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    throw new Error("BOOKING_RANGE_INVALID");
  }
  const spanDays = Math.round((toMs - fromMs) / 86_400_000) + 1;
  if (spanDays > BOOKING_RANGE_MAX_DAYS) throw new Error("BOOKING_RANGE_TOO_WIDE");
}

/**
 * Truncation derivation for a range read. `rows` are the returned rows in
 * ASC order, `total` the exact count in the range. Truncated exactly when
 * the exact total exceeds the rows returned; the incomplete days run from
 * the last returned row's company day through `to`. Pure and unit-tested.
 */
export function deriveRangeTruncation(params: {
  rows: { scheduled_at?: string | null }[];
  total: number;
  from: string;
  to: string;
  timezone: string;
}): { truncated: boolean; truncatedDays: string[] } {
  const { rows, total, from, to, timezone } = params;
  if (total <= rows.length) return { truncated: false, truncatedDays: [] };
  const last = rows.length > 0 ? rows[rows.length - 1] : null;
  const lastIso =
    last && typeof last.scheduled_at === "string" ? last.scheduled_at : null;
  const firstIncomplete =
    lastIso !== null
      ? companyLocalDateString(timezone, new Date(lastIso))
      : from;
  const days: string[] = [];
  let day = firstIncomplete;
  for (let guard = 0; guard <= BOOKING_RANGE_MAX_DAYS && day <= to; guard += 1) {
    days.push(day);
    day = addCompanyDays(day, 1);
  }
  return { truncated: true, truncatedDays: days };
}

/** One row of a range read — the same projection listMyBookings returns
 * (customer fields D7-masked by the caller), typed JSON-safe for the wire
 * (question_answers is the generated Json type, which the server-function
 * serializer accepts). */
export interface BookingRangeRow {
  id: string;
  staff_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  question_answers: Json;
  scheduled_at: string;
  created_at: string;
  status: string;
  operation_version: number;
  service: { name: string | null; duration_minutes: number | null } | null;
  staff: { display_name: string | null } | null;
}

export interface BookingRangeResult {
  /** Requested company-local start date (YYYY-MM-DD). */
  from: string;
  /** Requested company-local end date (YYYY-MM-DD). */
  to: string;
  /** Company timezone the bounds were computed in (UTC fallback). */
  timezone: string;
  /** Bookings in [from, to], chronological, D7-masked like listMyBookings. */
  rows: BookingRangeRow[];
  /** Exact count of bookings in the range (all statuses). */
  total: number;
  /** Rows actually returned (rows.length). */
  returned: number;
  /** True when the per-range guard cut rows off (total > returned). */
  truncated: boolean;
  /** Company-local days whose data may be incomplete when truncated. */
  truncatedDays: string[];
}

const bookingRangeInput = z.object({
  from: CompanyLocalDateSchema,
  to: CompanyLocalDateSchema,
});

export const listBookingsInRange = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => bookingRangeInput.parse(data))
  .handler(async ({ data: input, context }): Promise<BookingRangeResult> => {
    assertBookingRange(input.from, input.to);
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: canView, error: authorizationError } = await (context.supabase as any).rpc(
      "can_view_booking_queue",
      { _company_id: companyId },
    );
    if (authorizationError) throw new Error("BOOKING_OPERATIONS_UNAVAILABLE");
    if (!canView) throw new Error("BOOKING_TRANSITION_FORBIDDEN");

    const { scope, viewerStaffId } = await resolveBookingNameScope(
      context.supabase,
      context.userId,
      companyId,
    );
    const { data: company, error: companyError } = await context.supabase
      .from("companies")
      .select("timezone")
      .eq("id", companyId)
      .maybeSingle();
    if (companyError) throw companyError;
    const timezone =
      typeof (company as { timezone?: unknown } | null)?.timezone === "string"
        ? ((company as { timezone: string }).timezone as string)
        : null;
    const bounds = bookingRangeBounds(timezone, input.from, input.to);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The permission check above authorizes the operational queue. Only
    // the projected, viewer-masked rows leave this server function.
    // The exact count rides along so a capped range can say "N of M"
    // instead of silently dropping the latest bookings in the range.
    const [{ data: rows, error }, { count: total, error: countError }] = await Promise.all([
      supabaseAdmin
        .from("bookings")
        .select("id, staff_id, customer_name, customer_email, customer_phone, question_answers, scheduled_at, created_at, status, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)")
        .eq("company_id", companyId)
        .gte("scheduled_at", bounds.startIso)
        .lt("scheduled_at", bounds.endIso)
        .order("scheduled_at", { ascending: true })
        .limit(BOOKING_RANGE_MAX_ROWS),
      supabaseAdmin
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId)
        .gte("scheduled_at", bounds.startIso)
        .lt("scheduled_at", bounds.endIso),
    ]);
    if (error) throw error;
    if (countError) throw countError;
    const returnedRows = Array.isArray(rows) ? rows : [];
    const exactTotal = typeof total === "number" ? total : returnedRows.length;
    const { truncated, truncatedDays } = deriveRangeTruncation({
      rows: returnedRows as { scheduled_at?: string | null }[],
      total: exactTotal,
      from: input.from,
      to: input.to,
      timezone: bounds.timezone,
    });
    return {
      from: input.from,
      to: input.to,
      timezone: bounds.timezone,
      rows: maskBookingRowsForViewer(returnedRows, scope, viewerStaffId),
      total: exactTotal,
      returned: returnedRows.length,
      truncated,
      truncatedDays,
    };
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

// ─── Operator-scoped reschedule offered slots ────────────────────────
//
// The picker contract Codex's operator-reschedule component asked for
// (handoff follow-up, 2026-11-27): offered slots for a reschedule,
// derived from the BOOKING, never from client-supplied company /
// service / staff / party-size values. Input is exactly
// { bookingId, date } — the schema is strict, so a client that tries
// to pass its own companyId/serviceId/staffId is rejected outright
// instead of silently overriding the derivation.
//
// Semantics are identical to the final mutation
// (reschedule_booking_for_operator): the offered set is the parity
// set computed by reschedule_offered_slots_authoritative (migration
// 20261128100000) — the booking's primary-staff offered set with the
// booking itself excluded (owner decision 2026-11-28, "Let the
// booking ignore itself", migration 20261128090000), intersected
// inside SQL with the arithmetic evaluator over ALL assigned staff,
// exactly as the mutation composes its two slot checks. No false
// offers: an instant a non-primary assignee cannot serve is not
// listed. The endpoint is advisory: the mutation remains the
// concurrency authority and re-validates under lock, so a slot taken
// after the picker loaded still refuses with no lifecycle write.
//
// The booking context comes from the SECURITY DEFINER lookup
// get_reschedule_booking_context (migration 20261128100000), which
// enforces the mutation's own (member OR super_admin) AND
// bookings.edit gate against the booking's company — so a delegated
// operator who is not the assigned staff member is served (the
// caller's RLS view of bookings would hide the row from them), and
// an unauthorized caller learns nothing beyond BOOKING_NOT_FOUND.
// There is deliberately NO fallback to the public getAvailableSlots
// path: cases the contract cannot express return an explicit
// unsupported result instead.

export const rescheduleOfferedSlotsInputSchema = z
  .object({
    bookingId: z.string().uuid(),
    date: CompanyLocalDateSchema, // YYYY-MM-DD (company-local day)
  })
  .strict();

export type RescheduleSlotsUnsupportedReason =
  | "booking_not_reschedulable"
  | "event_booking"
  | "no_primary_staff";

export type RescheduleOfferedSlotsResult =
  | { supported: true; slots: string[] }
  | { supported: false; reason: RescheduleSlotsUnsupportedReason };

/**
 * Core of getRescheduleOfferedSlots, exported so the derivation,
 * permission matrix and payload shape are unit-testable with a fake
 * client (the pattern used by resolveBookingNameScope above).
 *
 * Authorization is enforced inside the SECURITY DEFINER lookup
 * get_reschedule_booking_context (migration 20261128100000): it
 * performs the operator RPC's exact gate — (super_admin OR
 * is_company_member) AND has_permission 'bookings.edit', judged
 * against the BOOKING's company — and returns the derivation fields
 * only when the caller passes. WS10 read the booking through the
 * caller's RLS client instead, which the privacy boundary
 * (20261124000000) restricts to owners/super admins and ASSIGNED
 * staff, so a delegated non-assigned operator with bookings.edit
 * was wrongly told BOOKING_NOT_FOUND while the mutation would have
 * served them. Not-found and not-authorized are deliberately
 * indistinguishable here: both surface as BOOKING_NOT_FOUND, so the
 * endpoint cannot be used to enumerate other tenants' bookings.
 * The userId argument is retained for signature stability; the
 * definer reads the caller from auth.uid() on the caller's own
 * session, so no client-supplied identity is trusted.
 */
export async function resolveRescheduleOfferedSlots(
  supabase: any,
  userId: string,
  input: { bookingId: string; date: string },
): Promise<RescheduleOfferedSlotsResult> {
  void userId;
  // Privileged narrow lookup: scheduling fields only, never customer
  // columns. The definer returns no row for a missing booking, a
  // booking in another tenant, or a caller without bookings.edit —
  // one indistinguishable not-found for all three.
  const { data: contextRows, error: contextError } = await supabase.rpc(
    "get_reschedule_booking_context",
    { _booking_id: input.bookingId },
  );
  if (contextError) throw new Error("BOOKING_SLOTS_UNAVAILABLE");
  const booking = Array.isArray(contextRows) ? contextRows[0] : contextRows;
  if (!booking) throw new Error("BOOKING_NOT_FOUND");

  // Shape gates — only reached by callers the definer authorized for
  // this tenant. The operator mutation accepts pending/confirmed
  // only; anything else has no reschedule picker.
  if (booking.status !== "pending" && booking.status !== "confirmed") {
    return { supported: false, reason: "booking_not_reschedulable" };
  }
  if (booking.service_is_event) {
    return { supported: false, reason: "event_booking" };
  }
  // The offered set is anchored on the primary staff member — the
  // same basis the mutation's offered-set check uses. A booking with
  // no primary staff member has no offered set to serve; say so
  // explicitly rather than guessing a staff member.
  if (!booking.staff_id) {
    return { supported: false, reason: "no_primary_staff" };
  }

  // Parity offered set (WS11): the primary staff member's
  // self-excluded offered set, intersected inside SQL with the
  // arithmetic evaluator over EVERY assignee — the mutation's own
  // two checks, in the mutation's own composition.
  const { data: rows, error: slotsError } = await supabase.rpc(
    "reschedule_offered_slots_authoritative",
    {
      _company_id: booking.company_id,
      _service_id: booking.service_id,
      _primary_staff_id: booking.staff_id,
      _assigned_staff_ids: booking.assigned_staff_ids ?? null,
      _local_date: input.date,
      _party_size: booking.party_size ?? 1,
      _exclude_booking_id: input.bookingId,
    },
  );
  if (slotsError) throw new Error("BOOKING_SLOTS_UNAVAILABLE");
  const list = (rows ?? []) as { start_at: string }[];
  // Offered timestamps only — no staff, service, customer or booking
  // fields ever leave this function.
  return { supported: true, slots: list.map((row) => row.start_at) };
}

/**
 * Offered slots for rescheduling one booking (operator picker).
 * Authenticated; see resolveRescheduleOfferedSlots for the contract.
 * Errors: BOOKING_NOT_FOUND (missing, in another tenant, or the
 * caller lacks bookings.edit there — deliberately
 * indistinguishable), BOOKING_SLOTS_UNAVAILABLE (the lookup or the
 * evaluator failed — fail closed, never a guessed slot).
 */
export const getRescheduleOfferedSlots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => rescheduleOfferedSlotsInputSchema.parse(data))
  .handler(async ({ data, context }) => {
    return resolveRescheduleOfferedSlots(context.supabase, context.userId, data);
  });
