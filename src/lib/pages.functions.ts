import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BlocksSchema, SeoSchema, blockRegistry } from "@/cms/blocks/registry";

// -----------------------------------------------------------------------------
// Authenticated CMS authoring. RLS scopes every write to company members.
// -----------------------------------------------------------------------------

const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9][a-z0-9-]*$/i, "Lowercase letters, numbers, and hyphens only.")
  .refine((s) => !["api", "auth", "book"].includes(s), "Reserved slug.");

async function assertCompanyMember(supabase: Awaited<ReturnType<typeof getOwnerSupabase>>, companyId: string, userId: string) {
  const { data, error } = await supabase.rpc("is_company_member", { _company: companyId, _user: userId });
  if (error) throw error;
  if (!data) throw new Error("Forbidden");
}
type Ctx = { supabase: any; userId: string };
async function getOwnerSupabase() { return null as never; }

export const listMyPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { companyId: string }; context: Ctx }) => {
    await assertCompanyMember(context.supabase, data.companyId, context.userId);
    const { data: rows, error } = await context.supabase
      .from("pages")
      .select("id, slug, title, status, published_version_id, updated_at")
      .eq("company_id", data.companyId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const getPageDraft = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { pageId: string }; context: Ctx }) => {
    const { data: page, error } = await context.supabase
      .from("pages")
      .select("id, company_id, slug, title, status, published_version_id, seo")
      .eq("id", data.pageId)
      .single();
    if (error) throw error;
    await assertCompanyMember(context.supabase, page.company_id, context.userId);

    // Return the latest version (published or draft) so the editor has something to load.
    const { data: latest, error: vErr } = await context.supabase
      .from("page_versions")
      .select("id, version_no, blocks, seo, created_at")
      .eq("page_id", page.id)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (vErr) throw vErr;
    return { page, latestVersion: latest };
  });

export const createPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      companyId: z.string().uuid(),
      slug: slugSchema,
      title: z.string().min(1).max(120),
    }).parse(input),
  )
  .handler(async ({ data, context }: { data: { companyId: string; slug: string; title: string }; context: Ctx }) => {
    await assertCompanyMember(context.supabase, data.companyId, context.userId);
    const { data: page, error } = await context.supabase
      .from("pages")
      .insert({
        company_id: data.companyId,
        slug: data.slug,
        title: data.title,
        status: "draft",
      })
      .select()
      .single();
    if (error) throw error;

    // Seed an initial version so the editor has a valid starting point.
    const seedBlocks = [
      { id: crypto.randomUUID(), type: "hero", props: { ...blockRegistry.hero.default, title: data.title } },
      { id: crypto.randomUUID(), type: "servicesList", props: blockRegistry.servicesList.default },
      { id: crypto.randomUUID(), type: "cta", props: blockRegistry.cta.default },
    ];
    const { error: vErr } = await context.supabase.from("page_versions").insert({
      page_id: page.id,
      version_no: 1,
      blocks: seedBlocks,
      seo: {},
      created_by: context.userId,
    });
    if (vErr) throw vErr;
    return page;
  });

export const saveDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      pageId: z.string().uuid(),
      blocks: BlocksSchema,
      seo: SeoSchema.optional(),
      title: z.string().min(1).max(120).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }: { data: any; context: Ctx }) => {
    const { data: page, error } = await context.supabase
      .from("pages").select("id, company_id").eq("id", data.pageId).single();
    if (error) throw error;
    await assertCompanyMember(context.supabase, page.company_id, context.userId);

    // Next version number — versions are append-only.
    const { data: maxRow, error: mErr } = await context.supabase
      .from("page_versions").select("version_no").eq("page_id", page.id)
      .order("version_no", { ascending: false }).limit(1).maybeSingle();
    if (mErr) throw mErr;
    const nextVersion = (maxRow?.version_no ?? 0) + 1;

    const { data: version, error: vErr } = await context.supabase
      .from("page_versions")
      .insert({
        page_id: page.id,
        version_no: nextVersion,
        blocks: data.blocks,
        seo: data.seo ?? {},
        created_by: context.userId,
      })
      .select("id, version_no")
      .single();
    if (vErr) throw vErr;

    if (data.title) {
      const { error: tErr } = await context.supabase
        .from("pages").update({ title: data.title }).eq("id", page.id);
      if (tErr) throw tErr;
    }
    return version;
  });

export const publishPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ pageId: z.string().uuid(), versionId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }: { data: { pageId: string; versionId: string }; context: Ctx }) => {
    const { data: page, error } = await context.supabase
      .from("pages").select("id, company_id").eq("id", data.pageId).single();
    if (error) throw error;
    await assertCompanyMember(context.supabase, page.company_id, context.userId);

    // Verify the version belongs to this page.
    const { data: version, error: vErr } = await context.supabase
      .from("page_versions").select("id, page_id").eq("id", data.versionId).single();
    if (vErr) throw vErr;
    if (version.page_id !== page.id) throw new Error("Version does not belong to page");

    const { error: uErr } = await context.supabase
      .from("pages")
      .update({ status: "published", published_version_id: data.versionId })
      .eq("id", page.id);
    if (uErr) throw uErr;
    return { ok: true };
  });

export const unpublishPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { pageId: string }; context: Ctx }) => {
    const { data: page, error } = await context.supabase
      .from("pages").select("id, company_id").eq("id", data.pageId).single();
    if (error) throw error;
    await assertCompanyMember(context.supabase, page.company_id, context.userId);
    const { error: uErr } = await context.supabase
      .from("pages").update({ status: "draft" }).eq("id", page.id);
    if (uErr) throw uErr;
    return { ok: true };
  });

export const deletePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { pageId: string }; context: Ctx }) => {
    const { data: page, error } = await context.supabase
      .from("pages").select("id, company_id").eq("id", data.pageId).single();
    if (error) throw error;
    await assertCompanyMember(context.supabase, page.company_id, context.userId);
    const { error: dErr } = await context.supabase.from("pages").delete().eq("id", page.id);
    if (dErr) throw dErr;
    return { ok: true };
  });
