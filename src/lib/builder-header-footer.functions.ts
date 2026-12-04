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
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Check builder_sites for global header/footer references
    const { data: site } = await supabaseAdmin
      .from("builder_sites")
      .select("id, nav, footer")
      .eq("company_id", data.companyId)
      .maybeSingle();

    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("name")
      .eq("id", data.companyId)
      .single();

    const companyName = company?.name ?? "Aura Studio";

    const header = (site?.nav as any)?.tree
      ? (site?.nav as any).tree
      : buildDefaultHeaderTree(companyName);

    const footer = (site?.footer as any)?.tree
      ? (site?.footer as any).tree
      : buildDefaultFooterTree(companyName);

    return {
      header: header as BuilderTree,
      footer: footer as BuilderTree,
      isCustomHeader: Boolean((site?.nav as any)?.tree),
      isCustomFooter: Boolean((site?.footer as any)?.tree),
    };
  });

export const saveGlobalHeaderFooter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: {
    companyId: string;
    target: "header" | "footer";
    tree: unknown;
  }) =>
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
