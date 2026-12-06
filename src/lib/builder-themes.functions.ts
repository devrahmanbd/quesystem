import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { BUILDER_THEMES, getBuilderTheme } from "./builder-themes";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Json } from "@/integrations/supabase/types";

export const listBuilderThemes = createServerFn({ method: "GET" }).handler(async () =>
  BUILDER_THEMES.map((t) => ({
    key: t.key,
    name: t.name,
    industry: t.industry,
    tagline: t.tagline,
    tier: t.tier ?? "free",
  })),
);

export const createBuilderFromTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { themeKey: string; name?: string }) => data)
  .handler(async ({ data, context }) => {
    const theme = getBuilderTheme(data.themeKey);
    if (!theme) throw new Error("Unknown theme");

    // Quota check — match createBuilderDocument
    const sb: SupabaseClient<Database> = context.supabase;
    const { data: roleRow } = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "super_admin")
      .maybeSingle();
    let pagesMax = 999;
    interface PlanWithBuilderGates {
      builder_pages_max?: number | null;
      builder_themes_premium?: boolean | null;
      features?: Json | null;
    }
    let plan: PlanWithBuilderGates | null = null;
    if (!roleRow) {
      const { data: sub } = await sb
        .from("subscriptions")
        .select("plan_id, plans(*)")
        .eq("user_id", context.userId)
        .eq("status", "active")
        .maybeSingle();
      plan = sub?.plans ?? null;
      pagesMax = plan?.builder_pages_max ?? 0;
    }
    const { count } = await context.supabase
      .from("builder_documents")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", context.userId);
    if ((count ?? 0) >= pagesMax) {
      throw new Error(`Builder page quota reached (${pagesMax}). Upgrade your plan to add more.`);
    }

    // Premium theme gate
    if (theme.tier === "pro" && !roleRow) {
      const features = plan?.features;
      const featuresRecord =
        features && typeof features === "object" && !Array.isArray(features) ? features : null;
      const themesPremium = !!(
        plan?.builder_themes_premium ?? featuresRecord?.builder_themes_premium
      );
      if (!themesPremium) {
        const err = Object.assign(
          new Error(`"${theme.name}" is a premium theme. Upgrade your plan to use it.`),
          { status: 402, code: "feature_locked", feature: "builder_themes_premium" },
        );
        throw err;
      }
    }

    const tree = theme.buildTree(data.name);

    const { data: doc, error } = await context.supabase
      .from("builder_documents")
      .insert({
        owner_id: context.userId,
        name: data.name?.trim() || theme.name,
        kind: "standalone",
      })
      .select("id")
      .single();
    if (error) throw error;

    const { data: version, error: vErr } = await context.supabase
      .from("builder_versions")
      .insert({
        document_id: doc.id,
        version_number: 1,
        tree: tree as Json,
        kind: "manual",
        label: `Theme: ${theme.name}`,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (vErr) throw vErr;

    await context.supabase
      .from("builder_documents")
      .update({ current_version_id: version.id })
      .eq("id", doc.id);

    return { id: doc.id, themeKey: theme.key };
  });
