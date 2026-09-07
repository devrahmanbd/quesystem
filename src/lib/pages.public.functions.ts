import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import { BlocksSchema, blocksNeed, type Block } from "@/cms/blocks/registry";
import { normalizeBuilderTree } from "@/lib/builder-normalize";

// -----------------------------------------------------------------------------
// PUBLIC, edge-cacheable read path. Uses the publishable key (no JWT verify per
// request) and reads only the narrow published_pages projection, never raw page
// or version rows that can include private draft/review metadata.
// HTML Cache-Control is set on the SSR response; Cloudflare absorbs the load.
// -----------------------------------------------------------------------------

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

async function setEdgeCache() {
  if (typeof window !== "undefined") return;
  try {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("cache-control", "public, s-maxage=60, stale-while-revalidate=600");
  } catch {
    /* Not in a server-request context (e.g. preview build). Safe to ignore. */
  }
}

// Only object keys inside the tenant media namespace may be signed. Without this
// an attacker-controlled row value could coerce a signed URL for any object in
// the bucket (or escape the prefix with `..`).
const MEDIA_KEY = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,511}$/;
function isSafeMediaKey(path: string): boolean {
  return MEDIA_KEY.test(path) && !path.includes("..") && !path.startsWith("/");
}

async function signMedia(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!isSafeMediaKey(path)) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage
    .from("media")
    .createSignedUrl(path, 60 * 60 * 24 * 7);
  return data?.signedUrl ?? null;
}

export const getTenantPage = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({
        slug: z.string().min(1).max(64),
        pageSlug: z.string().min(1).max(120).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await setEdgeCache();
    const sb = publicClient();

    const { data: company, error: companyErr } = await sb
      .from("companies")
      .select(
        "id, slug, name, tagline, description, logo_url, hero_image_url, accent_color, secondary_color, font_heading, font_body, custom_css, template_key, phone, email, address, is_published",
      )
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (companyErr) throw companyErr;
    if (!company) return null;

    const pageSlug = data.pageSlug ?? "home";

    const { data: page, error: pageErr } = await sb
      .from("published_pages")
      .select("page_id, slug, title, page_seo, version_id, blocks, version_seo")
      .eq("company_id", company.id)
      .eq("slug", pageSlug)
      .maybeSingle();
    if (pageErr) throw pageErr;

    let blocks: Block[] = [];
    let pageSeoTitle: string | null = null;
    let pageSeoDescription: string | null = null;
    let pageSeoOgImage: string | null = null;
    let hasPage = false;
    if (page) {
      const parsed = BlocksSchema.safeParse(page.blocks);
      blocks = parsed.success ? parsed.data : [];
      const seo = (page.version_seo ?? page.page_seo ?? {}) as {
        title?: unknown;
        description?: unknown;
        ogImage?: unknown;
      };
      pageSeoTitle = typeof seo.title === "string" ? seo.title : null;
      pageSeoDescription = typeof seo.description === "string" ? seo.description : null;
      pageSeoOgImage = typeof seo.ogImage === "string" ? seo.ogImage : null;
      hasPage = true;
    }

    // Fallback: render a published Page Builder document for this slug.
    // builder_documents store a `tree` of legacy block types — normalize first.
    if (!hasPage) {
      const { data: bdoc } = await sb
        .from("builder_documents")
        .select("id, published_version_id, name")
        .eq("company_id", company.id)
        .eq("slug", pageSlug)
        .eq("status", "published")
        .maybeSingle();
      if (bdoc?.published_version_id) {
        const { data: bv } = await sb
          .from("builder_versions")
          .select("tree")
          .eq("id", bdoc.published_version_id)
          .maybeSingle();
        if (bv?.tree) {
          blocks = normalizeBuilderTree(bv.tree);
          hasPage = blocks.length > 0;
        }
      }
    }

    // SEO meta override (per-page) + tenant SEO settings (defaults)
    const seoEntityType = page
      ? page.slug === "home"
        ? "tenant_home"
        : "tenant_page"
      : "tenant_home";
    const seoEntityId = page?.id ?? company.id;
    const [seoMetaRes, seoSettingsRes] = await Promise.all([
      sb
        .from("seo_meta")
        .select(
          "title, description, og_title, og_description, og_image, canonical, twitter_card, robots_index, robots_follow, schema_type, schema_json",
        )
        .eq("entity_type", seoEntityType)
        .eq("entity_id", seoEntityId)
        .maybeSingle(),
      sb
        .from("seo_settings")
        .select(
          "site_name, title_template, default_og_image, twitter_handle, organization_json, enable_breadcrumbs",
        )
        .eq("company_id", company.id)
        .maybeSingle(),
    ]);
    const seoMeta = seoMetaRes.data ?? null;
    const seoSettings = seoSettingsRes.data ?? null;

    // Decide which ambient tenant data we need based on block usage.
    const needs = hasPage ? blocksNeed(blocks) : { services: true, staff: true, gallery: true, posts: true };

    const [servicesRes, staffRes, galleryRes, postsRes] = await Promise.all([
      needs.services
        ? sb
            .from("services")
            .select("id, name, description, duration_minutes, price_cents")
            .eq("company_id", company.id)
            .eq("is_active", true)
            .order("sort_order")
        : Promise.resolve({ data: [], error: null as null }),
      needs.staff
        ? sb
            .from("staff_members")
            .select("id, display_name, title, bio, avatar_url")
            .eq("company_id", company.id)
            .order("sort_order")
        : Promise.resolve({ data: [], error: null as null }),
      needs.gallery
        ? sb
            .from("gallery_items")
            .select("id, title, caption, image_url")
            .eq("company_id", company.id)
            .order("sort_order")
        : Promise.resolve({ data: [], error: null as null }),
      needs.posts
        ? sb
            .from("posts")
            .select("id, slug, title, excerpt, published_at, updated_at")
            .eq("company_id", company.id)
            .eq("status", "published")
            .order("published_at", { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [], error: null as null }),
    ]);

    const [logo, hero, staffSigned, gallerySigned] = await Promise.all([
      signMedia(company.logo_url),
      signMedia(company.hero_image_url),
      Promise.all(
        (staffRes.data ?? []).map(async (s) => ({
          ...s,
          avatar_url: await signMedia(s.avatar_url),
        })),
      ),
      Promise.all(
        (galleryRes.data ?? []).map(async (g) => ({
          ...g,
          image_url: (await signMedia(g.image_url)) ?? "",
        })),
      ),
    ]);

    // Apply page-level SEO meta overrides on top of block-level seo
    const finalSeoTitle = seoMeta?.title ?? pageSeoTitle;
    const finalSeoDescription = seoMeta?.description ?? pageSeoDescription;
    const finalSeoOgImage = seoMeta?.og_image ?? pageSeoOgImage;

    // Resolve absolute request origin so head() can emit absolute canonical/og:* URLs.
    let origin = "";
    try {
      const { getRequestHeader, getRequestHost } = await import("@tanstack/react-start/server");
      const proto = getRequestHeader("x-forwarded-proto") ?? "https";
      const host = getRequestHost();
      if (host) origin = `${proto}://${host}`;
    } catch {
      /* not in request scope */
    }

    return {
      hasPage,
      origin,
      company: { ...company, logo_url: logo, hero_image_url: hero },
      page:
        hasPage && page
          ? {
              id: page.id,
              slug: page.slug,
              title: page.title,
              seoTitle: finalSeoTitle,
              seoDescription: finalSeoDescription,
              seoOgImage: finalSeoOgImage,
            }
          : seoMeta
            ? {
                id: company.id,
                slug: "home",
                title: company.name,
                seoTitle: finalSeoTitle,
                seoDescription: finalSeoDescription,
                seoOgImage: finalSeoOgImage,
              }
            : null,
      seoMeta,
      seoSettings,
      blocks,
      services: servicesRes.data ?? [],
      staff: staffSigned,
      gallery: gallerySigned,
      posts: postsRes.data ?? [],
    };
  });

export type TenantPageData = NonNullable<Awaited<ReturnType<typeof getTenantPage>>>;
