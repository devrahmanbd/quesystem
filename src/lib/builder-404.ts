import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  createDefaultGlobalStyles,
  BuilderTreeSchema,
  type BuilderTree,
} from "@/cms/blocks/builder-contract";
import type { Json } from "@/integrations/supabase/types";

/**
 * Step 137: Editable 404 page as a builder document with safe fallback when unset.
 */

export function buildDefault404Tree(companyName = "Aura Studio"): BuilderTree {
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    globalStyles: createDefaultGlobalStyles(),
    root: [
      {
        id: "sec_404_hero",
        template: "landing",
        containerWidth: "boxed",
        gap: "none",
        columns: [
          {
            id: "col_404_hero",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk_404_hero",
                type: "hero",
                props: {
                  eyebrow: "404 Error",
                  title: "Page Not Found",
                  subtitle: `We could not find the page you were looking for at ${companyName}. It may have been moved, renamed, or deleted.`,
                  ctaLabel: "Return to Home",
                  ctaHref: "/",
                },
                style: {
                  bg: "bg",
                  color: "fg",
                  paddingTop: "2xl",
                  paddingBottom: "2xl",
                },
              },
            ],
          },
        ],
      },
    ],
    seo: {
      title: `Page Not Found (404) | ${companyName}`,
      description: "The requested page does not exist.",
      noIndex: true,
    },
  };
}

export const get404PageTree = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // Audit fix 2026-12-19: was an unauthenticated service-role read keyed by
    // caller-supplied companyId, leaking the unpublished current 404 tree of
    // any tenant. Require content-read authority in that company and read
    // through the caller's RLS-scoped client.
    const { supabase, userId } = context;
    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.read"],
    });

    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", data.companyId)
      .single();

    const companyName = company?.name ?? "Aura Studio";

    // Query builder_documents for custom 404 page document
    const { data: doc } = await supabase
      .from("builder_documents")
      .select("id, published_version_id, current_version_id")
      .eq("company_id", data.companyId)
      .eq("slug", "404")
      .maybeSingle();

    if (doc) {
      const versionId = doc.published_version_id ?? doc.current_version_id;
      if (versionId) {
        const { data: v } = await supabase
          .from("builder_versions")
          .select("tree")
          .eq("id", versionId)
          .maybeSingle();

        if (v?.tree) {
          const parsed = BuilderTreeSchema.safeParse(v.tree);
          if (parsed.success) {
            return {
              tree: parsed.data,
              isCustom: true,
              documentId: doc.id,
            };
          }
        }
      }
    }

    return {
      tree: buildDefault404Tree(companyName),
      isCustom: false,
      documentId: null,
    };
  });

export const save404PageTree = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string; tree: unknown }) =>
    z.object({ companyId: z.string().uuid(), tree: z.unknown() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.edit", "pages.publish"],
    });

    const parsed = BuilderTreeSchema.safeParse(data.tree);
    if (!parsed.success) {
      throw new Error(`Invalid builder tree for 404 page: ${parsed.error.issues[0]?.message}`);
    }

    // Ensure 404 builder document exists
    let { data: doc } = await supabase
      .from("builder_documents")
      .select("id, current_version_id")
      .eq("company_id", data.companyId)
      .eq("slug", "404")
      .maybeSingle();

    if (!doc) {
      const { data: created, error: crtErr } = await supabase
        .from("builder_documents")
        .insert({
          company_id: data.companyId,
          owner_id: userId,
          name: "404 Not Found Page",
          slug: "404",
          kind: "page",
          status: "published",
        })
        .select("id, current_version_id")
        .single();
      if (crtErr) throw crtErr;
      doc = created;
    }

    // Insert new version
    const { data: version, error: verErr } = await supabase
      .from("builder_versions")
      .insert({
        document_id: doc.id,
        created_by: userId,
        kind: "publish",
        version_number: 1,
        tree: parsed.data as unknown as Json,
      })
      .select("id")
      .single();

    if (verErr) throw verErr;

    // Update document published pointer
    await supabase
      .from("builder_documents")
      .update({
        published_version_id: version.id,
        current_version_id: version.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", doc.id);

    return {
      ok: true,
      documentId: doc.id,
      versionId: version.id,
    };
  });
