import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability, CapabilityDeniedError } from "@/lib/require-capability.server";
import { SEO_EDIT_AUTHORITY } from "@/lib/seo-suite-contract";
import { rateLimit, CONTENT_RATE_LIMITS } from "@/lib/rate-limit.server";
import { recordContentAudit, AuditUnavailableError } from "@/lib/audit.server";

async function recordSeoAudit(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string | null,
  targetType: string,
  targetId: string | null,
  after: Record<string, unknown>,
) {
  await recordContentAudit({
    supabase: context.supabase,
    actorId: context.userId,
    action: "content.seo_update",
    targetType,
    targetId,
    companyId,
    after,
  }).catch((err) => {
    if (err instanceof AuditUnavailableError) {
      throw new Response(err.message, { status: 503 });
    }
    throw err;
  });
}

// Phase B (TODO.md step 18): per-object SEO rides content-edit authority;
// global SEO surfaces require seo.manage. Denials keep the generic message.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertSeoCapability(context: any, companyId: string, scope: "perObject" | "global") {
  const spec = SEO_EDIT_AUTHORITY[scope];
  await requireCapability({
    supabase: context.supabase,
    userId: context.userId,
    companyId,
    capability: spec as unknown as readonly string[],
    mode: scope === "perObject" ? SEO_EDIT_AUTHORITY.perObjectMode : "any",
  }).catch((error) => {
    if (error instanceof CapabilityDeniedError) {
      throw new Response("You do not have access to this action.", { status: 403 });
    }
    throw error;
  });
}
import { analyzeSeo, type SeoInput } from "./seo/analyzer";

const EntityType = z.enum([
  "landing",
  "marketing_page",
  "cms_post",
  "tenant_home",
  "tenant_page",
  "service",
  "event",
  "location",
  "blog_post",
]);

const MetaInput = z.object({
  entity_type: EntityType,
  entity_id: z.string().min(1),
  company_id: z.string().uuid().nullable().optional(),
  focus_keyword: z.string().optional().nullable(),
  title: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  canonical: z.string().optional().nullable(),
  og_title: z.string().optional().nullable(),
  og_description: z.string().optional().nullable(),
  og_image: z.string().optional().nullable(),
  twitter_card: z.string().optional().nullable(),
  robots_index: z.boolean().optional(),
  robots_follow: z.boolean().optional(),
  schema_type: z.string().optional().nullable(),
  schema_json: z.any().optional(),
  breadcrumb_label: z.string().optional().nullable(),
  redirect_to: z.string().optional().nullable(),
  redirect_code: z.number().int().optional().nullable(),
  // Analysis inputs (not stored, used to recompute score)
  content: z.string().optional().nullable(),
  slug: z.string().optional().nullable(),
  author_name: z.string().optional().nullable(),
});

export const getSeoMeta = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z.object({ entity_type: EntityType, entity_id: z.string() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("seo_meta")
      .select("*")
      .eq("entity_type", data.entity_type)
      .eq("entity_id", data.entity_id)
      .maybeSingle();
    if (error) throw new Response(error.message, { status: 500 });
    return row;
  });

export const saveSeoMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) => MetaInput.parse(i))
  .handler(async ({ data, context }) => {
    // Phase B (TODO.md step 22): the analyzer is recomputed on every save — cap it.
    const seoRl = await rateLimit({
      bucket: CONTENT_RATE_LIMITS["seo.audit"].bucket,
      key: context.userId,
      tier: CONTENT_RATE_LIMITS["seo.audit"].tier,
      limit: CONTENT_RATE_LIMITS["seo.audit"].limit,
      windowSec: CONTENT_RATE_LIMITS["seo.audit"].windowSec,
      tenantId: data.company_id ?? undefined,
    });
    if (!seoRl.ok) {
      throw new Response("Too many SEO analyses. Please wait a moment and try again.", {
        status: 429,
      });
    }
    if (data.company_id) {
      await assertSeoCapability(context, data.company_id, "perObject");
    }
    const analyzed = analyzeSeo({
      title: data.title,
      description: data.description,
      focusKeyword: data.focus_keyword,
      slug: data.slug,
      content: data.content,
      ogImage: data.og_image,
      canonical: data.canonical,
      schemaType: data.schema_type,
      authorName: data.author_name,
      robotsIndex: data.robots_index,
    } satisfies SeoInput);

    const row = {
      entity_type: data.entity_type,
      entity_id: data.entity_id,
      company_id: data.company_id ?? null,
      focus_keyword: data.focus_keyword ?? null,
      title: data.title ?? null,
      description: data.description ?? null,
      canonical: data.canonical ?? null,
      og_title: data.og_title ?? null,
      og_description: data.og_description ?? null,
      og_image: data.og_image ?? null,
      twitter_card: data.twitter_card ?? "summary_large_image",
      robots_index: data.robots_index ?? true,
      robots_follow: data.robots_follow ?? true,
      schema_type: data.schema_type ?? null,
      schema_json: data.schema_json ?? null,
      breadcrumb_label: data.breadcrumb_label ?? null,
      redirect_to: data.redirect_to ?? null,
      redirect_code: data.redirect_code ?? null,
      score: analyzed.score,
      analysis: analyzed.checks,
      updated_by: context.userId,
    };

    const { data: saved, error } = await context.supabase
      .from("seo_meta")
      .upsert(row, { onConflict: "entity_type,entity_id" })
      .select("*")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    await recordSeoAudit(context, data.company_id ?? null, "seo_meta", saved.id, {
      entity_type: saved.entity_type,
      entity_id: saved.entity_id,
      score: saved.score,
    });
    return { ...saved, _report: analyzed };
  });

export const listSeoRedirects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z.object({ company_id: z.string().uuid().nullable().optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("seo_redirects")
      .select("*")
      .order("created_at", { ascending: false });
    if (data.company_id) q = q.eq("company_id", data.company_id);
    else q = q.is("company_id", null);
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

export const saveSeoRedirect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        company_id: z.string().uuid().nullable().optional(),
        from_path: z.string().min(1),
        to_path: z.string().min(1),
        status_code: z.number().int().default(301),
        active: z.boolean().default(true),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    if (data.company_id) {
      await assertSeoCapability(context, data.company_id, "global");
    }
    const { data: saved, error } = await context.supabase
      .from("seo_redirects")
      .upsert(
        { ...data, company_id: data.company_id ?? null, created_by: context.userId },
        { onConflict: "company_id,from_path" },
      )
      .select("*")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    await recordSeoAudit(context, data.company_id ?? null, "seo_redirect", saved.id, {
      from_path: saved.from_path,
      to_path: saved.to_path,
      status_code: saved.status_code,
      active: saved.active,
    });
    return saved;
  });

export const deleteSeoRedirect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("seo_redirects").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true };
  });

export const listNotFoundLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z.object({ company_id: z.string().uuid().nullable().optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    if (data.company_id) {
      await assertSeoCapability(context, data.company_id, "global");
    }
    let q = context.supabase
      .from("not_found_log")
      .select("*")
      .order("hits", { ascending: false });
    if (data.company_id) q = q.eq("company_id", data.company_id);
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

export const getSeoSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z.object({ company_id: z.string().uuid().nullable().optional() }).parse(i ?? {}),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase.from("seo_settings").select("*").limit(1);
    if (data.company_id) q = q.eq("company_id", data.company_id);
    else q = q.is("company_id", null);
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return rows?.[0] ?? null;
  });

export const saveSeoSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z
      .object({
        company_id: z.string().uuid().nullable().optional(),
        site_name: z.string().optional().nullable(),
        title_template: z.string().optional().nullable(),
        default_og_image: z.string().optional().nullable(),
        twitter_handle: z.string().optional().nullable(),
        organization_json: z.any().optional(),
        enable_breadcrumbs: z.boolean().optional(),
        enable_faq_schema: z.boolean().optional(),
        noindex_archives: z.boolean().optional(),
        auto_internal_links: z.boolean().optional(),
        allow_ai_bots: z.boolean().optional(),
        disallow_paths: z.array(z.string()).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    if (data.company_id) {
      await assertSeoCapability(context, data.company_id, "global");
    }
    const payload = { ...data, company_id: data.company_id ?? null };
    // Upsert by company_id (singleton when null)
    const q = context.supabase.from("seo_settings");
    const existing = data.company_id
      ? await q.select("id").eq("company_id", data.company_id).maybeSingle()
      : await q.select("id").is("company_id", null).maybeSingle();
    if (existing.data?.id) {
      const { data: saved, error } = await context.supabase
        .from("seo_settings")
        .update(payload)
        .eq("id", existing.data.id)
        .select("*")
        .single();
      if (error) throw new Response(error.message, { status: 500 });
      return saved;
    }
    const { data: saved, error } = await context.supabase
      .from("seo_settings")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    return saved;
  });
