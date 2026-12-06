import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability, CapabilityDeniedError } from "@/lib/require-capability.server";
import { STARTER_TEMPLATES, getStarterTemplate } from "./builder-templates";
import { BuilderTreeSchema, type BuilderTree } from "@/cms/blocks/builder-contract";
import type { Json } from "@/integrations/supabase/types";

/**
 * Step 129, 130, 131: Templates Server Functions.
 *
 * 129: listStarterTemplates
 * 130: saveAsCompanyTemplate (owner/admin capability, audited)
 * 131: listCompanyTemplates & deleteCompanyTemplate
 */

export const listStarterTemplates = createServerFn({ method: "GET" }).handler(async () => {
  return STARTER_TEMPLATES.map((t) => ({
    key: t.key,
    name: t.name,
    category: t.category,
    description: t.description,
    version: t.version,
    previewGradient: t.previewGradient,
  }));
});

export const listCompanyTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Must have pages.edit capability in this company
    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: "pages.edit",
    });

    const { data: rows, error } = await supabase
      .from("builder_templates")
      .select("id, name, kind, category, thumbnail_url, is_system, created_at, updated_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return rows ?? [];
  });

export const saveAsCompanyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (d: {
      companyId: string;
      name: string;
      category?: string;
      description?: string;
      tree: unknown;
    }) =>
      z
        .object({
          companyId: z.string().uuid(),
          name: z.string().min(1).max(100),
          category: z.string().max(40).optional(),
          description: z.string().max(250).optional(),
          tree: z.unknown(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Step 130: owner/admin capability requirement (pages.manage or pages.publish)
    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: "pages.publish",
    });

    // Validate tree shape strictly
    const parsed = BuilderTreeSchema.safeParse(data.tree);
    if (!parsed.success) {
      throw new Error(`Invalid builder tree format: ${parsed.error.issues[0]?.message}`);
    }

    const { data: inserted, error } = await supabase
      .from("builder_templates")
      .insert({
        name: data.name.trim(),
        kind: "custom",
        category: data.category?.trim() || "custom",
        owner_id: userId,
        is_system: false,
        tree: parsed.data as Json,
      })
      .select("id, name, created_at")
      .single();

    if (error) throw error;

    // Audit log
    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: "builder.template_created",
      target_type: "builder_template",
      target_id: inserted.id,
      metadata: {
        company_id: data.companyId,
        template_name: data.name,
        sections_count: parsed.data.root.length,
      },
    });

    return inserted;
  });

export const getCompanyTemplateTree = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; templateId: string }) =>
    z
      .object({
        companyId: z.string().uuid(),
        templateId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: "pages.edit",
    });

    const { data: row, error } = await supabase
      .from("builder_templates")
      .select("id, name, tree")
      .eq("id", data.templateId)
      .single();

    if (error) throw error;
    return row;
  });
