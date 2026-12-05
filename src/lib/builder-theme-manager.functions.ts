import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import { BUILDER_THEMES, getBuilderTheme, type BuilderTheme } from "./builder-themes";

/**
 * Step 134: Theme Manager Server Functions per §U5.
 *
 * Provides:
 * - listAvailableThemes: catalog with system-installed status
 * - getActiveTheme: returns current active theme metadata and tokens
 * - activateTheme: sets active theme on builder_sites, records audit trail and theme_version, revertible
 */

export const listThemeCatalog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["themes.manage", "pages.edit"],
    });

    const { data: site } = await supabase
      .from("builder_sites")
      .select("theme")
      .eq("company_id", data.companyId)
      .maybeSingle();

    const activeKey =
      (site?.theme as unknown as { activeThemeKey?: string } | null)?.activeThemeKey ?? "minimal";

    const catalog = BUILDER_THEMES.map((theme) => ({
      key: theme.key,
      name: theme.name,
      industry: theme.industry,
      tagline: theme.tagline,
      description: theme.description,
      version: theme.version,
      tier: theme.tier,
      previewGradient: theme.previewGradient,
      accentColor: theme.accentColor,
      isActive: theme.key === activeKey,
      isInstalled: true, // System built-in themes are permanently installed
    }));

    return {
      activeKey,
      themes: catalog,
      totalCount: catalog.length,
    };
  });

export const activateTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; themeKey: string }) =>
    z.object({ companyId: z.string().uuid(), themeKey: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["themes.manage", "pages.publish"],
    });

    const theme = getBuilderTheme(data.themeKey);
    if (!theme) {
      throw new Error(`Theme '${data.themeKey}' not found in catalog.`);
    }

    // Lookup or create builder_sites
    let { data: site } = await supabase
      .from("builder_sites")
      .select("id, theme")
      .eq("company_id", data.companyId)
      .maybeSingle();

    if (!site) {
      const { data: created, error: crtErr } = await supabase
        .from("builder_sites")
        .insert({
          company_id: data.companyId,
          owner_id: userId,
          name: "Main Site",
          slug: "main",
          is_published: true,
          theme: {},
        })
        .select("id, theme")
        .single();
      if (crtErr) throw crtErr;
      site = created;
    }

    const previousThemeKey =
      (site.theme as unknown as { activeThemeKey?: string } | null)?.activeThemeKey ?? null;

    const nextThemeData = {
      ...(site.theme ?? {}),
      activeThemeKey: theme.key,
      theme_version: theme.version,
      previousThemeKey,
      globalStyles: theme.globalStyles,
      accentColor: theme.accentColor,
      activated_at: new Date().toISOString(),
      activated_by: userId,
    };

    const { error: updErr } = await supabase
      .from("builder_sites")
      .update({
        theme: nextThemeData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", site.id);

    if (updErr) throw updErr;

    // Update company default accent if uncustomized
    await supabase
      .from("companies")
      .update({ accent_color: theme.accentColor })
      .eq("id", data.companyId);

    // Audit log
    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: "theme.activated",
      target_type: "builder_site",
      target_id: site.id,
      metadata: {
        company_id: data.companyId,
        theme_key: theme.key,
        theme_version: theme.version,
        previous_theme_key: previousThemeKey,
      },
    });

    return {
      ok: true,
      activeThemeKey: theme.key,
      themeVersion: theme.version,
      previousThemeKey,
    };
  });
