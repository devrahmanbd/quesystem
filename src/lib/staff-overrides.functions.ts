import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function companyForStaff(supabase: any, userId: string, staffId: string) {
  const { data: comp } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (!comp) throw new Error("No company");
  const { data: s } = await supabase
    .from("staff_members")
    .select("id")
    .eq("id", staffId)
    .eq("company_id", comp.id)
    .maybeSingle();
  if (!s) throw new Error("Staff not found");
  return comp.id as string;
}

export const listStaffOverrides = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ staffId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await companyForStaff(context.supabase, context.userId, data.staffId);
    const { data: rows, error } = await context.supabase
      .from("staff_hour_overrides")
      .select("*")
      .eq("staff_id", data.staffId)
      .order("override_date");
    if (error) throw error;
    return rows ?? [];
  });

export const upsertStaffOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        staffId: z.string().uuid(),
        override_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        is_closed: z.boolean().default(false),
        start_time: z.string().nullable().optional(),
        end_time: z.string().nullable().optional(),
        note: z.string().max(300).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const companyId = await companyForStaff(context.supabase, context.userId, data.staffId);
    const row = {
      staff_id: data.staffId,
      company_id: companyId,
      override_date: data.override_date,
      is_closed: data.is_closed,
      start_time: data.is_closed ? null : data.start_time || null,
      end_time: data.is_closed ? null : data.end_time || null,
      note: data.note ?? null,
    };
    const { data: result, error } = data.id
      ? await context.supabase
          .from("staff_hour_overrides")
          .update(row)
          .eq("id", data.id)
          .select()
          .single()
      : await context.supabase
          .from("staff_hour_overrides")
          .upsert(row, { onConflict: "staff_id,override_date" })
          .select()
          .single();
    if (error) throw error;
    return result;
  });

export const deleteStaffOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("staff_hour_overrides")
      .delete()
      .eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });
