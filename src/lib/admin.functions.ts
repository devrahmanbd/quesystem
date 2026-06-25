import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

export const checkIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    return { isAdmin: !!data };
  });

export const listTenants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("companies")
      .select("id, name, slug, is_suspended, suspended_at, suspended_reason, created_at, subscriptions(plan_id, status, plans(code, name))")
      .order("created_at", { ascending: false });
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

export const setTenantSuspension = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ companyId: z.string().uuid(), suspended: z.boolean(), reason: z.string().optional() }).parse(d)
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("companies")
      .update({
        is_suspended: data.suspended,
        suspended_at: data.suspended ? new Date().toISOString() : null,
        suspended_reason: data.suspended ? data.reason ?? null : null,
      })
      .eq("id", data.companyId);
    if (error) throw new Response(error.message, { status: 500 });
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId,
      action: data.suspended ? "tenant.suspend" : "tenant.unsuspend",
      target_type: "company",
      target_id: data.companyId,
      metadata: { reason: data.reason ?? null },
    });
    return { ok: true };
  });

export const listPlans = createServerFn({ method: "GET" }).handler(async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
  const { data, error } = await sb.from("plans").select("*").eq("is_active", true).order("sort_order");
  if (error) throw new Response(error.message, { status: 500 });
  return data ?? [];
});

export const setTenantPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ companyId: z.string().uuid(), planId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("subscriptions")
      .upsert(
        { company_id: data.companyId, plan_id: data.planId, status: "active" },
        { onConflict: "company_id" }
      );
    if (error) throw new Response(error.message, { status: 500 });
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId,
      action: "tenant.plan_change",
      target_type: "company",
      target_id: data.companyId,
      metadata: { plan_id: data.planId },
    });
    return { ok: true };
  });

export const listAuditLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

export const getMySubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: member } = await context.supabase
      .from("company_members")
      .select("company_id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!member) return null;
    const { data } = await context.supabase
      .from("subscriptions")
      .select("*, plans(*)")
      .eq("company_id", member.company_id)
      .maybeSingle();
    return data;
  });

export const listAllPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("plans").select("*").order("sort_order");
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

const planSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().min(1).max(40).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(1).max(80),
  description: z.string().max(400).optional().nullable(),
  price_cents: z.number().int().min(0),
  currency: z.string().length(3).default("usd"),
  is_active: z.boolean().default(true),
  highlight: z.boolean().default(false),
  sort_order: z.number().int().default(0),
  max_bookings_per_month: z.number().int().nullable().optional(),
  max_staff: z.number().int().nullable().optional(),
  max_forms: z.number().int().nullable().optional(),
  max_submissions_per_month: z.number().int().nullable().optional(),
  max_pages: z.number().int().nullable().optional(),
  max_locations: z.number().int().nullable().optional(),
  features: z.record(z.string(), z.union([z.boolean(), z.string(), z.number()])).default({}),
});

export const upsertPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => planSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const q = data.id
      ? context.supabase.from("plans").update(data).eq("id", data.id).select().single()
      : context.supabase.from("plans").insert(data).select().single();
    const { data: saved, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId,
      action: data.id ? "plan.update" : "plan.create",
      target_type: "plan",
      target_id: saved.id,
      metadata: { code: data.code },
    });
    return saved;
  });

export const deletePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("plans").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 500 });
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId, action: "plan.delete", target_type: "plan", target_id: data.id,
    });
    return { ok: true as const };
  });
