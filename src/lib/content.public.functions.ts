import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

const KindSchema = z.enum(["blog", "doc", "legal"]);
export type CmsKind = z.infer<typeof KindSchema>;

export const listCmsPosts = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ kind: KindSchema }).parse(i))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: rows } = await sb
      .from("cms_posts")
      .select("slug, title, excerpt, cover_url, published_at")
      .eq("kind", data.kind)
      .eq("published", true)
      .order("published_at", { ascending: false })
      .limit(200);
    return rows ?? [];
  });

export const getCmsPost = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ kind: KindSchema, slug: z.string().min(1).max(120) }).parse(i))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: row } = await sb
      .from("cms_posts")
      .select("slug, title, excerpt, body_md, cover_url, seo_title, seo_description, published_at")
      .eq("kind", data.kind)
      .eq("slug", data.slug)
      .eq("published", true)
      .maybeSingle();
    return row;
  });

export const listAllPublishedSlugs = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data } = await sb
    .from("cms_posts")
    .select("kind, slug, published_at")
    .eq("published", true)
    .limit(5000);
  return data ?? [];
});

export const getDocsSearchIndex = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data } = await sb
    .from("cms_posts")
    .select("slug, title, excerpt, body_md")
    .eq("kind", "doc")
    .eq("published", true)
    .limit(500);
  return data ?? [];
});

