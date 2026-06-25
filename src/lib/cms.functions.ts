import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// ---- RBAC ------------------------------------------------------------------
// super_admin OR owner can use the CMS. Backed by the SQL helper can_edit_cms
// so RLS and our server-side guard agree on the same predicate.
async function assertCmsAccess(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("can_edit_cms", {
    _user_id: context.userId,
  });
  if (error) throw new Response(error.message, { status: 500 });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

export const checkCmsAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("can_edit_cms", {
      _user_id: context.userId,
    });
    return { canEdit: !!data };
  });

const KindSchema = z.enum(["blog", "doc", "legal"]);

// ---- Posts -----------------------------------------------------------------
export const adminListPosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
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
  .middleware([requireSupabaseAuth])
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
  slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/, "lowercase, numbers, dashes only"),
  title: z.string().min(1).max(200),
  excerpt: z.string().max(500).nullable().optional(),
  body_md: z.string().default(""),
  cover_url: z.string().url().nullable().optional().or(z.literal("")),
  seo_title: z.string().max(200).nullable().optional(),
  seo_description: z.string().max(300).nullable().optional(),
  published: z.boolean().default(false),
});

export const adminUpsertPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => UpsertSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const payload: any = {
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

    if (data.id) {
      const { data: row, error } = await context.supabase
        .from("cms_posts")
        .update(payload)
        .eq("id", data.id)
        .select()
        .single();
      if (error) throw new Response(error.message, { status: 500 });
      return row;
    }
    const { data: row, error } = await context.supabase
      .from("cms_posts")
      .insert(payload)
      .select()
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    return row;
  });

export const adminDeletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const { error } = await context.supabase.from("cms_posts").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true };
  });

// ---- Version history -------------------------------------------------------
export const adminListVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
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
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ versionId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertCmsAccess(context);
    const { data: v, error } = await context.supabase
      .from("cms_post_versions")
      .select("post_id, snapshot")
      .eq("id", data.versionId)
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    const s = v.snapshot as any;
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
  .middleware([requireSupabaseAuth])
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
  .middleware([requireSupabaseAuth])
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
