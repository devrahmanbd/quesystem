import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { recordContentAudit, AuditUnavailableError } from "@/lib/audit.server";
import type { ContentAuditAction } from "@/lib/audit.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// ---- RBAC ------------------------------------------------------------------
// super_admin OR owner can use the CMS. Backed by the SQL helper can_edit_cms
// so RLS and our server-side guard agree on the same predicate.
async function assertCmsAccess(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await context.supabase.rpc("can_edit_cms", {
    _user_id: context.userId,
  });
  if (error) throw new Response(error.message, { status: 500 });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

export const checkCmsAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("can_edit_cms", {
      _user_id: context.userId,
    });
    return { canEdit: !!data };
  });

const KindSchema = z.enum(["blog", "doc", "legal"]);

// ---- Posts -----------------------------------------------------------------
export const adminListPosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) => z.object({ kind: KindSchema.optional() }).parse(i ?? {}))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    let q = context.supabase
      .from("cms_posts")
      .select("id, kind, slug, title, excerpt, published, published_at, updated_at")
      .order("updated_at", { ascending: false });
    if (data.kind) q = q.eq("kind", data.kind);
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

export const adminGetPost = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const { data: row, error } = await context.supabase
      .from("cms_posts")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Response(error.message, { status: 500 });
    return row;
  });

const UpsertSchema = z.object({
  id: z.string().uuid().optional(),
  kind: KindSchema,
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "lowercase, numbers, dashes only"),
  title: z.string().min(1).max(200),
  excerpt: z.string().max(500).nullable().optional(),
  body_md: z.string().default(""),
  cover_url: z.string().url().nullable().optional().or(z.literal("")),
  seo_title: z.string().max(200).nullable().optional(),
  seo_description: z.string().max(300).nullable().optional(),
  published: z.boolean().default(false),
  // Idempotency key (TODO.md step 21): replayed ids return the recorded result.
  operationId: z.string().uuid().optional(),
});

// The validated upsert payload, exported for client form state. (The server
// fn's client-side call signature types `data` as unknown because the
// inputValidator accepts unknown, so consumers cannot recover this type
// from the fn's parameters.)
export type CmsPostUpsertData = z.infer<typeof UpsertSchema>;

export const adminUpsertPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => UpsertSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const command = data.id ? (data.published ? "publish" : "unpublish") : "create";

    // Idempotency (TODO.md step 21): a replayed operation id returns the
    // recorded result instead of re-executing the mutation.
    if (data.operationId) {
      const { data: replayed } = await context.supabase
        .from("cms_operation_events")
        .select("command, result")
        .eq("operation_id", data.operationId)
        .maybeSingle();
      if (replayed) {
        // The result column holds exactly what this handler records below:
        // { id, slug, published } of the saved row.
        const recorded = replayed.result as { id: string; slug: string; published: boolean };
        return { ...recorded, __replayed: replayed.command };
      }
    }

    // Publication authority (TODO.md step 20): the publish/unpublish decision
    // is an explicit server-side assertion, not a UI flag — can_edit_cms
    // (owner/super_admin) already gates the whole fn; this names the decision.
    const isEdit = data.id ? true : false;
    if (data.published || command === "unpublish" || isEdit) {
      const { data: canPublish, error } = await context.supabase.rpc("can_edit_cms", {
        _user_id: context.userId,
      });
      if (error || !canPublish) {
        throw new Response("You do not have access to this action.", { status: 403 });
      }
    }

    const payload: Database["public"]["Tables"]["cms_posts"]["Insert"] = {
      kind: data.kind,
      slug: data.slug,
      title: data.title,
      excerpt: data.excerpt || null,
      body_md: data.body_md,
      cover_url: data.cover_url || null,
      seo_title: data.seo_title || null,
      seo_description: data.seo_description || null,
      published: data.published,
      author_id: context.userId,
      updated_at: new Date().toISOString(),
    };
    if (data.published) payload.published_at = new Date().toISOString();

    let row: Database["public"]["Tables"]["cms_posts"]["Row"] | null = null;
    let wasPublished = false;
    if (data.id) {
      const { data: prev } = await context.supabase
        .from("cms_posts")
        .select("published")
        .eq("id", data.id)
        .maybeSingle();
      wasPublished = !!prev?.published;
      const r = await context.supabase
        .from("cms_posts")
        .update(payload)
        .eq("id", data.id)
        .select()
        .single();
      if (r.error) throw new Response(r.error.message, { status: 500 });
      row = r.data;
    } else {
      const r = await context.supabase.from("cms_posts").insert(payload).select().single();
      if (r.error) throw new Response(r.error.message, { status: 500 });
      row = r.data;
    }
    // Only regenerate when the public surface actually changed.
    const publishStateChanged = wasPublished !== !!data.published;
    if (data.published || publishStateChanged) {
      const trig = !data.id
        ? "create"
        : publishStateChanged
          ? data.published
            ? "publish"
            : "unpublish"
          : "update";
      await runRegen(context, trig, row?.id ?? null);
    }

    // Idempotency ledger (TODO.md step 21): record the operation so replays
    // return this result. Fail-closed — an unrecorded operation is a retry
    // hazard, not a success.
    if (data.operationId) {
      const { error: ledgerError } = await context.supabase.from("cms_operation_events").insert({
        operation_id: data.operationId,
        command,
        post_id: row.id,
        actor_id: context.userId,
        result: { id: row.id, slug: row.slug, published: row.published },
      });
      if (ledgerError) {
        console.error("cms operation ledger insert failed — failing closed", ledgerError.message);
        throw new Response("This action could not be recorded. No success was confirmed.", {
          status: 503,
        });
      }
    }

    // Audit hook (TODO.md step 19): publish/unpublish decisions record actor
    // and before/after publish state.
    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: (!data.id
        ? "content.create"
        : publishStateChanged
          ? data.published
            ? "content.publish"
            : "content.unpublish"
          : "content.update") as ContentAuditAction,
      targetType: "cms_post",
      targetId: row.id,
      companyId: null,
      reason: null,
      before: data.id ? { published: wasPublished } : null,
      after: { published: row.published },
    }).catch((error) => {
      if (error instanceof AuditUnavailableError) {
        throw new Response(error.message, { status: 503 });
      }
      throw error;
    });

    return row;
  });

export const adminDeletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), operationId: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);

    if (data.operationId) {
      const { data: replayed } = await context.supabase
        .from("cms_operation_events")
        .select("command, result")
        .eq("operation_id", data.operationId)
        .maybeSingle();
      if (replayed) {
        return {
          ...(replayed.result as Record<string, unknown>),
          ok: true,
          __replayed: replayed.command,
        };
      }
    }

    const { data: doomed } = await context.supabase
      .from("cms_posts")
      .select("slug, published")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await context.supabase.from("cms_posts").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 500 });
    await runRegen(context, "delete", data.id);

    if (data.operationId) {
      const { error: ledgerError } = await context.supabase.from("cms_operation_events").insert({
        operation_id: data.operationId,
        command: "delete",
        post_id: data.id,
        actor_id: context.userId,
        result: { id: data.id, slug: doomed?.slug ?? null },
      });
      if (ledgerError) {
        console.error("cms operation ledger insert failed — failing closed", ledgerError.message);
        throw new Response("This action could not be recorded. No success was confirmed.", {
          status: 503,
        });
      }
    }

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.delete",
      targetType: "cms_post",
      targetId: data.id,
      companyId: null,
      before: { slug: doomed?.slug ?? null, published: doomed?.published ?? null },
      after: null,
    }).catch((error) => {
      if (error instanceof AuditUnavailableError) {
        throw new Response(error.message, { status: 503 });
      }
      throw error;
    });

    return { ok: true };
  });

// ---- Regeneration job tracking --------------------------------------------
// Sitemap.xml, JSON-LD and robots.txt are dynamic (per-route head() and a
// server route for /sitemap.xml), so "regeneration" really means: warm the
// sitemap cache so the next crawler hit sees fresh content, and record the
// outcome so admins can see if any step failed.
async function runRegen(
  context: { supabase: SupabaseClient<Database>; userId: string },
  trigger: "create" | "update" | "publish" | "unpublish" | "delete" | "manual",
  postId: string | null,
) {
  const { data: job } = await context.supabase
    .from("cms_regen_jobs")
    .insert({
      trigger,
      post_id: postId,
      status: "processing",
      started_at: new Date().toISOString(),
      created_by: context.userId,
    })
    .select("id")
    .single();
  const jobId = job?.id;
  const steps: Record<string, string> = {};
  try {
    // 1. Warm /sitemap.xml so the freshly-published row is in the next crawl.
    const base = process.env.PUBLIC_BASE_URL || "";
    if (base) {
      const r = await fetch(`${base.replace(/\/$/, "")}/sitemap.xml`, { cache: "reload" });
      steps.sitemap = r.ok ? "ok" : `http_${r.status}`;
    } else {
      steps.sitemap = "deferred"; // warmed by the browser after save; see UI
    }
    // 2. robots.txt is a static file in /public — nothing to regenerate.
    steps.robots = "static";
    // 3. JSON-LD is emitted per-route via head() at render time — nothing to bake.
    steps.jsonld = "per_route";
    if (jobId) {
      await context.supabase
        .from("cms_regen_jobs")
        .update({ status: "completed", completed_at: new Date().toISOString(), detail: steps })
        .eq("id", jobId);
    }
  } catch (e) {
    if (jobId) {
      await context.supabase
        .from("cms_regen_jobs")
        .update({
          status: "failed",
          completed_at: new Date().toISOString(),
          error: String(e instanceof Error ? e.message : e),
          detail: steps,
        })
        .eq("id", jobId);
    }
  }
}

export const adminListRegenJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertCmsAccess(context);
    const { data, error } = await context.supabase
      .from("cms_regen_jobs")
      .select("id, trigger, post_id, status, error, detail, started_at, completed_at, created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

export const adminTriggerRegen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertCmsAccess(context);
    await runRegen(context, "manual", null);
    return { ok: true };
  });

// ---- Version history -------------------------------------------------------
export const adminListVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ postId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const { data: rows, error } = await context.supabase
      .from("cms_post_versions")
      .select("id, version_number, created_at, created_by, change_note, snapshot")
      .eq("post_id", data.postId)
      .order("version_number", { ascending: false })
      .limit(50);
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

export const adminRestoreVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ versionId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const { data: v, error } = await context.supabase
      .from("cms_post_versions")
      .select("post_id, snapshot")
      .eq("id", data.versionId)
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    if (!v) throw new Response("Version not found", { status: 404 });
    // The snapshot is the post row's content columns as stored jsonb.
    // body_md is NOT NULL in cms_posts, so a snapshot taken from a
    // post row always carries a string for it.
    const s = v.snapshot as unknown as {
      title: string;
      slug: string;
      excerpt: string | null;
      body_md: string;
      cover_url: string | null;
      seo_title: string | null;
      seo_description: string | null;
    };
    const { data: row, error: uErr } = await context.supabase
      .from("cms_posts")
      .update({
        title: s.title,
        slug: s.slug,
        excerpt: s.excerpt,
        body_md: s.body_md,
        cover_url: s.cover_url,
        seo_title: s.seo_title,
        seo_description: s.seo_description,
        // Restoring content does NOT auto-publish — leaves current publish state alone.
        updated_at: new Date().toISOString(),
      })
      .eq("id", v.post_id)
      .select()
      .single();
    if (uErr) throw new Response(uErr.message, { status: 500 });
    return row;
  });

// ---- Audit log -------------------------------------------------------------
export const adminListCmsAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ postId: z.string().uuid().optional() }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    let q = context.supabase
      .from("audit_log")
      .select("id, actor_id, action, target_id, metadata, created_at")
      .like("action", "cms.%")
      .order("created_at", { ascending: false })
      .limit(100);
    if (data.postId) q = q.eq("target_id", data.postId);
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

// ---- Media uploads for the CMS --------------------------------------------
// Client posts base64 bytes; we write to media bucket under cms/{uuid}.{ext}
// via supabaseAdmin (storage RLS for cms editors is also in place for
// direct client uploads, but routing through the server keeps the editor
// flow simple and consistent across roles).
const UploadSchema = z.object({
  filename: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  base64: z.string().min(1).max(20_000_000), // ~15MB raw
});

export const adminUploadCmsMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => UploadSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ext = (data.filename.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `cms/${crypto.randomUUID()}.${ext || "bin"}`;
    const bytes = Buffer.from(data.base64, "base64");
    const { error } = await supabaseAdmin.storage
      .from("media")
      .upload(path, bytes, { contentType: data.contentType, upsert: false });
    if (error) throw new Response(error.message, { status: 500 });
    return { path, url: `/api/public/m/${path}` };
  });
