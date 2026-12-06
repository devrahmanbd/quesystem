import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveCallerCompanyId } from "./company-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function myCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

export const listMyServices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("services")
      .select("*")
      .eq("company_id", companyId)
      .order("sort_order");
    if (error) throw error;
    return data ?? [];
  });

/**
 * Audit F16: the `services.view` seed grants staff a service list, but
 * the only list fn was owner-gated ("No company found" for staff).
 * This fn resolves the caller's company server-side (owner or member)
 * and returns the public-safe projection — no caps, assignment config,
 * or other internal fields.
 */
export const listServicesForStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await resolveCallerCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("services")
      .select("id, name, description, duration_minutes, price_cents, is_active, sort_order")
      .eq("company_id", companyId)
      .order("sort_order");
    if (error) throw error;
    return data ?? [];
  });

const questionSchema = z.object({
  key: z.string().min(1).max(60),
  label: z.string().min(1).max(200),
  type: z.enum(["text", "textarea", "select", "checkbox", "number"]).default("text"),
  required: z.boolean().default(false),
  options: z.array(z.string()).optional(),
  visibleIf: z.object({ key: z.string(), equals: z.string() }).optional(),
});

const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: "Must be a valid ISO date." });

export const serviceInput = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().min(1).max(120),
    description: z.string().max(1000).nullable().optional(),
    duration_minutes: z
      .number()
      .int()
      .min(5)
      .max(8 * 60),
    price_cents: z.number().int().min(0).max(10_000_000),
    is_active: z.boolean().default(true),
    sort_order: z.number().int().min(0).default(0),
    buffer_before_min: z.number().int().min(0).max(240).default(0),
    buffer_after_min: z.number().int().min(0).max(240).default(0),
    capacity: z.number().int().min(1).max(500).default(1),
    is_recurring: z.boolean().default(false),
    recurrence_rule: z.string().max(200).nullable().optional(),
    cancellation_window_hours: z.number().int().min(0).max(720).default(24),
    min_notice_minutes: z.number().int().min(0).max(20160).default(0),
    booking_window_days: z.number().int().min(1).max(365).default(60),
    is_event: z.boolean().default(false),
    event_start_at: isoDateTime.nullable().optional(),
    event_end_at: isoDateTime.nullable().optional(),
    allow_group: z.boolean().default(false),
    max_party_size: z.number().int().min(1).max(500).default(1),
    assignment_mode: z.enum(["single", "round_robin", "collective"]).default("single"),
    assigned_staff_ids: z.array(z.string().uuid()).default([]),
    daily_booking_cap: z.number().int().min(0).max(10000).default(0),
    weekly_booking_cap: z.number().int().min(0).max(70000).default(0),
    booking_questions: z.array(questionSchema).default([]),
  })
  .superRefine((v, ctx) => {
    if (
      v.event_start_at &&
      v.event_end_at &&
      Date.parse(v.event_end_at) <= Date.parse(v.event_start_at)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["event_end_at"],
        message: "Event end must be after event start.",
      });
    }
  });

export const upsertMyService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => serviceInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    // D3: a supplied id selects the update path ONLY when the row exists
    // for this company. Branching on id presence alone sent an insert
    // with an arbitrary id down the update path, where .single() on zero
    // rows surfaced an opaque PostgREST error and created nothing.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("services")
        .select("id")
        .eq("id", data.id)
        .eq("company_id", companyId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    if (!existingId) {
      const { enforceQuota } = await import("./quota-enforce");
      await enforceQuota(context.supabase, companyId, "services");
    }
    // Audit F15: every assigned staff id must exist in this company —
    // a stale or foreign id previously sailed through unchecked.
    if (data.assigned_staff_ids.length > 0) {
      const { data: staffRows, error } = await context.supabase
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .in("id", data.assigned_staff_ids);
      if (error) throw error;
      const found = new Set((staffRows ?? []).map((r) => r.id));
      if (data.assigned_staff_ids.some((id) => !found.has(id))) {
        throw new Error("Assigned staff includes members who do not belong to this workspace.");
      }
    }
    // The client-supplied id never reaches the row: on insert the id is
    // generated server-side; on update the row was proven to exist above.
    const { id, ...fields } = data;
    const row = { ...fields, company_id: companyId };
    const { data: result, error } = existingId
      ? await context.supabase
          .from("services")
          .update(row)
          .eq("id", existingId)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase.from("services").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    // Audit F9: bookings.service_id is ON DELETE SET NULL, so deleting
    // a service with live bookings silently orphaned them. Block the
    // delete while future non-cancelled bookings reference the service.
    const { count, error: countError } = await context.supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("service_id", data.id)
      .eq("company_id", companyId)
      .neq("status", "cancelled")
      .gte("scheduled_at", new Date().toISOString());
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      throw new Error(
        `This service has ${count} upcoming booking(s). Cancel or move them before deleting the service.`,
      );
    }
    const { error } = await context.supabase
      .from("services")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });
