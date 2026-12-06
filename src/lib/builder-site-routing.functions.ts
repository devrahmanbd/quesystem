import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";
import { RESERVED_SLUGS } from "@/lib/slug";

/**
 * Step 139: Homepage + blog-index assignment in settings with cycle and validation guards.
 *
 * Controls which builder document renders at `/u/$slug/` and which document serves as
 * the blog index (e.g. `/u/$slug/blog`), with guards preventing:
 * 1. Cycle / identity conflict (home cannot be blog-index)
 * 2. Trashed or non-existent document assignment
 * 3. Cross-tenant document hijacking
 * 4. Reserved slug collision
 */

export class SiteRouteValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SiteRouteValidationError";
  }
}

export interface SiteRouteSettings {
  homeDocumentId: string | null;
  homeDocument: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
  blogDocumentId: string | null;
  blogDocument: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
  eligibleDocuments: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    isPublished: boolean;
  }>;
}

export const getSiteRouteSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<SiteRouteSettings> => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.edit"],
    });

    const [siteRes, docsRes] = await Promise.all([
      supabase
        .from("builder_sites")
        .select("id, home_document_id, theme")
        .eq("company_id", data.companyId)
        .maybeSingle(),
      supabase
        .from("builder_documents")
        .select("id, name, slug, status, published_version_id")
        .eq("company_id", data.companyId)
        .neq("status", "trashed")
        .order("name", { ascending: true }),
    ]);

    const homeDocId = siteRes.data?.home_document_id ?? null;
    const blogDocId =
      (siteRes.data?.theme as unknown as { blog_document_id?: string | null } | null)
        ?.blog_document_id ?? null;

    const docs = docsRes.data ?? [];
    const docMap = new Map(docs.map((d) => [d.id, d]));

    const homeDoc =
      homeDocId && docMap.has(homeDocId)
        ? {
            id: homeDocId,
            name: docMap.get(homeDocId)!.name,
            slug: docMap.get(homeDocId)!.slug,
            status: docMap.get(homeDocId)!.status,
          }
        : null;

    const blogDoc =
      blogDocId && docMap.has(blogDocId)
        ? {
            id: blogDocId,
            name: docMap.get(blogDocId)!.name,
            slug: docMap.get(blogDocId)!.slug,
            status: docMap.get(blogDocId)!.status,
          }
        : null;

    return {
      homeDocumentId: homeDocId,
      homeDocument: homeDoc,
      blogDocumentId: blogDocId,
      blogDocument: blogDoc,
      eligibleDocuments: docs.map((d) => ({
        id: d.id,
        name: d.name,
        slug: d.slug,
        status: d.status,
        isPublished: Boolean(d.published_version_id),
      })),
    };
  });

export const updateSiteRouteSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (d: { companyId: string; homeDocumentId: string | null; blogDocumentId: string | null }) =>
      z
        .object({
          companyId: z.string().uuid(),
          homeDocumentId: z.string().uuid().nullable(),
          blogDocumentId: z.string().uuid().nullable(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    await requireCapability({
      supabase,
      userId,
      companyId: data.companyId,
      capability: ["pages.publish"],
    });

    // Guard 1: Home and Blog Index cannot be assigned to the exact same document
    if (data.homeDocumentId && data.blogDocumentId && data.homeDocumentId === data.blogDocumentId) {
      throw new SiteRouteValidationError(
        "Homepage and Blog Index cannot be assigned to the same page document. Choose distinct pages.",
      );
    }

    // Collect IDs to validate
    const targetIds = [data.homeDocumentId, data.blogDocumentId].filter(Boolean) as string[];

    if (targetIds.length > 0) {
      const { data: docs, error: docErr } = await supabase
        .from("builder_documents")
        .select("id, slug, status, company_id")
        .in("id", targetIds)
        .eq("company_id", data.companyId);

      if (docErr) throw docErr;

      const foundMap = new Map((docs ?? []).map((d) => [d.id, d]));

      // Guard 2: Document existence and workspace tenancy
      for (const id of targetIds) {
        const found = foundMap.get(id);
        if (!found) {
          throw new SiteRouteValidationError(
            `Assigned document (${id}) does not exist in this workspace or was deleted.`,
          );
        }

        // Guard 3: Cannot assign trashed documents
        if (found.status === "trashed") {
          throw new SiteRouteValidationError(
            `Cannot assign document "${found.slug}" as a primary route because it is currently in Trash.`,
          );
        }

        // Guard 4: Reserved slug collision check
        if (
          data.homeDocumentId === id &&
          (RESERVED_SLUGS as readonly string[]).includes(found.slug)
        ) {
          if (found.slug !== "home" && found.slug !== "index") {
            throw new SiteRouteValidationError(
              `Document with slug "${found.slug}" cannot be used as homepage due to system reservation.`,
            );
          }
        }
      }
    }

    // Lookup or initialize builder_sites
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
          home_document_id: data.homeDocumentId,
          theme: {},
        })
        .select("id, theme")
        .single();
      if (crtErr) throw crtErr;
      site = created;
    }

    const currentTheme = (site.theme as Record<string, unknown>) ?? {};
    const nextTheme = {
      ...currentTheme,
      blog_document_id: data.blogDocumentId,
      routes_assigned_at: new Date().toISOString(),
      routes_assigned_by: userId,
    };

    const { error: updErr } = await supabase
      .from("builder_sites")
      .update({
        home_document_id: data.homeDocumentId,
        theme: nextTheme,
        updated_at: new Date().toISOString(),
      })
      .eq("id", site.id);

    if (updErr) throw updErr;

    // Audit log
    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: "site.routes_assigned",
      target_type: "builder_site",
      target_id: site.id,
      metadata: {
        company_id: data.companyId,
        home_document_id: data.homeDocumentId,
        blog_document_id: data.blogDocumentId,
      },
    });

    return {
      ok: true,
      homeDocumentId: data.homeDocumentId,
      blogDocumentId: data.blogDocumentId,
    };
  });
