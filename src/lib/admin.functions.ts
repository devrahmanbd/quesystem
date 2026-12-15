import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { revokeUserSessionsAsAdmin } from "@/lib/admin-user-sessions.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * CRITICAL SECURITY: Email whitelist for super_admin access.
 * Even if has_role() returns true (due to a DB misconfiguration),
 * the user's email must also be in this whitelist to access admin.
 * This is a defense-in-depth safeguard.
 */
const ADMIN_EMAIL_WHITELIST = new Set(["admin@qubickle.com", "devrahmanbd@gmail.com"]);

/**
 * Double-check admin access:
 * 1. DB-level: has_role(userId, 'super_admin') must return true
 * 2. Code-level: user's email must be in the admin whitelist
 *
 * Both conditions must be met. This prevents accidental or malicious
 * super_admin assignments from granting admin access.
 */
async function assertAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data: roleData } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });

  if (!roleData) throw new Response("Forbidden", { status: 403 });

  // Code-level email whitelist check (defense in depth)
  const { data: userData } = await context.supabase.auth.getUser();
  const userEmail = userData?.user?.email?.toLowerCase();

  if (!userEmail || !ADMIN_EMAIL_WHITELIST.has(userEmail)) {
    // Log the attempted admin access for security monitoring
    console.error(
      `[SECURITY] Non-whitelisted user attempted admin access. userId=${context.userId} email=${userEmail ?? "unknown"}`,
    );
    throw new Response("Forbidden — not in admin whitelist", { status: 403 });
  }
}

export const checkIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: roleData } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });

    if (!roleData) return { isAdmin: false, mfaRequired: false };

    // Defense-in-depth: also verify email is in the admin whitelist
    const { data: userData } = await context.supabase.auth.getUser();
    const userEmail = userData?.user?.email?.toLowerCase();
    const emailWhitelisted = userEmail ? ADMIN_EMAIL_WHITELIST.has(userEmail) : false;

    // Admin surfaces require has_role + whitelist + native MFA step-up
    // (AAL2, enforced by requireAal2 on every super-admin server
    // function). This probe stays ungated so the UI can direct an
    // AAL1 super admin to enrollment/step-up instead of a dead end.
    const aal = (context.claims as { aal?: string } | null)?.aal;
    const eligible = !!roleData && emailWhitelisted;
    return { isAdmin: eligible && aal === "aal2", mfaRequired: eligible && aal !== "aal2" };
  });

export const listTenants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("companies")
      .select(
        "id, name, slug, is_suspended, suspended_at, suspended_reason, created_at, subscriptions(plan_id, status, plans(code, name))",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

export const setTenantSuspension = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) =>
    z
      .object({
        companyId: z.string().uuid(),
        suspended: z.boolean(),
        reason: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("companies")
      .update({
        is_suspended: data.suspended,
        suspended_at: data.suspended ? new Date().toISOString() : null,
        suspended_reason: data.suspended ? (data.reason ?? null) : null,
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
  const { createPublicClient } = await import("@/integrations/supabase/shared-client");
  const sb = createPublicClient();
  const { data, error } = await sb
    .from("plans")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Response(error.message, { status: 500 });
  return data ?? [];
});

export const setTenantPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) =>
    z.object({ companyId: z.string().uuid(), planId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("subscriptions")
      .upsert(
        { company_id: data.companyId, plan_id: data.planId, status: "active" },
        { onConflict: "company_id" },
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
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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

/**
 * Open a Stripe Customer Portal session for the signed-in user.
 * Looks up the Stripe customer by the user's auth email. Requires
 * STRIPE_SECRET_KEY and that the user has previously checked out.
 */
export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ returnUrl: z.string().url() }).parse(d))
  .handler(async ({ context, data }) => {
    const claims = context.claims as { email?: string } | null;
    const email = claims?.email;
    if (!email) throw new Response("Email required", { status: 400 });
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Response("Stripe not configured", { status: 503 });

    const auth = `Bearer ${key}`;
    const lookup = await fetch(
      `https://api.stripe.com/v1/customers?email=${encodeURIComponent(email)}&limit=1`,
      {
        headers: { Authorization: auth },
      },
    );
    if (!lookup.ok) throw new Response(await lookup.text(), { status: 502 });
    const found = (await lookup.json()) as { data: { id: string }[] };
    let customerId = found.data[0]?.id;

    if (!customerId) {
      const create = await fetch("https://api.stripe.com/v1/customers", {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ email }).toString(),
      });
      if (!create.ok) throw new Response(await create.text(), { status: 502 });
      customerId = ((await create.json()) as { id: string }).id;
    }

    const session = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ customer: customerId, return_url: data.returnUrl }).toString(),
    });
    if (!session.ok) throw new Response(await session.text(), { status: 502 });
    const portal = (await session.json()) as { url: string };
    return { url: portal.url };
  });

export const listAllPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase.from("plans").select("*").order("sort_order");
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

const nInt = z.number().int().nullable().optional();
const planSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/),
  name: z.string().min(1).max(80),
  description: z.string().max(400).optional().nullable(),
  price_cents: z.number().int().min(0),
  currency: z.string().length(3).default("usd"),
  is_active: z.boolean().default(true),
  highlight: z.boolean().default(false),
  sort_order: z.number().int().default(0),
  // Quotas
  max_bookings_per_month: nInt,
  max_staff: nInt,
  max_forms: nInt,
  max_submissions_per_month: nInt,
  max_pages: nInt,
  max_locations: nInt,
  max_customers: nInt,
  max_branches: nInt,
  max_blog_posts: nInt,
  max_newsletter_subscribers: nInt,
  media_storage_mb: nInt,
  // Branding & feature flags
  allow_remove_branding: z.boolean().default(false),
  allow_custom_domain: z.boolean().default(false),
  allow_white_label: z.boolean().default(false),
  allow_priority_support: z.boolean().default(false),
  // Billing
  billing_interval: z.enum(["month", "year", "week", "one_time"]).default("month"),
  trial_days: z.number().int().min(0).default(0),
  stripe_price_id: z.string().max(120).nullable().optional(),
  features: z.record(z.string(), z.union([z.boolean(), z.string(), z.number()])).default({}),
});

export const upsertPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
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
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("plans").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 500 });
    await context.supabase.from("audit_log").insert({
      actor_id: context.userId,
      action: "plan.delete",
      target_type: "plan",
      target_id: data.id,
    });
    return { ok: true as const };
  });

/**
 * Per-user admin logout (post-beta fix, item 3): a super_admin revokes
 * every auth session of one other user. Caller must pass BOTH gates
 * in assertAdmin (has_role super_admin AND the code-level email
 * whitelist); the RPC re-checks super_admin inside its SECURITY
 * DEFINER boundary and refuses self-targeting. No UI calls this yet:
 * there is no admin user-list surface to attach the action to, so
 * the endpoint ships wired and tested, and the button is a named
 * follow-up for the admin users surface.
 */
export const adminRevokeUserSessions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ targetUserId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.targetUserId === context.userId) {
      throw new Response("Cannot revoke your own sessions from this endpoint.", { status: 400 });
    }
    const revokedSessions = await revokeUserSessionsAsAdmin(context.userId, data.targetUserId);
    return { targetUserId: data.targetUserId, revokedSessions };
  });
