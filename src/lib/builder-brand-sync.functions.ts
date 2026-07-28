import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Pulls the owning company's brand settings into builder_sites.theme so the
 * builder render and the marketing chrome never drift apart. Called from the
 * builder save path and from the Branding panel on save.
 */
export const syncBuilderThemeFromCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { siteId?: string; companyId?: string }) =>
    z
      .object({ siteId: z.string().uuid().optional(), companyId: z.string().uuid().optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    // Resolve sites to update.
    let sites: Array<{ id: string; company_id: string | null; theme: any }>;
    if (data.siteId) {
      const { data: s } = await supabase
        .from("builder_sites")
        .select("id, company_id, theme")
        .eq("id", data.siteId)
        .maybeSingle();
      sites = s ? [s as any] : [];
    } else if (data.companyId) {
      const { data: s } = await supabase
        .from("builder_sites")
        .select("id, company_id, theme")
        .eq("company_id", data.companyId);
      sites = (s as any[]) ?? [];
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
    const byId = new Map((companies ?? []).map((c: any) => [c.id, c]));

    let synced = 0;
    for (const site of sites) {
      const co: any = site.company_id ? byId.get(site.company_id) : null;
      if (!co) continue;
      const merged = {
        ...(site.theme ?? {}),
        brand: {
          primary: co.brand_primary ?? null,
          secondary: co.brand_secondary ?? null,
          font: co.brand_font ?? null,
          logo: co.brand_logo_url ?? null,
          ...(co.theme_settings ?? {}),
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
