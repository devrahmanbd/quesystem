import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import { BOOKING_LIFECYCLE_STATUSES } from "@/lib/booking-lifecycle";
import { authorizedOperatorBookingCancellationInput } from "@/lib/booking-cancellation";
import {
  resolveRescheduleOfferedSlots,
  rescheduleOfferedSlotsInputSchema,
} from "@/lib/bookings.functions";
import { aggregateWorkspaceCustomers } from "@/lib/customers";

const managerScopeSchema = z.object({
  company_id: z.string().uuid(),
  company_name: z.string(),
  timezone: z.string().nullable(),
  scope: z.enum(["company", "location"]),
  location_id: z.string().uuid().nullable(),
  location_name: z.string().nullable(),
});

export const getMyManagerScopes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("get_my_manager_scope" as never);
    if (error) throw new Error("Manager workspace access is unavailable.");
    return z.array(managerScopeSchema).parse(data);
  });

const overviewSchema = z.object({
  day: CompanyLocalDateSchema,
  total: z.number().int(),
  statuses: z.record(z.string(), z.number()),
  services: z.array(z.object({ service: z.string(), count: z.number() })),
  bookings: z.array(
    z.object({
      id: z.string().uuid(),
      customer_name: z.string().nullable(),
      scheduled_at: z.string().datetime({ offset: true }),
      service: z.string(),
      status: z.string(),
    }),
  ),
});

export const getManagerOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        day: CompanyLocalDateSchema.optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: overview, error } = await context.supabase.rpc(
      "get_manager_overview" as never,
      {
        _company_id: data.companyId,
        _day: data.day ?? null,
      } as never,
    );
    if (error) throw new Error("This manager overview is unavailable.");
    return overviewSchema.parse(overview);
  });

export const issueManagerInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        email: z.string().trim().email().max(254),
        locationId: z.string().uuid().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const token = generateInviteToken();
    const { data: issued, error } = await context.supabase.rpc(
      "issue_manager_invitation" as never,
      {
        _email: data.email,
        _hash: hashInviteToken(token),
        _location_id: data.locationId,
      } as never,
    );
    return { token: !error && issued === true ? token : null };
  });

export const acceptManagerInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { acceptInviteToken } = await import("@/lib/invite-hygiene.server");
    const result = await acceptInviteToken(context.supabase, { rawToken: data.token });
    return { accepted: result.ok };
  });

const managerScheduleSchema = z.object({
  total: z.number().int().nonnegative(),
  rows: z.array(
    overviewSchema.shape.bookings.element.extend({
      professional: z.string().nullable(),
      operation_version: z.number().int().positive(),
    }),
  ),
});

export const listManagerBookingSchedule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        from: CompanyLocalDateSchema,
        through: CompanyLocalDateSchema,
        page: z.number().int().min(0).max(10_000),
        status: z.enum(BOOKING_LIFECYCLE_STATUSES).optional(),
        search: z.string().trim().max(120).optional(),
        professionalId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: schedule, error } = await context.supabase.rpc(
      "search_manager_booking_schedule" as never,
      {
        _company_id: data.companyId,
        _from: data.from,
        _through: data.through,
        _page: data.page,
        _status: data.status ?? null,
        _search: data.search ?? null,
        _professional_id: data.professionalId ?? null,
      } as never,
    );
    if (error) throw new Error("The Manager schedule could not be loaded.");
    return managerScheduleSchema.parse(schedule);
  });

const managerOperationInput = authorizedOperatorBookingCancellationInput.omit({ reason: true });
const managerBookingActionInput = z.discriminatedUnion("action", [
  managerOperationInput.extend({
    action: z.literal("transition"),
    status: z.enum(["confirmed", "completed", "no_show"]),
  }),
  authorizedOperatorBookingCancellationInput.extend({ action: z.literal("cancel") }),
  managerOperationInput.extend({
    action: z.literal("reschedule"),
    scheduledAt: z.string().datetime({ offset: true }),
  }),
]);

export const mutateManagerBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw: unknown) => managerBookingActionInput.parse(raw))
  .handler(async ({ context, data }) => {
    // Use the caller's JWT. The RPC authorizes against the locked booking and membership.
    const args = {
      _booking_id: data.id,
      _expected_version: data.expectedVersion,
      _operation_id: data.operationId,
    };
    const { data: result, error } = await (data.action === "transition"
      ? context.supabase.rpc("transition_booking_for_operator", {
          ...args,
          _next_status: data.status,
        })
      : data.action === "cancel"
        ? context.supabase.rpc("cancel_booking_for_authorized_operator", {
            ...args,
            _reason: data.reason,
          })
        : context.supabase.rpc(
            "reschedule_booking_for_operator" as never,
            {
              ...args,
              _scheduled_at: data.scheduledAt,
            } as never,
          ));

    if (error?.code === "PT409" || error?.code === "40001") {
      return { ok: false, reason: "conflict" } as const;
    }
    if (error?.code === "42501" || error?.code === "P0002") {
      return { ok: false, reason: "forbidden" } as const;
    }
    if (error || !Array.isArray(result) || result.length !== 1) {
      return { ok: false, reason: "rejected" } as const;
    }
    return { ok: true } as const;
  });

export const getManagerRescheduleOfferedSlots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw: unknown) => rescheduleOfferedSlotsInputSchema.parse(raw))
  .handler(({ context, data }) =>
    resolveRescheduleOfferedSlots(context.supabase, context.userId, data),
  );

const managerDirectorySchema = z.object({
  team: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      title: z.string().nullable(),
      owner: z.boolean(),
    }),
  ),
  services: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      description: z.string().nullable(),
      duration_minutes: z.number().int(),
      price_cents: z.number().int(),
      currency: z.string().regex(/^[A-Za-z]{3}$/),
      is_active: z.boolean(),
      professionals: z.number().int().nonnegative(),
    }),
  ),
});

export const getManagerDirectory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: directory, error } = await context.supabase.rpc(
      "get_manager_directory" as never,
      {
        _company_id: data.companyId,
      } as never,
    );
    if (error) throw new Error("The Manager directory could not be loaded.");
    return managerDirectorySchema.parse(directory);
  });

const managerCustomerSource = z.object({
  total: z.number().int().nonnegative(),
  rows: z.array(
    z.object({
      id: z.string().uuid(),
      customer_name: z.string().nullable(),
      customer_email: z.string().nullable(),
      customer_phone: z.string().nullable(),
      customer_account_id: z.string().uuid().nullable(),
      scheduled_at: z.string(),
      status: z.string(),
      serviceName: z.string().nullable(),
      staffName: z.string().nullable(),
    }),
  ),
});

export const listManagerCustomers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: records, error } = await context.supabase.rpc(
      "get_manager_customer_bookings" as never,
      {
        _company_id: data.companyId,
      } as never,
    );
    if (error) throw new Error("The Manager customer directory could not be loaded.");
    const { rows, total } = managerCustomerSource.parse(records);
    return {
      customers: aggregateWorkspaceCustomers(rows, new Date()),
      truncated: rows.length < total,
    };
  });

const hours = z.array(
  z.object({ id: z.string(), weekday: z.number().int(), start: z.string(), end: z.string() }),
);
const managerInputs = z.object({
  weekly: hours,
  companyHours: hours,
  overrides: z.array(
    z.object({
      id: z.string(),
      day: CompanyLocalDateSchema,
      closed: z.boolean(),
      start: z.string().nullable(),
      end: z.string().nullable(),
    }),
  ),
  timeOff: z.array(z.object({ id: z.string(), startsAt: z.string(), endsAt: z.string() })),
});

export const getManagerAvailabilityInputs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z.object({ companyId: z.string().uuid(), staffId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: availability, error } = await context.supabase.rpc(
      "get_manager_availability_inputs" as never,
      {
        _company_id: data.companyId,
        _staff_id: data.staffId,
      } as never,
    );
    if (error) throw new Error("The Manager availability settings could not be loaded.");
    return managerInputs.parse(availability);
  });
