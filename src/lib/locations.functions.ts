import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listLocations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ companyId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("locations")
      .select("*")
      .eq("company_id", data.companyId)
      .order("sort_order");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        companyId: z.string().uuid(),
        name: z.string().min(1).max(120),
        address: z.string().max(500).nullable().optional(),
        phone: z.string().max(60).nullable().optional(),
        timezone: z.string().max(80).nullable().optional(),
        isActive: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { requireCompanyAccess } = await import("./company-access");
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    if (!data.id) {
      const { enforceQuota } = await import("./quota-enforce");
      await enforceQuota(context.supabase, data.companyId, "locations");
    }
    const row = {
      company_id: data.companyId,
      name: data.name,
      address: data.address ?? null,
      phone: data.phone ?? null,
      timezone: data.timezone ?? null,
      is_active: data.isActive ?? true,
    };
    if (data.id) {
      const { error } = await context.supabase
        .from("locations")
        .update(row)
        .eq("id", data.id)
        .eq("company_id", data.companyId);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await context.supabase.from("locations").insert(row);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("locations").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
