import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { BlocksSchema, SeoSchema, blockRegistry } from "@/cms/blocks/registry";

// -----------------------------------------------------------------------------
// Authenticated CMS authoring. RLS scopes every write to company members; the
// is_company_member() RPC is the single source of truth for that check.
// -----------------------------------------------------------------------------

const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9][a-z0-9-]*$/i, "Lowercase letters, numbers, and hyphens only.")
  .refine((s) => !["api", "auth", "book"].includes(s), "Reserved slug.");

export const listMyPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: ok, error: rErr } = await context.supabase.rpc("is_company_member", {
      _company: data.companyId,
      _user: context.userId,
    });
    if (rErr) throw rErr;
    if (!ok) throw new Error("Forbidden");
    const { data: rows, error } = await context.supabase
      .from("pages")
      .select("id, slug, title, status, published_version_id, updated_at")
      .eq("company_id", data.companyId)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const getPageDraft = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error } = await context.supabase
      .from("pages")
      .select(
        "id, company_id, slug, title, status, published_version_id, scheduled_version_id, scheduled_for, published_at, seo",
      )
      .eq("id", data.pageId)
      .single();
    if (error) throw error;
    const { data: ok } = await context.supabase.rpc("is_company_member", {
      _company: page.company_id,
      _user: context.userId,
    });
    if (!ok) throw new Error("Forbidden");

    const { data: latest, error: vErr } = await context.supabase
      .from("page_versions")
      .select("id, version_no, blocks, seo, note, created_at")
      .eq("page_id", page.id)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (vErr) throw vErr;
    return { page, latestVersion: latest };
  });

export const createPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        slug: slugSchema,
        title: z.string().min(1).max(120),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("is_company_member", {
      _company: data.companyId,
      _user: context.userId,
    });
    if (!ok) throw new Error("Forbidden");

    const { enforceQuota } = await import("./quota-enforce");
    await enforceQuota(context.supabase, data.companyId, "pages");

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

    const seedBlocks = [
      {
        id: crypto.randomUUID(),
        type: "hero",
        props: { ...blockRegistry.hero.default, title: data.title },
      },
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        blocks: BlocksSchema,
        seo: SeoSchema.optional(),
        title: z.string().min(1).max(120).optional(),
        note: z.string().max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: page, error } = await context.supabase
      .from("pages")
      .select("id, company_id")
      .eq("id", data.pageId)
      .single();
    if (error) throw error;
    const { data: ok } = await context.supabase.rpc("is_company_member", {
      _company: page.company_id,
      _user: context.userId,
    });
    if (!ok) throw new Error("Forbidden");

    const { data: maxRow, error: mErr } = await context.supabase
      .from("page_versions")
      .select("version_no")
      .eq("page_id", page.id)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (mErr) throw mErr;
    const nextVersion = (maxRow?.version_no ?? 0) + 1;

    const { data: version, error: vErr } = await context.supabase
      .from("page_versions")
      .insert({
        page_id: page.id,
        version_no: nextVersion,
        blocks: data.blocks,
        seo: data.seo ?? {},
        note: data.note ?? null,
        created_by: context.userId,
      })
      .select("id, version_no")
      .single();
    if (vErr) throw vErr;

    if (data.title) {
      const { error: tErr } = await context.supabase
        .from("pages")
        .update({ title: data.title })
        .eq("id", page.id);
      if (tErr) throw tErr;
    }
    return version;
  });

export const publishPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z.object({ pageId: z.string().uuid(), versionId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: page, error } = await context.supabase
      .from("pages")
      .select("id, company_id")
      .eq("id", data.pageId)
      .single();
    if (error) throw error;
    const { data: ok } = await context.supabase.rpc("is_company_member", {
      _company: page.company_id,
      _user: context.userId,
    });
    if (!ok) throw new Error("Forbidden");

    const { data: version, error: vErr } = await context.supabase
      .from("page_versions")
      .select("id, page_id")
      .eq("id", data.versionId)
      .single();
    if (vErr) throw vErr;
    if (version.page_id !== page.id) throw new Error("Version does not belong to page");

    const { error: uErr } = await context.supabase
      .from("pages")
      .update({
        status: "published",
        published_version_id: data.versionId,
        published_at: new Date().toISOString(),
        scheduled_for: null,
        scheduled_version_id: null,
      })
      .eq("id", page.id);
    if (uErr) throw uErr;
    return { ok: true };
  });

export const unpublishPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error } = await context.supabase
      .from("pages")
      .select("id, company_id")
      .eq("id", data.pageId)
      .single();
    if (error) throw error;
    const { data: ok } = await context.supabase.rpc("is_company_member", {
      _company: page.company_id,
      _user: context.userId,
    });
    if (!ok) throw new Error("Forbidden");
    const { error: uErr } = await context.supabase
      .from("pages")
      .update({ status: "draft" })
      .eq("id", page.id);
    if (uErr) throw uErr;
    return { ok: true };
  });

export const deletePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error } = await context.supabase
      .from("pages")
      .select("id, company_id")
      .eq("id", data.pageId)
      .single();
    if (error) throw error;
    const { data: ok } = await context.supabase.rpc("is_company_member", {
      _company: page.company_id,
      _user: context.userId,
    });
    if (!ok) throw new Error("Forbidden");
    const { error: dErr } = await context.supabase.from("pages").delete().eq("id", page.id);
    if (dErr) throw dErr;
    return { ok: true };
  });

// -----------------------------------------------------------------------------
// Scheduling & version history (Phase 1 additions)
// -----------------------------------------------------------------------------

async function loadAuthorizedPage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  pageId: string,
) {
  const { data: page, error } = await context.supabase
    .from("pages")
    .select("id, company_id")
    .eq("id", pageId)
    .single();
  if (error) throw error;
  const { data: ok } = await context.supabase.rpc("is_company_member", {
    _company: page.company_id,
    _user: context.userId,
  });
  if (!ok) throw new Error("Forbidden");
  return page;
}

export const schedulePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        versionId: z.string().uuid(),
        scheduledFor: z.string().datetime(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await loadAuthorizedPage(context, data.pageId);
    const when = new Date(data.scheduledFor);
    if (Number.isNaN(when.getTime())) throw new Error("Invalid scheduled time");
    if (when.getTime() <= Date.now()) throw new Error("Scheduled time must be in the future");

    const { data: version, error: vErr } = await context.supabase
      .from("page_versions")
      .select("id, page_id")
      .eq("id", data.versionId)
      .single();
    if (vErr) throw vErr;
    if (version.page_id !== page.id) throw new Error("Version does not belong to page");

    const { error: uErr } = await context.supabase
      .from("pages")
      .update({
        status: "scheduled",
        scheduled_version_id: data.versionId,
        scheduled_for: when.toISOString(),
      })
      .eq("id", page.id);
    if (uErr) throw uErr;
    return { ok: true };
  });

export const cancelSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const page = await loadAuthorizedPage(context, data.pageId);
    const { data: row } = await context.supabase
      .from("pages")
      .select("published_version_id")
      .eq("id", page.id)
      .single();
    const nextStatus = row?.published_version_id ? "published" : "draft";
    const { error } = await context.supabase
      .from("pages")
      .update({ status: nextStatus, scheduled_for: null, scheduled_version_id: null })
      .eq("id", page.id);
    if (error) throw error;
    return { ok: true };
  });

export const listVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ pageId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await loadAuthorizedPage(context, data.pageId);
    const { data: rows, error } = await context.supabase
      .from("page_versions")
      .select("id, version_no, note, created_at, created_by")
      .eq("page_id", data.pageId)
      .order("version_no", { ascending: false })
      .limit(50);
    if (error) throw error;
    return rows ?? [];
  });

export const revertToVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z.object({ pageId: z.string().uuid(), versionId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await loadAuthorizedPage(context, data.pageId);
    const { data: src, error: sErr } = await context.supabase
      .from("page_versions")
      .select("page_id, blocks, seo")
      .eq("id", data.versionId)
      .single();
    if (sErr) throw sErr;
    if (src.page_id !== page.id) throw new Error("Version does not belong to page");

    const { data: maxRow } = await context.supabase
      .from("page_versions")
      .select("version_no")
      .eq("page_id", page.id)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextVersion = (maxRow?.version_no ?? 0) + 1;

    const { data: copy, error: iErr } = await context.supabase
      .from("page_versions")
      .insert({
        page_id: page.id,
        version_no: nextVersion,
        blocks: src.blocks,
        seo: src.seo,
        note: `Reverted to v${data.versionId.slice(0, 8)}`,
        created_by: context.userId,
      })
      .select("id, version_no")
      .single();
    if (iErr) throw iErr;
    return copy;
  });
