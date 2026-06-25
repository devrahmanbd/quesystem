import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

const KindSchema = z.enum(["blog", "doc", "legal"]);

export const adminListPosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ kind: KindSchema.optional() }).parse(i ?? {}))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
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
    await assertAdmin(context);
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
    await assertAdmin(context);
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
    await assertAdmin(context);
    const { error } = await context.supabase.from("cms_posts").delete().eq("id", data.id);
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true };
  });
