import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function myCompanyId(supabase: any, userId: string): Promise<string> {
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
  .middleware([requireSupabaseAuth])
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

const questionSchema = z.object({
  key: z.string().min(1).max(60),
  label: z.string().min(1).max(200),
  type: z.enum(["text", "textarea", "select", "checkbox", "number"]).default("text"),
  required: z.boolean().default(false),
  options: z.array(z.string()).optional(),
  visibleIf: z.object({ key: z.string(), equals: z.string() }).optional(),
});

const serviceInput = z.object({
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
  event_start_at: z.string().nullable().optional(),
  event_end_at: z.string().nullable().optional(),
  allow_group: z.boolean().default(false),
  max_party_size: z.number().int().min(1).max(500).default(1),
  assignment_mode: z.enum(["single", "round_robin", "collective"]).default("single"),
  assigned_staff_ids: z.array(z.string().uuid()).default([]),
  daily_booking_cap: z.number().int().min(0).max(10000).default(0),
  weekly_booking_cap: z.number().int().min(0).max(70000).default(0),
  booking_questions: z.array(questionSchema).default([]),
});

export const upsertMyService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => serviceInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const row = { ...data, company_id: companyId };
    const { data: result, error } = data.id
      ? await context.supabase
          .from("services")
          .update(row)
          .eq("id", data.id)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase.from("services").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("services")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });
