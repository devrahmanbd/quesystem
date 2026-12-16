import { CompanyLocalDateSchema } from "./availability-contract";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { classifyBookingCancellationFailure } from "./booking-cancellation";
import { isBookingAssignedToStaff, staffAssignmentOrFilter } from "./booking-assignment";
import { assertNoAvailabilityOverlap } from "./staff-availability.functions";
import { assertTimeRange } from "./time-window";

/**
 * D1/D2/D-AV1 — server-function registration re-export.
 *
 * TanStack Start only registers a createServerFn in the built server
 * registry when the fn is imported by client-reachable code (a route or
 * a component). The owner availability fns (staff-availability.functions.ts),
 * the time-off fns (staff-time-off.functions.ts), and the business-hours /
 * company-holiday fns (business-hours.functions.ts,
 * company-holidays.functions.ts) had no such importer: the availability
 * ids existed only as SSR stubs and the time-off / business-hours /
 * holiday modules were absent from the built output entirely, so live
 * calls returned the SPA fallback HTML. Until the owner schedule UI
 * (Codex) imports them directly, they are re-exported here: this module
 * is imported by the staff route, which pulls all four modules into the
 * client graph and registers all fifteen fns. Registration is proven by
 * grepping the built server registry for the fn ids (see
 * backend-workflows-evidence.md and availability-authority-evidence.md) —
 * do not remove this re-export without re-running that check.
 */
export {
  listStaffAvailabilityForOwner,
  upsertStaffAvailabilityForOwner,
  deleteStaffAvailabilityForOwner,
} from "./staff-availability.functions";
export {
  listStaffTimeOff,
  upsertStaffTimeOff,
  deleteStaffTimeOff,
  listMyTimeOff,
  upsertMyTimeOff,
  deleteMyTimeOff,
} from "./staff-time-off.functions";
export {
  listBusinessHours,
  upsertBusinessHours,
  deleteBusinessHours,
} from "./business-hours.functions";
export {
  listCompanyHolidays,
  createCompanyHoliday,
  deleteCompanyHoliday,
} from "./company-holidays.functions";

// Get the staff_members row tied to the signed-in user (any company they're staff at)
export const getMyStaffProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("staff_members")
      .select("*, company:companies(id, name, slug, accent_color)")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  });

export const updateMyStaffProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        display_name: z.string().min(1).max(120),
        title: z.string().max(120).nullable().optional(),
        bio: z.string().max(1000).nullable().optional(),
        avatar_url: z.string().max(500).nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: updated, error } = await context.supabase
      .from("staff_members")
      .update(data)
      .eq("user_id", context.userId)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

/**
 * Display-only projection for a staff member's own assigned bookings.
 * Explicit column list: `management_token`, payment/Stripe fields,
 * meeting/google fields, `idempotency_key`, `question_answers` and the
 * `customer_account_id` FK are never selected here. `operation_version`
 * is included so status updates can pass the RPC its version check.
 */
export const STAFF_ASSIGNED_BOOKING_SELECT =
  "id, staff_id, customer_name, customer_email, customer_phone, notes, scheduled_at, status, operation_version, service:services(name, duration_minutes), location:locations(name)";

export const listMyAssignedBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) return [];
    const { data, error } = await context.supabase
      .from("bookings")
      .select(STAFF_ASSIGNED_BOOKING_SELECT)
      // Complete assignment model: primary staff_id OR secondary
      // membership in assigned_staff_ids (D7 / WS33 parity). A
      // primary-only filter silently dropped secondary assignments.
      .or(staffAssignmentOrFilter(staff.id))
      .order("scheduled_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data ?? [];
  });

// Default cancel reason for the staff portal's status select, which has
// no reason prompt. It states the channel, not a customer-facing message;
// the actor is recorded separately in the lifecycle audit event. A typed
// reason prompt is a follow-up, not a reason to keep the dead direct
// update. Callers may pass an explicit reason instead.
export const STAFF_PORTAL_DEFAULT_CANCEL_REASON =
  "Cancelled by assigned staff from the staff portal.";

export const updateMyAssignedBookingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["pending", "confirmed", "completed", "cancelled", "no_show"]),
        expectedVersion: z.number().int().min(1),
        operationId: z.string().uuid().optional(),
        reason: z.string().trim().min(1).max(500).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) throw new Error("Not linked to any staff profile.");
    // D7 assignment check: this user-client read returns a row only for
    // the caller's own assigned appointments (surviving "bookings staff
    // read" policy). Anything else fails closed before any RPC is called.
    // The assignment test itself uses the complete model — primary
    // staff_id OR secondary membership in assigned_staff_ids — matching
    // the policy and the WS33 mask parity rule.
    const { data: owned } = await context.supabase
      .from("bookings")
      .select("id, staff_id, assigned_staff_ids")
      .eq("id", data.id)
      .maybeSingle();
    if (!isBookingAssignedToStaff(owned, staff.id)) throw new Error("BOOKING_TRANSITION_FORBIDDEN");
    const operationId = data.operationId ?? crypto.randomUUID();
    if (data.status === "cancelled") {
      const { data: updated, error } = await context.supabase.rpc(
        "cancel_booking_for_authorized_operator",
        {
          _booking_id: data.id,
          _expected_version: data.expectedVersion,
          _operation_id: operationId,
          _reason: data.reason ?? STAFF_PORTAL_DEFAULT_CANCEL_REASON,
        },
      );
      if (error) {
        const kind = classifyBookingCancellationFailure(error.message);
        if (kind === "conflict") throw new Error("BOOKING_CANCELLATION_CONFLICT");
        if (kind === "forbidden") throw new Error("BOOKING_CANCELLATION_FORBIDDEN");
        if (kind === "invalid") throw new Error("BOOKING_CANCELLATION_INVALID");
        throw new Error("BOOKING_CANCELLATION_UNAVAILABLE");
      }
      // The operator RPCs RETURN TABLE; the generated Returns is the
      // untyped Record fallback, which is not server-function
      // serializable. cancel carries the two cancellation_work columns;
      // transition does not (both optional here).
      const row = (Array.isArray(updated) ? updated[0] : updated) as unknown as {
        id: string;
        status: string;
        operation_version: number;
        cancelled_at: string | null;
        cancel_reason: string | null;
        updated_at: string;
        cancellation_work_id?: string | null;
        cancellation_work_status?: string | null;
      } | null;
      if (!row?.id) throw new Error("BOOKING_CANCELLATION_UNAVAILABLE");
      return row;
    }
    const { data: updated, error } = await context.supabase.rpc("transition_booking_for_operator", {
      _booking_id: data.id,
      _expected_version: data.expectedVersion,
      _next_status: data.status,
      _operation_id: operationId,
    });
    if (error) {
      if (error.code === "40001" || error.code === "PT409")
        throw new Error("BOOKING_VERSION_CONFLICT");
      if (error.code === "42501") throw new Error("BOOKING_TRANSITION_FORBIDDEN");
      if (error.code === "22023") throw new Error("BOOKING_TRANSITION_INVALID");
      throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    }
    // The operator RPCs RETURN TABLE; the generated Returns is the
    // untyped Record fallback, which is not server-function
    // serializable. cancel carries the two cancellation_work columns;
    // transition does not (both optional here).
    const row = (Array.isArray(updated) ? updated[0] : updated) as unknown as {
      id: string;
      status: string;
      operation_version: number;
      cancelled_at: string | null;
      cancel_reason: string | null;
      updated_at: string;
      cancellation_work_id?: string | null;
      cancellation_work_status?: string | null;
    } | null;
    if (!row?.id) throw new Error("BOOKING_TRANSITION_UNAVAILABLE");
    return row;
  });

// Availability
export const listMyAvailability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) return [];
    const { data, error } = await context.supabase
      .from("staff_availability")
      .select("*")
      .eq("staff_id", staff.id)
      .is("location_id", null)
      .order("weekday")
      .order("start_time");
    if (error) throw error;
    return data ?? [];
  });

const availInput = z.object({
  id: z.string().uuid().optional(),
  weekday: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
});

export const upsertMyAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => availInput.parse(data))
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) throw new Error("Not linked to any staff profile.");
    // D3: update only when the row exists for this staff member; a
    // supplied id for a nonexistent row inserts (server-generated id)
    // instead of dying on .single() with an opaque PostgREST error.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("staff_availability")
        .select("id")
        .eq("id", data.id)
        .eq("staff_id", staff.id)
        .is("location_id", null)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    // Audit F15: end > start with a clear message (the DB CHECK used to
    // surface this as a raw DB error), and no window overlapping an
    // existing row for the same weekday.
    assertTimeRange(data.start_time, data.end_time, "Availability");
    await assertNoAvailabilityOverlap(
      context.supabase,
      staff.id,
      data.weekday,
      data.start_time,
      data.end_time,
      data.id ?? null,
    );
    // The client-supplied id never reaches the row: on insert the id is
    // generated server-side; on update the row was proven to exist above.
    const { id, ...fields } = data;
    const row = { ...fields, staff_id: staff.id };
    const { data: result, error } = existingId
      ? await context.supabase
          .from("staff_availability")
          .update(row)
          .eq("id", existingId)
          .eq("staff_id", staff.id)
          .is("location_id", null)
          .select()
          .single()
      : await context.supabase.from("staff_availability").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!staff) throw new Error("Not linked to any staff profile.");
    const { error } = await context.supabase
      .from("staff_availability")
      .delete()
      .eq("id", data.id)
      .eq("staff_id", staff.id)
      .is("location_id", null);
    if (error) throw error;
    return { ok: true };
  });

// The signed-in professional's catalogue follows company-wide service assignment.
// Location labels are display metadata. Slot eligibility stays with booking authority.
export const listMyAssignedServices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: membership, error: membershipError } = await supabase
      .from("company_members")
      .select("company_id")
      .eq("user_id", userId)
      .eq("role", "staff")
      .maybeSingle();
    if (membershipError) throw new Error("Your staff workspace could not be verified.");
    if (!membership) return null;

    const companyId = membership.company_id;
    const { data: professional, error: professionalError } = await supabase
      .from("staff_members")
      .select("id, display_name")
      .eq("company_id", companyId)
      .eq("user_id", userId)
      .maybeSingle();
    if (professionalError) throw new Error("Your staff profile could not be loaded.");
    if (!professional) return null;

    const { data: services, error } = await supabase
      .from("services")
      .select(
        "id, name, description, duration_minutes, buffer_before_min, buffer_after_min, price_cents, currency, is_active, location_id",
      )
      .eq("company_id", companyId)
      .or(`assigned_staff_ids.cs.{${professional.id}},assigned_staff_ids.eq.{}`)
      .order("sort_order");
    if (error) throw new Error("Your services could not be loaded.");
    const locationIds = [
      ...new Set((services ?? []).flatMap((service) => service.location_id ?? [])),
    ];
    const { data: locations, error: locationError } = locationIds.length
      ? await supabase
          .from("locations")
          .select("id, name")
          .eq("company_id", companyId)
          .in("id", locationIds)
      : { data: [], error: null };
    if (locationError) throw new Error("Your listed service locations could not be loaded.");
    const namesById = new Map((locations ?? []).map((location) => [location.id, location.name]));
    return {
      professionalName: professional.display_name,
      services: (services ?? []).map(({ location_id, ...service }) => ({
        ...service,
        locationName: location_id ? (namesById.get(location_id) ?? null) : null,
      })),
    };
  });

export const getMyStaffSchedule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        date: CompanyLocalDateSchema.optional(),
        days: z.union([z.literal(1), z.literal(7)]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: staff, error: staffError } = await supabase
      .from("staff_members")
      .select("id, company_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (staffError) throw new Error("Your staff profile could not be loaded.");
    if (!staff) return null;

    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("timezone")
      .eq("id", staff.company_id)
      .single();
    if (companyError) throw new Error("The company time zone could not be loaded.");

    const { addCompanyDays, companyDayBoundsForDate, companyLocalDateString } =
      await import("./decision-deck");
    const timezone = company.timezone || "UTC";
    const today = companyLocalDateString(timezone, new Date());
    const day = data.date ?? today;
    const endDay = addCompanyDays(day, data.days - 1);
    const start = companyDayBoundsForDate(timezone, day);
    const end = companyDayBoundsForDate(timezone, endDay);
    const {
      data: rows,
      error,
      count,
    } = await supabase
      .from("bookings")
      .select("id, scheduled_at, status, customer_name, service:services(name, duration_minutes)", {
        count: "exact",
      })
      .eq("company_id", staff.company_id)
      .or(staffAssignmentOrFilter(staff.id))
      .gte("scheduled_at", start.startIso)
      .lt("scheduled_at", end.endIso)
      .order("scheduled_at")
      .order("id")
      .limit(500);

    if (error) throw new Error("Your schedule could not be loaded.");
    if (count !== rows.length) throw new Error("Your schedule was too large to load completely.");
    return { day, timezone, bookings: rows };
  });
