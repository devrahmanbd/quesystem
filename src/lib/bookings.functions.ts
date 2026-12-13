import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { Json } from "@/integrations/supabase/types";
import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import { staffAssignmentOrFilter } from "./booking-assignment";
import { resolveCallerCompanyId } from "./company-access";
import { addCompanyDays, companyDayBoundsForDate, companyLocalDateString } from "./decision-deck";
import {
  BOOKING_LIFECYCLE_STATUSES,
  type BookingLifecycleStatus,
  classifyBookingLifecycleFailure,
} from "./booking-lifecycle";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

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
 *
 * WS33 — "assigned to that staff member" means the complete assigned
 * set: the primary staff_id OR any entry in assigned_staff_ids (the
 * multi-staff assignees). Before WS33 the mask keyed off the primary
 * alone, so a secondary assignee saw their own appointment's customer
 * masked. Operational fields (party size, the assigned-staff set
 * itself) are not customer PII and are never masked.
 */
export type BookingNameScope = "company" | "own" | "none";

export function maskBookingRowsForViewer<
  T extends {
    staff_id?: string | null;
    assigned_staff_ids?: string[] | null;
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
      ((row.staff_id != null && row.staff_id === viewerStaffId) ||
        (Array.isArray(row.assigned_staff_ids) && row.assigned_staff_ids.includes(viewerStaffId)));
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
 * WS33 — the complete assigned-staff set for a booking row: the primary
 * staff_id plus every id in assigned_staff_ids, deduplicated, primary
 * first. Pure, so the projection rule is unit-testable.
 */
export function assignedStaffIdsForBooking(row: {
  staff_id?: string | null;
  assigned_staff_ids?: string[] | null;
}): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  const push = (id: string | null | undefined) => {
    if (typeof id === "string" && id.length > 0 && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };
  push(row.staff_id);
  if (Array.isArray(row.assigned_staff_ids)) {
    for (const id of row.assigned_staff_ids) push(id);
  }
  return ids;
}

/** One entry of a booking row's assigned-staff projection (WS33). The
 * display name is operational data (a staff member's name), never
 * customer PII; it is null when the staff row no longer resolves. */
export interface AssignedStaffEntry {
  id: string;
  display_name: string | null;
}

/**
 * WS33 — attach the complete assigned-staff set (ids + display names)
 * to each row. Names come from the company-scoped lookup the caller
 * resolved; the primary's already-embedded staff name is the fallback
 * so a lookup miss never drops the primary's name.
 */
export function attachAssignedStaff<
  T extends {
    staff_id?: string | null;
    assigned_staff_ids?: string[] | null;
    staff?: { display_name: string | null } | null;
  },
>(
  rows: T[],
  displayNameById: ReadonlyMap<string, string | null>,
): (T & { assigned_staff: AssignedStaffEntry[] })[] {
  return rows.map((row) => ({
    ...row,
    assigned_staff: assignedStaffIdsForBooking(row).map((id) => ({
      id,
      display_name:
        displayNameById.get(id) ?? (id === row.staff_id ? (row.staff?.display_name ?? null) : null),
    })),
  }));
}

/**
 * WS33 — resolve display names for every assigned staff id across the
 * given rows in one company-scoped query (the same staff_members table
 * the reads already embed for the primary). Tenant isolation: the
 * lookup is filtered to the caller's company, and the ids themselves
 * come only from that company's already-filtered booking rows.
 */
async function resolveAssignedStaffNames(
  supabaseAdmin: SupabaseClient<Database>,
  companyId: string,
  rows: { staff_id?: string | null; assigned_staff_ids?: string[] | null }[],
): Promise<Map<string, string | null>> {
  const ids = new Set<string>();
  for (const row of rows) {
    for (const id of assignedStaffIdsForBooking(row)) ids.add(id);
  }
  const nameById = new Map<string, string | null>();
  if (ids.size === 0) return nameById;
  const { data, error } = await supabaseAdmin
    .from("staff_members")
    .select("id, display_name")
    .eq("company_id", companyId)
    .in("id", [...ids]);
  if (error) throw error;
  for (const member of data ?? []) {
    nameById.set(member.id as string, (member.display_name as string | null) ?? null);
  }
  return nameById;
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
  supabase: SupabaseClient<Database>,
  userId: string,
  companyId: string,
): Promise<{ scope: BookingNameScope; viewerStaffId: string | null }> {
  const [{ data: ownedCompany }, { data: isSuperAdmin }] = await Promise.all([
    supabase
      .from("companies")
      .select("id")
      .eq("id", companyId)
      .eq("owner_id", userId)
      .maybeSingle(),
    supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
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

/**
 * Booking queue pagination (queue-reliability fix, 2026-12-04).
 *
 * The queue previously ordered by scheduled_at DESC and applied the
 * caller's limit (max 100) with no pagination: the rows returned were
 * the 100 bookings with the LATEST scheduled_at company-wide, so
 * whenever a company held more than 100 bookings scheduled further
 * out, the soonest actionable bookings never reached the client and
 * silently disappeared from the Bookings page. Rows sharing a
 * scheduled_at also had no stable order at the cap boundary.
 *
 * The queue is now a keyset-paginated walk in a deterministic total
 * order — scheduled_at ASC (soonest first), id ASC as the unique
 * tiebreaker. Each page is bounded (limit ≤ BOOKING_QUEUE_MAX_PAGE,
 * with one lookahead row fetched to decide whether a next page
 * exists), the exact company total rides along, and `nextCursor` is
 * null exactly when the walk is complete: a consumer can page through
 * the ENTIRE queue with no silent drops, no duplicates, and no
 * unbounded fetch.
 */
export const BOOKING_QUEUE_MAX_PAGE = 100;

export interface BookingQueueCursor {
  scheduled_at: string;
  id: string;
}

export const bookingQueueInputSchema = z.object({
  limit: z.number().int().min(1).max(BOOKING_QUEUE_MAX_PAGE).default(BOOKING_QUEUE_MAX_PAGE),
  day: CompanyLocalDateSchema.optional(),
  status: z.enum(BOOKING_LIFECYCLE_STATUSES).optional(),
  serviceId: z.string().uuid().optional(),
  professionalId: z.string().uuid().optional(),
  locationId: z.union([z.string().uuid(), z.literal("unassigned")]).optional(),
  cursor: z
    .object({ scheduled_at: z.string().datetime({ offset: true }), id: z.string().uuid() })
    .optional(),
});

export interface BookingQueuePage {
  /** This page's rows in queue order, D7-masked like before. */
  rows: BookingRangeRow[];
  /** Exact count of matching bookings in the caller's company. */
  total: number;
  /** Rows in this page (rows.length). */
  returned: number;
  /** Cursor for the next page, or null when the walk is complete. */
  nextCursor: BookingQueueCursor | null;
}

/** The queue's total order: earliest appointment first, id as the
 * unique tiebreaker. Pure, so the walk semantics are unit-testable. */
export function compareBookingQueueRows(
  a: { scheduled_at: string; id: string },
  b: { scheduled_at: string; id: string },
): number {
  if (a.scheduled_at !== b.scheduled_at) return a.scheduled_at < b.scheduled_at ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/** True when `row` sorts strictly after `cursor` in queue order.
 * Pure — mirrors the keyset filter the handler issues to PostgREST. */
export function isBookingRowAfterCursor(
  row: { scheduled_at: string; id: string },
  cursor: BookingQueueCursor,
): boolean {
  return compareBookingQueueRows(row, cursor) > 0;
}

export function bookingQueueCursorOf(row: {
  scheduled_at: string;
  id: string;
}): BookingQueueCursor {
  return { scheduled_at: row.scheduled_at, id: row.id };
}

/** Split a limit+1 fetch (already in queue order) into the page and
 * the next cursor. Pure. nextCursor is null exactly when no lookahead
 * row exists, i.e. the walk is complete. */
/** The PostgREST or-filter that selects rows strictly after the
 * cursor in queue order. The timestamp is canonicalized to the UTC
 * `Z` form: the `+00:00` offset form PostgREST returns must never
 * reach the filter raw — an unencoded `+` decodes to a space in the
 * query string and Postgres rejects the timestamp (SQLSTATE 22007),
 * which is exactly how a naive cursor breaks page 2. */
export function bookingQueueCursorFilter(cursor: BookingQueueCursor): string {
  const utc = new Date(cursor.scheduled_at).toISOString();
  // Date normalizes the time zone at millisecond precision. PostgreSQL can
  // return smaller fractions, which must still participate in the keyset.
  const subMilliseconds = cursor.scheduled_at.match(/\.\d{3}(\d+)/)?.[1] ?? "";
  const ts = utc.slice(0, -1) + subMilliseconds + "Z";
  return `scheduled_at.gt.${ts},and(scheduled_at.eq.${ts},id.gt.${cursor.id})`;
}

export function deriveBookingQueuePage<T extends { scheduled_at: string; id: string }>(
  fetched: T[],
  limit: number,
): { pageRows: T[]; nextCursor: BookingQueueCursor | null } {
  if (fetched.length <= limit) return { pageRows: fetched, nextCursor: null };
  const pageRows = fetched.slice(0, limit);
  return { pageRows, nextCursor: bookingQueueCursorOf(pageRows[pageRows.length - 1]) };
}

export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => bookingQueueInputSchema.parse(data ?? {}))
  .handler(async ({ data: input, context }): Promise<BookingQueuePage> => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: canView, error: authorizationError } = await context.supabase.rpc(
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
    // Keyset page in queue order (scheduled_at ASC, id ASC): the cursor
    // predicate is applied in the query itself, one lookahead row
    // decides nextCursor, and the exact company total rides along —
    // the same count-exact pattern as listBookingsInRange.
    const filters = {
      ...(input.status && { status: input.status }),
      ...(input.serviceId && { service_id: input.serviceId }),
    };
    let pageQuery = supabaseAdmin
      .from("bookings")
      .select(
        "id, staff_id, location_id, assigned_staff_ids, party_size, total_cents, customer_name, customer_email, customer_phone, question_answers, scheduled_at, created_at, status, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)",
      )
      .eq("company_id", companyId)
      .match(filters)
      .order("scheduled_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(input.limit + 1);
    let countQuery = supabaseAdmin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .match(filters);
    if (input.day) {
      const { data: company, error } = await context.supabase
        .from("companies")
        .select("timezone")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      const { startIso, endIso } = companyDayBoundsForDate(company?.timezone ?? null, input.day);
      pageQuery = pageQuery.gte("scheduled_at", startIso).lt("scheduled_at", endIso);
      countQuery = countQuery.gte("scheduled_at", startIso).lt("scheduled_at", endIso);
    }
    if (input.locationId === "unassigned") {
      pageQuery = pageQuery.is("location_id", null);
      countQuery = countQuery.is("location_id", null);
    } else if (input.locationId) {
      pageQuery = pageQuery.eq("location_id", input.locationId);
      countQuery = countQuery.eq("location_id", input.locationId);
    }
    const cursorFilter = input.cursor ? bookingQueueCursorFilter(input.cursor) : null;
    if (input.professionalId) {
      const professional = staffAssignmentOrFilter(input.professionalId);
      countQuery = countQuery.or(professional);
      pageQuery = pageQuery.or(
        cursorFilter ? `and(or(${professional}),or(${cursorFilter}))` : professional,
      );
    } else if (cursorFilter) {
      pageQuery = pageQuery.or(cursorFilter);
    }
    const [{ data: rows, error }, { count: total, error: countError }] = await Promise.all([
      pageQuery,
      countQuery,
    ]);
    if (error) throw error;
    if (countError) throw countError;
    const { pageRows, nextCursor } = deriveBookingQueuePage(rows ?? [], input.limit);
    // WS33 — project party_size + the complete assigned-staff set
    // (primary + assigned_staff_ids, with display names) alongside the
    // D7 mask, whose "own" test now covers the full assignee set.
    const displayNameById = await resolveAssignedStaffNames(supabaseAdmin, companyId, pageRows);
    return {
      rows: maskBookingRowsForViewer(
        attachAssignedStaff(pageRows, displayNameById),
        scope,
        viewerStaffId,
      ) as BookingRangeRow[],
      total: typeof total === "number" ? total : pageRows.length,
      returned: pageRows.length,
      nextCursor,
    };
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
  const lastIso = last && typeof last.scheduled_at === "string" ? last.scheduled_at : null;
  const firstIncomplete =
    lastIso !== null ? companyLocalDateString(timezone, new Date(lastIso)) : from;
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
  location_id?: string | null;
  staff_id: string | null;
  /** Every assignee id stored on the booking (WS33); may be empty. */
  assigned_staff_ids: string[];
  /** The complete assigned-staff set with display names (WS33):
   * assigned_staff_ids plus the primary staff_id when not already
   * present, deduplicated, primary first. */
  assigned_staff: AssignedStaffEntry[];
  /** Party size booked for the appointment (WS33). */
  party_size: number;
  /** Persisted booking total in cents (bookings.total_cents). The Bookings
   * directory Fee column renders this real value; 0 means no fee was
   * recorded on the booking and renders as an em dash, never a price
   * derived from the service's current price. */
  total_cents: number;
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
  professionalId: z.string().uuid().optional(),
  locationId: z.union([z.string().uuid(), z.literal("unassigned")]).optional(),
});

export const listBookingsInRange = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => bookingRangeInput.parse(data))
  .handler(async ({ data: input, context }): Promise<BookingRangeResult> => {
    assertBookingRange(input.from, input.to);
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: canView, error: authorizationError } = await context.supabase.rpc(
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
    let pageQuery = supabaseAdmin
      .from("bookings")
      .select(
        "id, staff_id, location_id, assigned_staff_ids, party_size, total_cents, customer_name, customer_email, customer_phone, question_answers, scheduled_at, created_at, status, operation_version, service:services(name, duration_minutes), staff:staff_members(display_name)",
      )
      .eq("company_id", companyId)
      .gte("scheduled_at", bounds.startIso)
      .lt("scheduled_at", bounds.endIso)
      .order("scheduled_at", { ascending: true })
      .limit(BOOKING_RANGE_MAX_ROWS);
    let countQuery = supabaseAdmin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .gte("scheduled_at", bounds.startIso)
      .lt("scheduled_at", bounds.endIso);
    if (input.professionalId) {
      const assignment = staffAssignmentOrFilter(input.professionalId);
      pageQuery = pageQuery.or(assignment);
      countQuery = countQuery.or(assignment);
    }
    if (input.locationId === "unassigned") {
      pageQuery = pageQuery.is("location_id", null);
      countQuery = countQuery.is("location_id", null);
    } else if (input.locationId) {
      pageQuery = pageQuery.eq("location_id", input.locationId);
      countQuery = countQuery.eq("location_id", input.locationId);
    }
    const [{ data: rows, error }, { count: total, error: countError }] = await Promise.all([
      pageQuery,
      countQuery,
    ]);
    if (error) throw error;
    if (countError) throw countError;
    const returnedRows = Array.isArray(rows) ? rows : [];
    // WS33 — same projection as listMyBookings: party_size rides the
    // select above; the complete assigned-staff set is attached here
    // so the two reads keep returning the same row shape.
    const displayNameById = await resolveAssignedStaffNames(supabaseAdmin, companyId, returnedRows);
    const projectedRows = attachAssignedStaff(returnedRows, displayNameById);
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
      rows: maskBookingRowsForViewer(projectedRows, scope, viewerStaffId),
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("companies")
      .select("timezone, default_currency")
      .eq("id", companyId)
      .maybeSingle();
    if (error) throw error;
    const timezone = (data as { timezone?: unknown } | null)?.timezone;
    const currency = (data as { default_currency?: unknown } | null)?.default_currency;
    return {
      timezone: typeof timezone === "string" ? timezone : null,
      // Additive: the Bookings directory formats the persisted booking
      // total (total_cents) in the company currency; bookings carry no
      // currency column of their own.
      currency: typeof currency === "string" && currency.length > 0 ? currency : null,
    };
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => transitionInput.parse(data))
  .handler(async ({ data, context }) => {
    await myCompanyId(context.supabase, context.userId);
    const { data: updated, error } = await context.supabase.rpc("transition_booking_for_operator", {
      _booking_id: data.id,
      _expected_version: data.expectedVersion,
      _next_status: data.status,
      _operation_id: data.operationId,
    });
    if (error) {
      const kind = classifyBookingLifecycleFailure(error.message);
      if (error.code === "40001" || error.code === "PT409")
        throw new Error("BOOKING_VERSION_CONFLICT");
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => rescheduleInput.parse(data))
  .handler(async ({ data, context }) => {
    await myCompanyId(context.supabase, context.userId);
    const newStart = new Date(data.scheduledAt).getTime();
    if (Number.isNaN(newStart)) throw new Error("BOOKING_TRANSITION_INVALID");
    // reschedule_booking_for_operator is absent from the generated
    // Functions union (stale generated types); it RETURNS TABLE, so
    // the result is a one-row array (see 20261127120000).
    const { data: updatedRaw, error } = await context.supabase.rpc(
      "reschedule_booking_for_operator" as never,
      {
        _booking_id: data.id,
        _expected_version: data.expectedVersion,
        _scheduled_at: new Date(newStart).toISOString(),
        _operation_id: data.operationId,
      } as never,
    );
    if (error) {
      if (error.code === "40001" || error.code === "PT409")
        throw new Error("BOOKING_VERSION_CONFLICT");
      if (error.code === "42501") throw new Error("BOOKING_TRANSITION_FORBIDDEN");
      if (error.code === "22023") throw new Error("BOOKING_TRANSITION_INVALID");
      throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    }
    type RescheduleOperatorRow = {
      id: string;
      status: BookingLifecycleStatus;
      operation_version: number;
      scheduled_at: string;
      confirm_deadline: string | null;
      cancelled_at: string | null;
      cancel_reason: string | null;
      updated_at: string;
    };
    const row = (Array.isArray(updatedRaw)
      ? updatedRaw[0]
      : updatedRaw) as unknown as RescheduleOperatorRow | null;
    if (!row?.id) throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    return row;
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
// set (migration 20261128100000) — the booking's primary-staff
// offered set with the booking itself excluded (owner decision
// 2026-11-28, "Let the booking ignore itself", migration
// 20261128090000), intersected inside SQL with the arithmetic
// evaluator over ALL assigned staff, exactly as the mutation
// composes its two slot checks. No false offers: an instant a
// non-primary assignee cannot serve is not listed. The endpoint is
// advisory: the mutation remains the concurrency authority and
// re-validates under lock, so a slot taken after the picker loaded
// still refuses with no lifecycle write.
//
// WS12 (migration 20261128110000): authorization, derivation and
// the parity computation all happen inside ONE protected RPC,
// get_reschedule_offered_slots_for_operator, which enforces the
// mutation's own (member OR super_admin) AND bookings.edit gate
// against the booking's company inside SQL. WS11 composed a gated
// context lookup with the parity helper from this layer — but the
// helper was itself EXECUTE-granted to authenticated, so any
// authenticated caller could bypass the lookup and probe any
// tenant's availability directly through PostgREST. The helpers
// are now revoked from every client role, the context function is
// dropped, and this layer only maps the protected RPC's outcome:
// a delegated operator who is not the assigned staff member is
// served, and an unauthorized caller learns nothing beyond
// BOOKING_NOT_FOUND. There is deliberately NO fallback to the
// public getAvailableSlots path: cases the contract cannot express
// return an explicit unsupported result instead.

export const rescheduleOfferedSlotsInputSchema = z
  .object({
    bookingId: z.string().uuid(),
    date: CompanyLocalDateSchema, // YYYY-MM-DD (company-local day)
  })
  .strict();

export type RescheduleSlotsUnsupportedReason =
  "booking_not_reschedulable" | "event_booking" | "no_primary_staff";

export type RescheduleOfferedSlotsResult =
  | { supported: true; slots: string[] }
  | { supported: false; reason: RescheduleSlotsUnsupportedReason };

/**
 * Core of getRescheduleOfferedSlots, exported so the outcome
 * mapping and payload shape are unit-testable with a fake client
 * (the pattern used by resolveBookingNameScope above).
 *
 * Authorization, derivation and the parity computation are all
 * enforced inside the single protected RPC
 * get_reschedule_offered_slots_for_operator (migration
 * 20261128110000): it performs the operator mutation's exact gate
 * — (super_admin OR is_company_member) AND has_permission
 * 'bookings.edit', judged against the BOOKING's company — derives
 * every availability input from the booking, and returns NULL for
 * a missing booking and for an unauthorized caller alike. WS11
 * composed a gated context lookup with an arbitrary-parameter
 * parity helper from this layer; the helper's own EXECUTE grant
 * to authenticated made that composition unenforceable against
 * direct PostgREST callers, so the helpers are now internal and
 * the context function is dropped. Not-found and not-authorized
 * are deliberately indistinguishable here: both surface as
 * BOOKING_NOT_FOUND, so the endpoint cannot be used to enumerate
 * other tenants' bookings. The userId argument is retained for
 * signature stability; the definer reads the caller from
 * auth.uid() on the caller's own session, so no client-supplied
 * identity is trusted.
 */
export async function resolveRescheduleOfferedSlots(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: { bookingId: string; date: string },
): Promise<RescheduleOfferedSlotsResult> {
  void userId;
  // One protected round trip. The definer answers NULL for a
  // missing booking, a booking in another tenant, and a caller
  // without bookings.edit — one indistinguishable not-found.
  // get_reschedule_offered_slots_for_operator is absent from the
  // generated Functions union (stale generated types); it RETURNS
  // jsonb: { supported, slots? | reason? } (see 20261128110000).
  const { data: slotsRaw, error } = await supabase.rpc(
    "get_reschedule_offered_slots_for_operator" as never,
    {
      _booking_id: input.bookingId,
      _local_date: input.date,
    } as never,
  );
  if (error) throw new Error("BOOKING_SLOTS_UNAVAILABLE");
  const data = slotsRaw as unknown as {
    supported?: boolean;
    slots?: string[];
    reason?: string;
  } | null;
  if (data === null || data === undefined) throw new Error("BOOKING_NOT_FOUND");
  if (data.supported === true && Array.isArray(data.slots)) {
    // Offered timestamps only — the definer returns nothing else.
    return { supported: true, slots: data.slots };
  }
  if (
    data.supported === false &&
    (data.reason === "booking_not_reschedulable" ||
      data.reason === "event_booking" ||
      data.reason === "no_primary_staff")
  ) {
    return { supported: false, reason: data.reason };
  }
  // A payload outside the contract: fail closed, never guess.
  throw new Error("BOOKING_SLOTS_UNAVAILABLE");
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => rescheduleOfferedSlotsInputSchema.parse(data))
  .handler(async ({ data, context }) => {
    return resolveRescheduleOfferedSlots(context.supabase, context.userId, data);
  });
