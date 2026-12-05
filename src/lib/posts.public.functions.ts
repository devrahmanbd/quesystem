import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

import { calculateEditorStats } from "@/lib/editor/editor-stats";

function publicClient() {
  return createPublicClient();
}

export interface PublicTenantBlogPostItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  publishedAt: string;
  readingTimeMinutes: number;
  isSticky: boolean;
  authorName: string;
  featuredImageUrl: string | null;
  featuredImageAlt: string | null;
  categories: Array<{ id: string; name: string; slug: string }>;
  tags: Array<{ id: string; name: string; slug: string }>;
}

export interface PublicTenantBlogIndexData {
  company: {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    logoUrl: string | null;
    heroImageUrl: string | null;
    customDomain: string | null;
  };
  posts: PublicTenantBlogPostItem[];
  categories: Array<{ id: string; name: string; slug: string; postCount: number }>;
  tags: Array<{ id: string; name: string; slug: string; postCount: number }>;
  currentCategory: { name: string; slug: string } | null;
  currentTag: { name: string; slug: string } | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

const GetTenantBlogIndexSchema = z.object({
  companySlug: z.string().min(1).max(120),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(10),
  categorySlug: z.string().max(120).optional(),
  tagSlug: z.string().max(120).optional(),
  search: z.string().max(200).optional(),
});

export const getPublicTenantBlogIndex = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => GetTenantBlogIndexSchema.parse(i))
  .handler(async ({ data }): Promise<PublicTenantBlogIndexData> => {
    try {
      const { setTenantPublicContentCacheHeaders } = await import("@/lib/public-tenant.server");
      await setTenantPublicContentCacheHeaders();
    } catch {
      /* not in SSR context */
    }
    const sb = publicClient();

    // 1. Resolve company
    const { data: company, error: compErr } = await sb
      .from("companies")
      .select("id, slug, name, tagline, logo_url, hero_image_url, custom_domain")
      .eq("slug", data.companySlug)
      .eq("is_published", true)
      .maybeSingle();

    if (compErr || !company) {
      throw new Response("Company not found or unpublished", { status: 404 });
    }

    // 2. Fetch categories and tags with counts for this company
    const [catsRes, tagsRes] = await Promise.all([
      sb
        .from("categories")
        .select("id, name, slug")
        .eq("company_id", company.id)
        .order("name", { ascending: true }),
      sb
        .from("tags")
        .select("id, name, slug")
        .eq("company_id", company.id)
        .order("name", { ascending: true }),
    ]);

    const allCategories = catsRes.data ?? [];
    const allTags = tagsRes.data ?? [];

    let currentCategory: { name: string; slug: string } | null = null;
    let targetCategoryId: string | null = null;
    if (data.categorySlug) {
      const match = allCategories.find((c) => c.slug === data.categorySlug);
      if (match) {
        currentCategory = { name: match.name, slug: match.slug };
        targetCategoryId = match.id;
      }
    }

    let currentTag: { name: string; slug: string } | null = null;
    let targetTagId: string | null = null;
    if (data.tagSlug) {
      const match = allTags.find((t) => t.slug === data.tagSlug);
      if (match) {
        currentTag = { name: match.name, slug: match.slug };
        targetTagId = match.id;
      }
    }

    // 3. Filter by category / tag if requested
    let filterPostIds: string[] | null = null;
    if (targetCategoryId) {
      const { data: pcRows } = await sb
        .from("post_categories")
        .select("post_id")
        .eq("category_id", targetCategoryId);
      filterPostIds = (pcRows ?? []).map((r) => r.post_id);
    }

    if (targetTagId) {
      const { data: ptRows } = await sb
        .from("post_tags")
        .select("post_id")
        .eq("tag_id", targetTagId);
      const tagPostIds = (ptRows ?? []).map((r) => r.post_id);
      filterPostIds = filterPostIds
        ? filterPostIds.filter((id) => tagPostIds.includes(id))
        : tagPostIds;
    }

    // 4. Query published posts
    let postsQuery = sb
      .from("posts")
      .select(
        "id, slug, title, excerpt, content_text, published_at, author_id, featured_media_id, content_json",
        { count: "exact" },
      )
      .eq("company_id", company.id)
      .eq("status", "published")
      .lte("published_at", new Date().toISOString());

    if (filterPostIds !== null) {
      if (filterPostIds.length === 0) {
        // No posts match category/tag filter
        return {
          company: {
            id: company.id,
            slug: company.slug,
            name: company.name,
            tagline: company.tagline,
            logoUrl: company.logo_url,
            heroImageUrl: company.hero_image_url,
            customDomain: company.custom_domain,
          },
          posts: [],
          categories: allCategories.map((c) => ({ ...c, postCount: 0 })),
          tags: allTags.map((t) => ({ ...t, postCount: 0 })),
          currentCategory,
          currentTag,
          pagination: {
            page: data.page,
            limit: data.limit,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPrevPage: false,
          },
        };
      }
      postsQuery = postsQuery.in("id", filterPostIds);
    }

    if (data.search && data.search.trim().length > 0) {
      postsQuery = postsQuery.ilike("title", `%${data.search.trim()}%`);
    }

    const fromIndex = (data.page - 1) * data.limit;
    const toIndex = fromIndex + data.limit - 1;

    postsQuery = postsQuery.order("published_at", { ascending: false }).range(fromIndex, toIndex);

    const { data: postRows, count, error: postsErr } = await postsQuery;
    if (postsErr) throw new Response(postsErr.message, { status: 500 });

    const total = count ?? 0;
    const totalPages = Math.ceil(total / data.limit);
    const postIds = (postRows ?? []).map((p) => p.id);

    // 5. Fetch taxonomies, authors, and media for returned posts
    const authorIds = Array.from(
      new Set((postRows ?? []).map((p) => p.author_id).filter((id): id is string => Boolean(id))),
    );

    const mediaIds = Array.from(
      new Set(
        (postRows ?? []).map((p) => p.featured_media_id).filter((id): id is string => Boolean(id)),
      ),
    );

    const [pcRes, ptRes, authorsRes, mediaRes] = await Promise.all([
      postIds.length > 0
        ? sb.from("post_categories").select("post_id, category_id").in("post_id", postIds)
        : { data: [] },
      postIds.length > 0
        ? sb.from("post_tags").select("post_id, tag_id").in("post_id", postIds)
        : { data: [] },
      authorIds.length > 0
        ? sb.from("profiles").select("id, display_name").in("id", authorIds)
        : { data: [] },
      mediaIds.length > 0
        ? sb
            .from("media" as never)
            .select("id, public_url, alt_text")
            .in("id", mediaIds)
        : { data: [] },
    ]);

    const authorMap = new Map((authorsRes.data ?? []).map((a) => [a.id, a.display_name]));
    // media is absent from the generated Tables union (stale
    // generated types); the select returns these three columns.
    const mediaMap = new Map(
      (
        (mediaRes.data ?? []) as unknown as Array<{
          id: string;
          public_url: string | null;
          alt_text: string | null;
        }>
      ).map((m) => [m.id, { url: m.public_url, alt: m.alt_text }]),
    );

    const postCategoriesMap = new Map<string, Array<{ id: string; name: string; slug: string }>>();
    for (const pc of pcRes.data ?? []) {
      const cat = allCategories.find((c) => c.id === pc.category_id);
      if (cat) {
        const list = postCategoriesMap.get(pc.post_id) ?? [];
        list.push(cat);
        postCategoriesMap.set(pc.post_id, list);
      }
    }

    const postTagsMap = new Map<string, Array<{ id: string; name: string; slug: string }>>();
    for (const pt of ptRes.data ?? []) {
      const tag = allTags.find((t) => t.id === pt.tag_id);
      if (tag) {
        const list = postTagsMap.get(pt.post_id) ?? [];
        list.push(tag);
        postTagsMap.set(pt.post_id, list);
      }
    }

    const posts: PublicTenantBlogPostItem[] = (postRows ?? []).map((p) => {
      const contentMeta = (p.content_json as Record<string, unknown>)?._meta as
        Record<string, unknown> | undefined;
      const isSticky = Boolean(contentMeta?.is_sticky);

      const stats = calculateEditorStats(p.content_text || "");
      const authorName = (p.author_id && authorMap.get(p.author_id)) || company.name;
      const media = p.featured_media_id ? mediaMap.get(p.featured_media_id) : null;

      return {
        id: p.id,
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        publishedAt: p.published_at ?? new Date().toISOString(),
        readingTimeMinutes: stats.readingTimeMinutes,
        isSticky,
        authorName,
        featuredImageUrl: media?.url ?? null,
        featuredImageAlt: media?.alt ?? p.title,
        categories: postCategoriesMap.get(p.id) ?? [],
        tags: postTagsMap.get(p.id) ?? [],
      };
    });

    // Sort sticky posts to top within current page
    posts.sort((a, b) => {
      if (a.isSticky && !b.isSticky) return -1;
      if (!a.isSticky && b.isSticky) return 1;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    return {
      company: {
        id: company.id,
        slug: company.slug,
        name: company.name,
        tagline: company.tagline,
        logoUrl: company.logo_url,
        heroImageUrl: company.hero_image_url,
        customDomain: company.custom_domain,
      },
      posts,
      categories: allCategories.map((c) => ({ ...c, postCount: 0 })),
      tags: allTags.map((t) => ({ ...t, postCount: 0 })),
      currentCategory,
      currentTag,
      pagination: {
        page: data.page,
        limit: data.limit,
        total,
        totalPages,
        hasNextPage: data.page < totalPages,
        hasPrevPage: data.page > 1,
      },
    };
  });

export interface PublicTenantBlogPostDetail {
  company: {
    id: string;
    slug: string;
    name: string;
    logoUrl: string | null;
    customDomain: string | null;
  };
  post: {
    id: string;
    slug: string;
    title: string;
    excerpt: string | null;
    contentText: string | null;
    publishedAt: string;
    readingTimeMinutes: number;
    authorName: string;
    authorRole?: string;
    featuredImageUrl: string | null;
    featuredImageAlt: string | null;
    categories: Array<{ id: string; name: string; slug: string }>;
    tags: Array<{ id: string; name: string; slug: string }>;
    seo: Json | null;
  } | null;
  redirect?: {
    destination: string;
    statusCode: number;
  };
}

const GetTenantBlogPostSchema = z.object({
  companySlug: z.string().min(1).max(120),
  postSlug: z.string().min(1).max(120),
});

export const getPublicTenantBlogPost = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => GetTenantBlogPostSchema.parse(i))
  .handler(async ({ data }): Promise<PublicTenantBlogPostDetail> => {
    const sb = publicClient();

    // 1. Resolve company
    const { data: company, error: compErr } = await sb
      .from("companies")
      .select("id, slug, name, logo_url, custom_domain")
      .eq("slug", data.companySlug)
      .eq("is_published", true)
      .maybeSingle();

    if (compErr || !company) {
      throw new Response("Company not found", { status: 404 });
    }

    // 2. Fetch post
    const { data: post, error: postErr } = await sb
      .from("posts")
      .select(
        "id, slug, title, excerpt, content_text, published_at, author_id, featured_media_id, seo, status",
      )
      .eq("company_id", company.id)
      .eq("slug", data.postSlug)
      .eq("status", "published")
      .maybeSingle();

    if (postErr) throw new Response(postErr.message, { status: 500 });

    if (!post) {
      try {
        const { setTenantPrivateNoStoreHeaders } = await import("@/lib/public-tenant.server");
        await setTenantPrivateNoStoreHeaders();
      } catch {
        /* Header helper is best-effort; a failure must not break the post load. */
      }
      // Check 301 redirects table (seo_redirects)
      const fromPath = `/u/${company.slug}/blog/${data.postSlug}`;
      const { data: redirect } = await sb
        .from("seo_redirects")
        .select("to_path, status_code")
        .eq("company_id", company.id)
        .eq("from_path", fromPath)
        .maybeSingle();

      if (redirect) {
        return {
          company: {
            id: company.id,
            slug: company.slug,
            name: company.name,
            logoUrl: company.logo_url,
            customDomain: company.custom_domain,
          },
          post: null,
          redirect: {
            destination: redirect.to_path,
            statusCode: redirect.status_code || 301,
          },
        };
      }

      throw new Response("Post not found", { status: 404 });
    }

    try {
      const { setTenantPublicContentCacheHeaders } = await import("@/lib/public-tenant.server");
      await setTenantPublicContentCacheHeaders();
    } catch {
      /* Header helper is best-effort; a failure must not break the post load. */
    }

    // 3. Load author, media, categories, tags
    const [authorRes, mediaRes, pcRes, ptRes] = await Promise.all([
      post.author_id
        ? sb.from("profiles").select("id, display_name").eq("id", post.author_id).maybeSingle()
        : { data: null },
      post.featured_media_id
        ? sb
            .from("media" as never)
            .select("id, public_url, alt_text")
            .eq("id", post.featured_media_id)
            .maybeSingle()
        : { data: null },
      sb
        .from("post_categories")
        .select("category:categories(id, name, slug)")
        .eq("post_id", post.id),
      sb.from("post_tags").select("tag:tags(id, name, slug)").eq("post_id", post.id),
    ]);

    const authorName = authorRes.data?.display_name || company.name;
    const media = mediaRes.data as unknown as {
      public_url: string | null;
      alt_text: string | null;
    } | null;
    // The category:/tag: joins are not declared in the generated
    // Relationships, so the result rows carry SelectQueryError;
    // the join returns the embedded object (or null) at runtime.
    const categories = (
      (pcRes.data ?? []) as unknown as Array<{
        category: { id: string; name: string; slug: string } | null;
      }>
    ).flatMap((r) => (r.category ? [r.category] : []));
    const tags = (
      (ptRes.data ?? []) as unknown as Array<{
        tag: { id: string; name: string; slug: string } | null;
      }>
    ).flatMap((r) => (r.tag ? [r.tag] : []));

    const stats = calculateEditorStats(post.content_text || "");

    return {
      company: {
        id: company.id,
        slug: company.slug,
        name: company.name,
        logoUrl: company.logo_url,
        customDomain: company.custom_domain,
      },
      post: {
        id: post.id,
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        contentText: post.content_text,
        publishedAt: post.published_at ?? new Date().toISOString(),
        readingTimeMinutes: stats.readingTimeMinutes,
        authorName,
        featuredImageUrl: media?.public_url ?? null,
        featuredImageAlt: media?.alt_text ?? post.title,
        categories,
        tags,
        seo: post.seo ?? null,
      },
    };
  });

function escXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const getPublicTenantBlogRss = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) =>
    z.object({ companySlug: z.string().min(1), baseUrl: z.string().url() }).parse(i),
  )
  .handler(async ({ data }): Promise<string> => {
    const sb = publicClient();

    const { data: company } = await sb
      .from("companies")
      .select("id, slug, name, tagline")
      .eq("slug", data.companySlug)
      .eq("is_published", true)
      .maybeSingle();

    if (!company) throw new Response("Company not found", { status: 404 });

    const { data: posts } = await sb
      .from("posts")
      .select("id, slug, title, excerpt, published_at, author_id")
      .eq("company_id", company.id)
      .eq("status", "published")
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .limit(50);

    const channelTitle = `${company.name} Blog`;
    const channelDesc = company.tagline || `Latest updates and articles from ${company.name}.`;
    const blogUrl = `${data.baseUrl}/u/${company.slug}/blog`;

    const itemsXml = (posts ?? []).map((p) => {
      const postUrl = `${blogUrl}/${p.slug}`;
      const pubDate = p.published_at
        ? new Date(p.published_at).toUTCString()
        : new Date().toUTCString();
      return [
        `    <item>`,
        `      <title>${escXml(p.title)}</title>`,
        `      <link>${escXml(postUrl)}</link>`,
        `      <guid isPermaLink="true">${escXml(postUrl)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        `      <description>${escXml(p.excerpt || p.title)}</description>`,
        `    </item>`,
      ].join("\n");
    });

    return [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
      `  <channel>`,
      `    <title>${escXml(channelTitle)}</title>`,
      `    <link>${escXml(blogUrl)}</link>`,
      `    <description>${escXml(channelDesc)}</description>`,
      `    <language>en-US</language>`,
      `    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
      `    <atom:link href="${escXml(data.baseUrl)}/u/${company.slug}/blog/rss.xml" rel="self" type="application/rss+xml"/>`,
      ...itemsXml,
      `  </channel>`,
      `</rss>`,
    ].join("\n");
  });
