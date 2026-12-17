import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";

import { BlocksSchema, blocksNeed, type Block } from "@/cms/blocks/registry";
import { normalizeBuilderTree } from "@/lib/builder-normalize";
import {
  buildDefaultMaintenanceTree,
  type SiteMaintenanceConfig,
} from "./builder-maintenance.functions";
import { generateThemeCssBundle } from "./builder-theme-css";
import { resolvePageByPermalink, type PageHierarchyItem } from "./public-permalinks";
import { buildDefault404Tree } from "./builder-404";
import { BuilderTreeSchema } from "@/cms/blocks/builder-contract";
import { recordNotFoundLog } from "./public-tenant.server";
import type { Database, Json } from "@/integrations/supabase/types";

// -----------------------------------------------------------------------------
// PUBLIC, edge-cacheable read path. Uses the publishable key (no JWT verify per
// request) and reads only the narrow published_pages projection, never raw page
// or version rows that can include private draft/review metadata.
// HTML Cache-Control is set on the SSR response; Cloudflare absorbs the load.
// -----------------------------------------------------------------------------

function publicClient() {
  return createPublicClient();
}

async function setEdgeCache() {
  if (typeof window !== "undefined") return;
  try {
    const { setTenantPublicContentCacheHeaders } = await import("@/lib/public-tenant.server");
    await setTenantPublicContentCacheHeaders();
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
        previewToken: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await setEdgeCache();
    const sb = publicClient();

    const { data: company, error: companyErr } = await sb
      .from("companies")
      .select(
        "id, slug, name, tagline, description, logo_url, hero_image_url, accent_color, secondary_color, font_heading, font_body, custom_css, template_key, phone, email, address, is_published, default_currency",
      )
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (companyErr) throw companyErr;
    if (!company) return null;

    // Load builder_sites for global theme, nav, footer, maintenance & route assignment
    const { data: site } = await sb
      .from("builder_sites")
      .select("id, home_document_id, nav, footer, theme")
      .eq("company_id", company.id)
      .maybeSingle();

    const siteTheme = (site?.theme as Record<string, unknown>) ?? {};
    // builder_sites nav/footer are Json columns holding { tree }.
    const siteNav = site?.nav as unknown as { tree?: Json } | null;
    const siteFooter = site?.footer as unknown as { tree?: Json } | null;
    const maintenance = siteTheme.maintenance as SiteMaintenanceConfig | undefined;

    // Step 138: Check owner/preview bypass for maintenance mode
    let isBypassed = false;
    if (
      data.previewToken &&
      maintenance?.bypassToken &&
      data.previewToken === maintenance.bypassToken
    ) {
      isBypassed = true;
    }
    if (!isBypassed) {
      try {
        const { getRequestHeader } = await import("@tanstack/react-start/server");
        const headerToken =
          getRequestHeader("x-preview-token") ?? getRequestHeader("x-bypass-token");
        if (headerToken && maintenance?.bypassToken && headerToken === maintenance.bypassToken) {
          isBypassed = true;
        }
      } catch {
        /* not in request scope */
      }
    }

    const isMaintenanceActive = Boolean(maintenance?.enabled && !isBypassed);

    // Resolve active theme CSS bundle (Step 140)
    const activeThemeKey = (siteTheme.activeThemeKey as string) ?? "coaching";
    const themeBundle = generateThemeCssBundle(activeThemeKey, {
      accentColor: company.accent_color ?? undefined,
      secondaryColor: company.secondary_color ?? undefined,
      fontHeading: company.font_heading ?? undefined,
      fontBody: company.font_body ?? undefined,
    });

    if (isMaintenanceActive) {
      try {
        const { setTenantPrivateNoStoreHeaders } = await import("@/lib/public-tenant.server");
        await setTenantPrivateNoStoreHeaders();
      } catch {
        /* ignore */
      }
      let maintenanceBlocks: Block[] = [];
      if (maintenance?.documentId) {
        const { data: mdoc } = await sb
          .from("builder_documents")
          .select("published_version_id")
          .eq("id", maintenance.documentId)
          .maybeSingle();
        if (mdoc?.published_version_id) {
          const { data: mv } = await sb
            .from("builder_versions")
            .select("tree")
            .eq("id", mdoc.published_version_id)
            .maybeSingle();
          if (mv?.tree) {
            maintenanceBlocks = normalizeBuilderTree(mv.tree);
          }
        }
      }
      if (maintenanceBlocks.length === 0) {
        maintenanceBlocks = normalizeBuilderTree(
          buildDefaultMaintenanceTree(company.name, maintenance?.headline, maintenance?.message),
        );
      }

      return {
        hasPage: true,
        isMaintenanceMode: true,
        origin: "",
        company: {
          ...company,
          logo_url: await signMedia(company.logo_url),
          hero_image_url: await signMedia(company.hero_image_url),
        },
        page: {
          id: "maintenance",
          slug: "maintenance",
          title: maintenance?.headline ?? "Maintenance in Progress",
          seoTitle: `${maintenance?.headline ?? "Maintenance"} — ${company.name}`,
          seoDescription:
            maintenance?.message ?? "We are currently undergoing scheduled maintenance.",
          seoOgImage: null,
        },
        seoMeta: {
          title: `${maintenance?.headline ?? "Maintenance"} — ${company.name}`,
          description: maintenance?.message ?? "Under maintenance.",
          og_title: `${maintenance?.headline ?? "Maintenance"} — ${company.name}`,
          og_description: maintenance?.message ?? "Under maintenance.",
          og_image: null,
          canonical: null,
          twitter_card: "summary",
          robots_index: false,
          robots_follow: false,
          schema_type: "LocalBusiness",
          schema_json: null,
        },
        seoSettings: null,
        blocks: maintenanceBlocks,
        services: [],
        staff: [],
        gallery: [],
        posts: [],
        locations: [],
        locationHours: [],
        companyHours: [],
        siteHeader: null,
        siteFooter: null,
        themeCss: themeBundle.css,
        activeThemeKey,
      };
    }

    const pageSlug = data.pageSlug ?? "home";
    const isHomeRoute = !data.pageSlug || data.pageSlug === "home";

    // published_pages is a VIEW, not a table.
    let page: Pick<
      Database["public"]["Views"]["published_pages"]["Row"],
      "page_id" | "slug" | "title" | "page_seo" | "version_id" | "blocks" | "version_seo"
    > | null = null;
    let resolvedPageId: string | null = null;
    let canonicalPath: string | null = null;
    let breadcrumbs: Array<{ label: string; href: string }> = [
      { label: "Home", href: `/u/${company.slug}` },
    ];

    if (isHomeRoute) {
      const { data: homePage, error: pageErr } = await sb
        .from("published_pages")
        .select("page_id, slug, title, page_seo, version_id, blocks, version_seo")
        .eq("company_id", company.id)
        .eq("slug", "home")
        .maybeSingle();
      if (pageErr) throw pageErr;
      page = homePage;
    } else {
      // Step 189: Query page hierarchy to resolve parent-nested permalinks
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: pageRows } = await supabaseAdmin
        .from("pages")
        .select("id, slug, parent_id, title")
        .eq("company_id", company.id)
        .eq("status", "published");

      if (pageRows && pageRows.length > 0) {
        const resolution = resolvePageByPermalink(pageSlug, pageRows);
        if (resolution) {
          resolvedPageId = resolution.page.id;
          canonicalPath = `/u/${company.slug}/${resolution.canonicalPermalink}`;
          breadcrumbs = [
            { label: "Home", href: `/u/${company.slug}` },
            ...resolution.breadcrumbs.map((b) => ({
              label: b.title,
              href: `/u/${company.slug}/${b.permalink}`,
            })),
          ];
        }
      }

      // Query published_pages for the resolved page or matching slug
      if (resolvedPageId) {
        const { data: matchedPage } = await sb
          .from("published_pages")
          .select("page_id, slug, title, page_seo, version_id, blocks, version_seo")
          .eq("company_id", company.id)
          .eq("page_id", resolvedPageId)
          .maybeSingle();
        page = matchedPage;
      }

      if (!page) {
        const { data: matchedBySlug } = await sb
          .from("published_pages")
          .select("page_id, slug, title, page_seo, version_id, blocks, version_seo")
          .eq("company_id", company.id)
          .eq("slug", pageSlug)
          .maybeSingle();
        page = matchedBySlug;
      }
    }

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

    // Step 139: Homepage assignment check
    if (!hasPage && isHomeRoute && site?.home_document_id) {
      const { data: homeDoc } = await sb
        .from("builder_documents")
        .select("id, published_version_id, name")
        .eq("id", site.home_document_id)
        .eq("company_id", company.id)
        .maybeSingle();
      if (homeDoc?.published_version_id) {
        const { data: hv } = await sb
          .from("builder_versions")
          .select("tree")
          .eq("id", homeDoc.published_version_id)
          .maybeSingle();
        if (hv?.tree) {
          blocks = normalizeBuilderTree(hv.tree);
          hasPage = blocks.length > 0;
          pageSeoTitle = homeDoc.name;
        }
      }
    }

    // Step 139: Blog index assignment check
    const assignedBlogDocId = siteTheme.blog_document_id as string | undefined;
    if (!hasPage && assignedBlogDocId && (pageSlug === "blog" || pageSlug === "posts")) {
      const { data: blogDoc } = await sb
        .from("builder_documents")
        .select("id, published_version_id, name")
        .eq("id", assignedBlogDocId)
        .eq("company_id", company.id)
        .maybeSingle();
      if (blogDoc?.published_version_id) {
        const { data: bv } = await sb
          .from("builder_versions")
          .select("tree")
          .eq("id", blogDoc.published_version_id)
          .maybeSingle();
        if (bv?.tree) {
          blocks = normalizeBuilderTree(bv.tree);
          hasPage = blocks.length > 0;
          pageSeoTitle = blogDoc.name;
        }
      }
    }

    // Fallback: render a published Page Builder document for this slug.
    // builder_documents store a `tree` of legacy block types — normalize first.
    if (!hasPage) {
      const leafSlug = pageSlug.split("/").pop() ?? pageSlug;
      const { data: bdoc } = await sb
        .from("builder_documents")
        .select("id, published_version_id, name")
        .eq("company_id", company.id)
        .or(`slug.eq.${pageSlug},slug.eq.${leafSlug}`)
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
          pageSeoTitle = bdoc.name;
        }
      }
    }

    // Step 189: Honest 404 with editable 404 page (Step 137) when content does not exist
    if (!hasPage && !isHomeRoute) {
      try {
        const { setResponseStatus } = await import("@tanstack/react-start/server");
        setResponseStatus(404);
        const { setTenantPrivateNoStoreHeaders } = await import("@/lib/public-tenant.server");
        await setTenantPrivateNoStoreHeaders();
      } catch {
        /* not in SSR request scope */
      }

      await recordNotFoundLog(company.id, `/u/${company.slug}/${pageSlug}`);

      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: doc404 } = await supabaseAdmin
        .from("builder_documents")
        .select("id, published_version_id, current_version_id")
        .eq("company_id", company.id)
        .eq("slug", "404")
        .maybeSingle();

      let tree404 = buildDefault404Tree(company.name);
      if (doc404) {
        const versionId = doc404.published_version_id ?? doc404.current_version_id;
        if (versionId) {
          const { data: v } = await supabaseAdmin
            .from("builder_versions")
            .select("tree")
            .eq("id", versionId)
            .maybeSingle();
          if (v?.tree) {
            const parsed = BuilderTreeSchema.safeParse(v.tree);
            if (parsed.success) tree404 = parsed.data;
          }
        }
      }

      const blocks404 = normalizeBuilderTree(tree404);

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
        hasPage: false,
        is404: true,
        isMaintenanceMode: false,
        origin,
        company: {
          ...company,
          logo_url: await signMedia(company.logo_url),
          hero_image_url: await signMedia(company.hero_image_url),
        },
        page: {
          id: "404",
          slug: "404",
          title: "Page Not Found (404)",
          seoTitle: `Page Not Found (404) — ${company.name}`,
          seoDescription: "The requested page does not exist.",
          seoOgImage: null,
        },
        seoMeta: {
          title: `Page Not Found (404) — ${company.name}`,
          description: "The requested page does not exist.",
          og_title: `Page Not Found (404) — ${company.name}`,
          og_description: "The requested page does not exist.",
          og_image: null,
          canonical: null,
          twitter_card: "summary",
          robots_index: false,
          robots_follow: false,
          schema_type: "WebPage",
          schema_json: null,
        },
        seoSettings: null,
        blocks: blocks404,
        services: [],
        staff: [],
        gallery: [],
        posts: [],
        locations: [],
        locationHours: [],
        companyHours: [],
        siteHeader: siteNav?.tree ?? null,
        siteFooter: siteFooter?.tree ?? null,
        themeCss: themeBundle.css,
        activeThemeKey,
        breadcrumbs: [
          { label: "Home", href: `/u/${company.slug}` },
          { label: "404 Not Found", href: "" },
        ],
        canonicalPath: null,
      };
    }

    // SEO meta override (per-page) + tenant SEO settings (defaults)
    const seoEntityType = page
      ? page.slug === "home"
        ? "tenant_home"
        : "tenant_page"
      : "tenant_home";
    // The view carries page_id, not id.
    const seoEntityId = page?.page_id ?? company.id;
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
    const needs = hasPage
      ? blocksNeed(blocks)
      : { services: true, staff: true, gallery: true, posts: true };

    // Public location + hours sections (beta v1 residual): active locations
    // and business hours of a published company are anon-readable by RLS;
    // only public-safe fields are selected. Fetched for the fallback home
    // (no CMS page) — a designed page owns its own location content.
    const [
      servicesRes,
      staffRes,
      galleryRes,
      postsRes,
      locationsRes,
      locationHoursRes,
      companyHoursRes,
    ] = await Promise.all([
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
      !hasPage
        ? sb
            .from("locations")
            .select("id, name, address, phone, timezone")
            .eq("company_id", company.id)
            .eq("is_active", true)
            .order("sort_order")
        : Promise.resolve({ data: [], error: null as null }),
      !hasPage
        ? sb
            .from("location_business_hours")
            .select("location_id, weekday, is_closed, start_time, end_time")
            .eq("company_id", company.id)
            .order("weekday")
        : Promise.resolve({ data: [], error: null as null }),
      !hasPage
        ? sb
            .from("company_business_hours")
            .select("weekday, start_time, end_time")
            .eq("company_id", company.id)
            .order("weekday")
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
      isMaintenanceMode: false,
      origin,
      company: { ...company, logo_url: logo, hero_image_url: hero },
      page:
        hasPage && page
          ? {
              id: page.page_id,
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
      locations: locationsRes.data ?? [],
      locationHours: locationHoursRes.data ?? [],
      companyHours: companyHoursRes.data ?? [],
      siteHeader: siteNav?.tree ?? null,
      siteFooter: siteFooter?.tree ?? null,
      themeCss: themeBundle.css,
      activeThemeKey,
      is404: false,
      canonicalPath:
        canonicalPath ?? (origin ? `${origin}/u/${company.slug}/${page?.slug ?? ""}` : null),
      breadcrumbs,
    };
  });

export type TenantPageData = NonNullable<Awaited<ReturnType<typeof getTenantPage>>>;
