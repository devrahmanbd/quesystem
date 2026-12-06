import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

/**
 * Step 135: Brand sync & drift detection.
 * Pulls workspace brand tokens (logo, accent color) into builder_sites.theme.
 * Also detects drift between company workspace brand tokens and the active builder theme.
 */

export interface BrandDriftReport {
  hasDrift: boolean;
  driftFields: Array<{
    field: string;
    companyValue: string | null;
    siteThemeValue: string | null;
  }>;
}

export const detectBrandDrift = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<BrandDriftReport> => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["themes.manage", "pages.edit"],
    });

    const [coRes, siteRes] = await Promise.all([
      supabase
        .from("companies")
        .select("brand_primary, brand_secondary, brand_font, brand_logo_url")
        .eq("id", data.companyId)
        .single(),
      supabase.from("builder_sites").select("theme").eq("company_id", data.companyId).maybeSingle(),
    ]);

    const company = coRes.data;
    // builder_sites.theme is a Json column holding { brand }.
    const siteTheme =
      (
        siteRes.data?.theme as unknown as {
          brand?: {
            primary?: string | null;
            secondary?: string | null;
            font?: string | null;
            logo?: string | null;
          };
        } | null
      )?.brand ?? {};

    const driftFields: BrandDriftReport["driftFields"] = [];

    const checks = [
      { field: "primaryColor", co: company?.brand_primary, theme: siteTheme.primary },
      { field: "secondaryColor", co: company?.brand_secondary, theme: siteTheme.secondary },
      { field: "font", co: company?.brand_font, theme: siteTheme.font },
      { field: "logoUrl", co: company?.brand_logo_url, theme: siteTheme.logo },
    ];

    for (const c of checks) {
      const coVal = c.co ? String(c.co).trim() : null;
      const thVal = c.theme ? String(c.theme).trim() : null;
      if (coVal !== thVal && (coVal || thVal)) {
        driftFields.push({
          field: c.field,
          companyValue: coVal,
          siteThemeValue: thVal,
        });
      }
    }

    return {
      hasDrift: driftFields.length > 0,
      driftFields,
    };
  });

/**
 * Pulls the owning company's brand settings into builder_sites.theme so the
 * builder render and the marketing chrome never drift apart.
 */
export const syncBuilderThemeFromCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { siteId?: string; companyId?: string }) =>
    z
      .object({ siteId: z.string().uuid().optional(), companyId: z.string().uuid().optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const companyId = data.companyId;
    if (companyId) {
      await requireCapability({
        supabase,
        userId,
        companyId,
        capability: ["themes.manage", "pages.edit"],
      });
    }

    // Resolve sites to update.
    let sites: Array<{ id: string; company_id: string | null; theme: Json | null }>;
    if (data.siteId) {
      const { data: s } = await supabase
        .from("builder_sites")
        .select("id, company_id, theme")
        .eq("id", data.siteId)
        .maybeSingle();
      sites = s ? [s] : [];
    } else if (data.companyId) {
      const { data: s } = await supabase
        .from("builder_sites")
        .select("id, company_id, theme")
        .eq("company_id", data.companyId);
      sites = s ?? [];
    } else {
      return { synced: 0 };
    }
    if (sites.length === 0) return { synced: 0 };

    const companyIds = Array.from(
      new Set(sites.map((s) => s.company_id).filter(Boolean)),
    ) as string[];
    if (companyIds.length === 0) return { synced: 0 };
    const { data: companies } = await supabase
      .from("companies")
      .select("id, brand_primary, brand_secondary, brand_font, brand_logo_url, theme_settings")
      .in("id", companyIds);
    // companies.brand_* / theme_settings are absent from the generated
    // companies Row (stale generated types); the select returns them.
    const byId = new Map(
      (
        (companies ?? []) as unknown as Array<{
          id: string;
          brand_primary: string | null;
          brand_secondary: string | null;
          brand_font: string | null;
          brand_logo_url: string | null;
          theme_settings: Json | null;
        }>
      ).map((c) => [c.id, c]),
    );

    let synced = 0;
    for (const site of sites) {
      const co = site.company_id ? byId.get(site.company_id) : null;
      if (!co) continue;
      const merged = {
        ...((site.theme ?? {}) as { [key: string]: Json }),
        brand: {
          primary: co.brand_primary ?? null,
          secondary: co.brand_secondary ?? null,
          font: co.brand_font ?? null,
          logo: co.brand_logo_url ?? null,
          ...((co.theme_settings ?? {}) as { [key: string]: Json }),
        },
      };
      const { error } = await supabase
        .from("builder_sites")
        .update({ theme: merged, theme_synced_from_company_at: new Date().toISOString() })
        .eq("id", site.id);
      if (!error) synced++;
    }
    return { synced };
  });
