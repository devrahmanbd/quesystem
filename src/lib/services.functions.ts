import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function myCompanyId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies").select("id").eq("owner_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

export const listMyServices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("services").select("*").eq("company_id", companyId).order("sort_order");
    if (error) throw error;
    return data ?? [];
  });

const serviceInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(1000).nullable().optional(),
  duration_minutes: z.number().int().min(5).max(8 * 60),
  price_cents: z.number().int().min(0).max(10_000_000),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).default(0),
});

export const upsertMyService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => serviceInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const row = { ...data, company_id: companyId };
    const { data: result, error } = data.id
      ? await context.supabase.from("services").update(row).eq("id", data.id).eq("company_id", companyId).select().single()
      : await context.supabase.from("services").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase.from("services").delete().eq("id", data.id).eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });
