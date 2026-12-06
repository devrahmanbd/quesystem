import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";
import { requireCompanyAccess } from "./company-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Feature keys that can live in plans.features jsonb or as direct boolean columns.
export type FeatureKey =
  | "builder_widgets_premium"
  | "builder_themes_premium"
  | "builder_export_enabled"
  | "builder_custom_css"
  | "allow_remove_branding"
  | "allow_custom_domain"
  | "allow_white_label"
  | "allow_priority_support"
  | "feature_ai_composer"
  | "feature_workflows"
  | "feature_routing_forms"
  | "feature_caldav"
  | "feature_scim"
  | "feature_api_access"
  | "feature_webhooks";

async function loadPlan(supabase: SupabaseClient<Database>, companyId: string) {
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id, status, trial_ends_at, plans(*)")
    .eq("company_id", companyId)
    .maybeSingle();
  return { plan: sub?.plans ?? null, sub: sub ?? null };
}

function planHas(plan: Record<string, unknown> | null, key: FeatureKey): boolean {
  if (!plan) return false;
  if (key in plan && typeof plan[key] === "boolean") return !!plan[key];
  const features = (plan.features ?? {}) as Record<string, unknown>;
  return !!features[key];
}

// During an active trial, all Pro/paid features are unlocked regardless of plan.
function isTrialActive(
  sub: { trial_ends_at?: string | null; status?: string | null } | null,
): boolean {
  if (!sub) return false;
  const ends = sub.trial_ends_at ? new Date(sub.trial_ends_at).getTime() : null;
  if (ends == null) return false;
  if (ends <= Date.now()) return false;
  // Honor explicit non-trial statuses but otherwise assume trialing while date is future.
  const status = (sub.status ?? "trialing").toLowerCase();
  return status === "trialing" || status === "trial" || status === "none" || status === "active";
}

export async function hasFeatureFor(
  supabase: SupabaseClient<Database>,
  companyId: string,
  key: FeatureKey,
) {
  const { plan, sub } = await loadPlan(supabase, companyId);
  if (isTrialActive(sub)) return true;
  return planHas(plan, key);
}

export const hasFeature = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; key: string }) =>
    z.object({ companyId: z.string().uuid(), key: z.string() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const ok = await hasFeatureFor(context.supabase, data.companyId, data.key as FeatureKey);
    return { ok };
  });

export const getCompanyPlanStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { plan, sub } = await loadPlan(context.supabase, data.companyId);
    const { data: co } = await context.supabase
      .from("companies")
      .select("quota_locked_at")
      .eq("id", data.companyId)
      .maybeSingle();
    const trialEndsAt = sub?.trial_ends_at ?? null;
    const now = Date.now();
    const trialMsLeft = trialEndsAt ? new Date(trialEndsAt).getTime() - now : null;
    const trialDaysLeft =
      trialMsLeft != null ? Math.max(0, Math.ceil(trialMsLeft / 86_400_000)) : null;
    const trialExpired = trialMsLeft != null ? trialMsLeft <= 0 : false;
    const trialActive = isTrialActive(sub);
    const unlock = (k: FeatureKey) => trialActive || planHas(plan, k);

    return {
      plan_id: plan?.id ?? null,
      plan_name: plan?.name ?? "Free",
      status: sub?.status ?? "none",
      trial_ends_at: trialEndsAt,
      trial_days_left: trialDaysLeft,
      trial_expired: trialExpired,
      trial_active: trialActive,
      quota_locked_at: co?.quota_locked_at ?? null,
      features: {
        builder_widgets_premium: unlock("builder_widgets_premium"),
        builder_themes_premium: unlock("builder_themes_premium"),
        builder_export_enabled: unlock("builder_export_enabled"),
        builder_custom_css: unlock("builder_custom_css"),
        allow_remove_branding: unlock("allow_remove_branding"),
        allow_custom_domain: unlock("allow_custom_domain"),
        allow_white_label: unlock("allow_white_label"),
      },
    };
  });

// Throws a 402-style error when the feature is not enabled.
export async function requireFeature(
  supabase: SupabaseClient<Database>,
  companyId: string,
  key: FeatureKey,
) {
  const ok = await hasFeatureFor(supabase, companyId, key);
  if (!ok) {
    const err = Object.assign(
      new Error(`This feature (${key}) is not included in your plan. Upgrade your plan to use it.`),
      { status: 402, code: "feature_locked", feature: key },
    );
    throw err;
  }
}
