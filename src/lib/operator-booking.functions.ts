import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveCallerCompanyId } from "@/lib/company-access";
import { readBookingQuestions } from "@/lib/booking-questions";

import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import { queryAuthoritativeSlots } from "@/lib/availability-authority.server";

export const getOperatorBookingOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const companyId = await resolveCallerCompanyId(supabase, userId);
    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("id, owner_id, is_published, is_suspended, timezone")
      .eq("id", companyId)
      .single();
    if (companyError) throw new Error("Booking setup is unavailable.");
    const isOwner = company.owner_id === userId;
    if (!isOwner) {
      const [permission, membership] = await Promise.all([
        supabase.rpc("has_permission", {
          _user_id: userId,
          _permission: "bookings.create",
          _company_id: companyId,
        }),
        supabase
          .from("company_members")
          .select("role")
          .eq("company_id", companyId)
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      if (permission.data !== true || membership.data?.role !== "staff") {
        throw new Error("You do not have permission to create bookings.");
      }
    }
    const professionals = supabase
      .from("staff_members")
      .select("id, display_name, location_id")
      .eq("company_id", companyId)
      .eq("is_active", true)
      .order("display_name");
    const [staff, services, locations] = await Promise.all([
      isOwner ? professionals : professionals.eq("user_id", userId),
      supabase
        .from("services")
        .select(
          "id, name, assignment_mode, assigned_staff_ids, location_id, booking_questions, allow_group, max_party_size, capacity",
        )
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("locations")
        .select("id, name")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name"),
    ]);
    if (staff.error || services.error) throw new Error("Booking setup is unavailable.");
    return {
      companyId,
      restrictedLocationId: null,
      timezone: company.timezone ?? "UTC",
      available: company.is_published && !company.is_suspended,
      returnTo: isOwner ? ("/dashboard/bookings" as const) : ("/staff/bookings" as const),
      locations: locations.error ? [] : (locations.data ?? []),
      professionals: staff.data ?? [],
      services: (services.data ?? [])
        .filter(
          (service) =>
            service.assignment_mode !== "collective" ||
            (!!service.assigned_staff_ids?.length &&
              service.assigned_staff_ids.every((id) =>
                staff.data?.some((professional) => professional.id === id),
              )),
        )
        .map((service) => ({
          id: service.id,
          name: service.name,
          assignedStaffIds: service.assigned_staff_ids ?? [],
          assignmentMode: service.assignment_mode ?? "single",
          locationId: service.location_id,
          questions: readBookingQuestions(service.booking_questions),
          maxPartySize: service.allow_group
            ? Math.max(1, Math.min(50, service.max_party_size ?? 1, service.capacity ?? 1))
            : 1,
        })),
    };
  });

function safeJson(value: unknown): unknown {
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

const operatorBookingInput = z.object({
  companyId: z.string().uuid(),
  serviceId: z.string().uuid(),
  staffId: z.string().uuid().nullable(),
  expectedStaffIds: z.array(z.string().uuid()).max(100).optional(),
  scheduledAt: z.string().datetime({ offset: true }),
  customerName: z.string().trim().min(1).max(200),
  customerEmail: z.union([z.literal(""), z.string().trim().email().max(254)]),
  customerPhone: z.string().trim().max(80),
  notes: z.string().trim().max(2000),
  partySize: z.number().int().min(1).max(50),
  answers: z.record(z.string().max(60), z.union([z.string().max(2000), z.number(), z.boolean()])),
  operationId: z.string().uuid(),
  locationId: z.string().uuid().nullable().default(null),
  blocklistOverride: z.boolean().default(false),
  blocklistOverrideReason: z.string().trim().max(500).default(""),
});

export const createOperatorBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => operatorBookingInput.parse(input))
  .handler(async ({ context, data }) => {
    const { data: result, error } = await context.supabase.rpc("admit_booking_for_operator", {
      _company_id: data.companyId,
      _service_id: data.serviceId,
      _staff_id: data.staffId,
      _expected_staff_ids: data.expectedStaffIds ?? null,
      _scheduled_at: data.scheduledAt,
      _customer_name: data.customerName,
      _customer_email: data.customerEmail || null,
      _customer_phone: data.customerPhone || null,
      _notes: data.notes || null,
      _party_size: data.partySize,
      _question_answers: data.answers,
      _operation_id: data.operationId,
      _location_id: data.locationId,
      _blocklist_override: data.blocklistOverride,
      _blocklist_override_reason: data.blocklistOverrideReason || null,
    });
    if (error) {
      if (error.message === "operator_booking_slot_conflict")
        return { status: "slot_conflict" } as const;
      if (error.code === "PT409") return { status: "request_conflict" } as const;
      if (error.code === "42501") return { status: "forbidden" } as const;
      if (error.message === "operator_booking_required_questions")
        return { status: "questions" } as const;
      if (error.message === "operator_booking_blocklisted") {
        const match = z
          .object({
            scope: z.string(),
            entry_type: z.string(),
            entry_value: z.string(),
          })
          .safeParse(safeJson(error.details));
        return {
          status: "blocklisted",
          match: match.success
            ? {
                scope: match.data.scope,
                entryType: match.data.entry_type,
                entryValue: match.data.entry_value,
              }
            : null,
        } as const;
      }
      if (error.message === "operator_booking_location_required")
        return { status: "location_required" } as const;
      if (error.code === "22023" || error.code === "P0001") return { status: "invalid" } as const;
      return { status: "unavailable" } as const;
    }
    const receipt = z
      .object({
        id: z.string().uuid(),
        scheduled_at: z.string().datetime({ offset: true }),
      })
      .safeParse(result);
    if (!receipt.success) return { status: "unavailable" } as const;
    try {
      const { planReminderWaves } = await import("@/lib/reminder-orchestration");
      await planReminderWaves(receipt.data.id);
    } catch (error) {
      console.error("[operator-booking] reminder planning failed", receipt.data.id, error);
    }
    return { status: "booked", booking: receipt.data } as const;
  });

const managerOptions = z.object({
  timezone: z.string(),
  restrictedLocationId: z.string().uuid().nullable().default(null),
  available: z.boolean(),
  locations: z.array(z.object({ id: z.string().uuid(), name: z.string() })).default([]),
  professionals: z.array(
    z.object({
      id: z.string().uuid(),
      display_name: z.string(),
      location_id: z.string().uuid().nullable(),
    }),
  ),
  services: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      assignedStaffIds: z.array(z.string().uuid()),
      assignmentMode: z.enum(["single", "round_robin", "collective"]),
      locationId: z.string().uuid().nullable(),
      questions: z.unknown(),
      maxPartySize: z.number().int().min(1).max(50),
    }),
  ),
});

export const getManagerBookingOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: raw, error } = await context.supabase.rpc("get_manager_booking_options", {
      _company_id: data.companyId,
    });
    if (error) throw new Error("Booking setup is unavailable.");
    const options = managerOptions.parse(raw);
    return {
      ...options,
      companyId: data.companyId,
      returnTo: "/manager/bookings" as const,
      restrictedLocationId: options.restrictedLocationId,
      services: options.services.map((service) => ({
        ...service,
        questions: readBookingQuestions(service.questions),
      })),
    };
  });

export const getScopedRoundRobinSlots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        serviceId: z.string().uuid(),
        date: CompanyLocalDateSchema,
        partySize: z.number().int().min(1).max(50),
        locationId: z.string().uuid().optional(),
        managerWorkspace: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const options = data.managerWorkspace
      ? await getManagerBookingOptions({ data: { companyId: data.companyId } })
      : await getOperatorBookingOptions();
    const service = options.services.find((entry) => entry.id === data.serviceId);
    if (
      options.companyId !== data.companyId ||
      !options.available ||
      service?.assignmentMode !== "round_robin"
    ) {
      throw new Error("Booking setup is unavailable.");
    }
    if (options.restrictedLocationId && data.locationId !== options.restrictedLocationId) {
      throw new Error("Booking setup is unavailable.");
    }
    const professionals = options.professionals.filter(
      (professional) =>
        !service.assignedStaffIds.length || service.assignedStaffIds.includes(professional.id),
    );
    const offers = await Promise.all(
      professionals.map(({ id }) =>
        queryAuthoritativeSlots(context.supabase, {
          companyId: data.companyId,
          serviceId: data.serviceId,
          staffId: id,
          date: data.date,
          partySize: data.partySize,
          locationId: data.locationId,
        }),
      ),
    );
    return {
      slots: [...new Set(offers.flatMap((offer) => offer.slots))].sort(),
      scheduleVersion:
        offers.find((offer) => offer.scheduleVersion !== null)?.scheduleVersion ?? null,
    };
  });
