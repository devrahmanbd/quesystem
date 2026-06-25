import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertSuperAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "super_admin",
  });
  if (error) throw error;
  if (!data) throw new Error("Forbidden");
}

export const listPlatformSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("platform_settings")
      .select("key, value, is_secret, category, description, updated_at")
      .order("category", { ascending: true })
      .order("key", { ascending: true });
    if (error) throw error;
    // Mask secret values when not empty
    return (data ?? []).map((r: any) => ({
      ...r,
      value: r.is_secret && r.value ? "••••••••" : r.value ?? "",
      has_value: Boolean(r.value),
    }));
  });

export const upsertPlatformSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    key: string;
    value: string;
    is_secret?: boolean;
    category?: string;
    description?: string;
  }) => input)
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    if (!/^[A-Z_][A-Z0-9_]*$/.test(data.key)) {
      throw new Error("Key must be UPPER_SNAKE_CASE");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payload: any = {
      key: data.key,
      value: data.value,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    };
    if (data.is_secret !== undefined) payload.is_secret = data.is_secret;
    if (data.category !== undefined) payload.category = data.category;
    if (data.description !== undefined) payload.description = data.description;
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .upsert(payload, { onConflict: "key" });
    if (error) throw error;
    return { ok: true };
  });

export const deletePlatformSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { key: string }) => input)
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .delete()
      .eq("key", data.key);
    if (error) throw error;
    return { ok: true };
  });
