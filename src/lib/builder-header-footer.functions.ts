import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import { BuilderTreeSchema, type BuilderTree } from "@/cms/blocks/builder-contract";
import { buildDefaultHeaderTree, buildDefaultFooterTree } from "./builder-header-footer";

/**
 * Step 132: Header and Footer builder server functions.
 * Allows retrieving, drafting, and publishing site-level global header and footer documents.
 */

export const getGlobalHeaderFooter = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // Audit fix 2026-12-19: was an unauthenticated service-role read keyed by
    // caller-supplied companyId (cross-tenant). Header/footer trees are
    // workspace content, not a public projection — require an authenticated
    // caller with content-read authority in that company, and read through
    // the caller's RLS-scoped client instead of the service role.
    const { supabase, userId } = context;
    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.read", "themes.manage"],
    });

    // Check builder_sites for global header/footer references
    const { data: site } = await supabase
      .from("builder_sites")
      .select("id, nav, footer")
      .eq("company_id", data.companyId)
      .maybeSingle();

    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", data.companyId)
      .single();

    const companyName = company?.name ?? "Aura Studio";

    // builder_sites nav/footer are Json columns holding { tree }.
    const nav = site?.nav as unknown as { tree?: BuilderTree } | null;
    const footerDoc = site?.footer as unknown as { tree?: BuilderTree } | null;
    const header = nav?.tree ? nav.tree : buildDefaultHeaderTree(companyName);
    const footer = footerDoc?.tree ? footerDoc.tree : buildDefaultFooterTree(companyName);

    return {
      header,
      footer,
      isCustomHeader: Boolean(nav?.tree),
      isCustomFooter: Boolean(footerDoc?.tree),
    };
  });

export const saveGlobalHeaderFooter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; target: "header" | "footer"; tree: unknown }) =>
    z
      .object({
        companyId: z.string().uuid(),
        target: z.enum(["header", "footer"]),
        tree: z.unknown(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.edit", "themes.manage"],
    });

    const parsed = BuilderTreeSchema.safeParse(data.tree);
    if (!parsed.success) {
      throw new Error(`Invalid builder tree: ${parsed.error.issues[0]?.message}`);
    }

    // Ensure builder_sites record exists
    let { data: site } = await supabase
      .from("builder_sites")
      .select("id, nav, footer")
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
        })
        .select("id, nav, footer")
        .single();
      if (crtErr) throw crtErr;
      site = created;
    }

    const updatePayload =
      data.target === "header"
        ? { nav: { tree: parsed.data, updated_at: new Date().toISOString() } }
        : { footer: { tree: parsed.data, updated_at: new Date().toISOString() } };

    const { error: updErr } = await supabase
      .from("builder_sites")
      .update(updatePayload)
      .eq("id", site.id);

    if (updErr) throw updErr;

    // Log audit event
    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: `builder.global_${data.target}_updated`,
      target_type: "builder_site",
      target_id: site.id,
      metadata: {
        company_id: data.companyId,
        sections_count: parsed.data.root.length,
      },
    });

    return { ok: true, target: data.target };
  });
