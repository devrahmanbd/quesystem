import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability } from "@/lib/require-capability.server";

/**
 * §U6 SEO Crawl Audit Runbook Engine (TODO.md step 185).
 *
 * Simulates a self-crawl audit across all published pages and posts for a tenant workspace:
 * - Missing or suboptimal meta titles (empty, < 20 chars, > 70 chars)
 * - Missing or suboptimal meta descriptions (empty, < 50 chars, > 160 chars)
 * - Duplicate meta titles across distinct routes
 * - Missing featured / Open Graph images
 * - Broken relative internal links within content
 * - Orphan pages (pages with zero incoming internal links from nav menus or other pages)
 * - Computes a quantitative site-wide SEO Health Score (0–100)
 */

export interface ScannableContentItem {
  id: string;
  type: "page" | "post";
  url: string;
  slug: string;
  title: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  featuredImageUrl?: string | null;
  ogImageUrl?: string | null;
  contentHtmlOrText?: string | null;
  isNoIndex?: boolean;
  publishedAt?: string | null;
}

export interface NavItemLink {
  label: string;
  url: string;
}

export type AuditSeverity = "error" | "warning" | "notice";

export interface AuditIssue {
  id: string;
  severity: AuditSeverity;
  code:
    | "MISSING_TITLE"
    | "TITLE_TOO_SHORT"
    | "TITLE_TOO_LONG"
    | "MISSING_DESCRIPTION"
    | "DESCRIPTION_TOO_SHORT"
    | "DESCRIPTION_TOO_LONG"
    | "DUPLICATE_TITLE"
    | "MISSING_IMAGE"
    | "BROKEN_INTERNAL_LINK"
    | "ORPHAN_PAGE"
    | "NOINDEX_WARNING";
  url: string;
  title: string;
  message: string;
  suggestion?: string;
  metadata?: Record<string, unknown>;
}

export interface CrawlAuditResult {
  timestamp: string;
  totalPages: number;
  totalPosts: number;
  scannedCount: number;
  healthScore: number; // 0–100
  summary: {
    criticalErrors: number;
    warnings: number;
    notices: number;
    missingTitles: number;
    missingDescriptions: number;
    duplicateTitles: number;
    missingImages: number;
    brokenLinks: number;
    orphanPages: number;
  };
  issues: AuditIssue[];
  orphanedSlugs: string[];
  duplicateTitleGroups: Record<string, string[]>;
  brokenLinkItems: Array<{ sourceUrl: string; brokenTarget: string }>;
}

/**
 * Extracts internal relative link targets from HTML or raw markdown content.
 */
export function extractInternalLinks(content: string | null | undefined): string[] {
  if (!content) return [];
  const links: string[] = [];

  // Match href="/..." or href="./..." in HTML
  const hrefRegex = /href=["'](\/[^"'#?]*)/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(content)) !== null) {
    if (match[1]) {
      links.push(match[1].replace(/\/+$/, "") || "/");
    }
  }

  // Match markdown links [text](/path)
  const mdRegex = /\[(?:[^\]]+)\]\((\/[^)\s#?]*)\)/gi;
  while ((match = mdRegex.exec(content)) !== null) {
    if (match[1]) {
      links.push(match[1].replace(/\/+$/, "") || "/");
    }
  }

  return Array.from(new Set(links));
}

/**
 * Pure audit evaluation engine.
 */
export function evaluateCrawlAudit(
  items: ScannableContentItem[],
  navLinks: NavItemLink[] = [],
  companySlug = "demo",
): CrawlAuditResult {
  const issues: AuditIssue[] = [];
  const titleMap = new Map<string, string[]>(); // normalizedTitle -> urls[]
  const internalLinkSet = new Set<string>(); // all referenced paths across site
  const validRoutePaths = new Set<string>(); // all known existing paths

  // Pre-seed nav menu link targets into the internal link graph
  navLinks.forEach((nl) => {
    const norm = nl.url.replace(/\/+$/, "") || "/";
    internalLinkSet.add(norm);
  });

  // Pre-populate known valid route paths
  items.forEach((item) => {
    validRoutePaths.add(item.url.replace(/\/+$/, "") || "/");
    // Also add short relative slug path e.g. /services or /blog/first-post
    if (item.type === "page") {
      validRoutePaths.add(item.slug === "home" ? "/" : `/${item.slug}`);
      validRoutePaths.add(`/u/${companySlug}/${item.slug}`);
    } else {
      validRoutePaths.add(`/blog/${item.slug}`);
      validRoutePaths.add(`/u/${companySlug}/blog/${item.slug}`);
    }
  });

  // Standard root paths that are never broken
  validRoutePaths.add("/");
  validRoutePaths.add("/contact");
  validRoutePaths.add("/book");
  validRoutePaths.add(`/u/${companySlug}`);
  validRoutePaths.add(`/u/${companySlug}/book`);
  validRoutePaths.add(`/u/${companySlug}/blog`);

  let missingTitles = 0;
  let missingDescriptions = 0;
  let missingImages = 0;
  const brokenLinkItems: Array<{ sourceUrl: string; brokenTarget: string }> = [];

  // Pass 1: Individual item checks & build link graph
  items.forEach((item) => {
    const effectiveTitle = (item.metaTitle || item.title || "").trim();
    const effectiveDesc = (item.metaDescription || "").trim();

    // 1. Meta Title checks
    if (!effectiveTitle) {
      missingTitles++;
      issues.push({
        id: `title-missing-${item.id}`,
        severity: "error",
        code: "MISSING_TITLE",
        url: item.url,
        title: item.title,
        message: "Missing title tag.",
        suggestion: "Add a concise, descriptive title tag (50–60 characters).",
      });
    } else if (effectiveTitle.length < 20) {
      issues.push({
        id: `title-short-${item.id}`,
        severity: "warning",
        code: "TITLE_TOO_SHORT",
        url: item.url,
        title: item.title,
        message: `Title is only ${effectiveTitle.length} characters long.`,
        suggestion:
          "Expand your title to at least 30–50 characters for better click-through rates.",
      });
    } else if (effectiveTitle.length > 70) {
      issues.push({
        id: `title-long-${item.id}`,
        severity: "warning",
        code: "TITLE_TOO_LONG",
        url: item.url,
        title: item.title,
        message: `Title is ${effectiveTitle.length} characters (may be truncated on SERPs).`,
        suggestion: "Keep title under 65 characters so it does not get cut off by Google.",
      });
    }

    // Title deduplication map tracking
    if (effectiveTitle) {
      const lowerKey = effectiveTitle.toLowerCase();
      const existing = titleMap.get(lowerKey) || [];
      existing.push(item.url);
      titleMap.set(lowerKey, existing);
    }

    // 2. Meta Description checks
    if (!effectiveDesc) {
      missingDescriptions++;
      issues.push({
        id: `desc-missing-${item.id}`,
        severity: "error",
        code: "MISSING_DESCRIPTION",
        url: item.url,
        title: item.title,
        message: "Missing meta description.",
        suggestion:
          "Write a compelling meta description between 120–160 characters summarizing the page.",
      });
    } else if (effectiveDesc.length < 50) {
      issues.push({
        id: `desc-short-${item.id}`,
        severity: "warning",
        code: "DESCRIPTION_TOO_SHORT",
        url: item.url,
        title: item.title,
        message: `Meta description is too short (${effectiveDesc.length} chars).`,
        suggestion: "Expand description to 120–160 characters to inform searchers and improve CTR.",
      });
    } else if (effectiveDesc.length > 165) {
      issues.push({
        id: `desc-long-${item.id}`,
        severity: "notice",
        code: "DESCRIPTION_TOO_LONG",
        url: item.url,
        title: item.title,
        message: `Meta description is ${effectiveDesc.length} characters long.`,
        suggestion: "Aim for 120–160 characters to avoid snippet truncation.",
      });
    }

    // 3. Featured / Social Image checks
    if (!item.featuredImageUrl && !item.ogImageUrl) {
      missingImages++;
      issues.push({
        id: `img-missing-${item.id}`,
        severity: "notice",
        code: "MISSING_IMAGE",
        url: item.url,
        title: item.title,
        message: "No featured or Open Graph image set.",
        suggestion: "Assign an eye-catching 1200×630px image for social sharing previews.",
      });
    }

    // 4. Broken Link extraction & checking
    const outgoingLinks = extractInternalLinks(item.contentHtmlOrText);
    outgoingLinks.forEach((targetPath) => {
      internalLinkSet.add(targetPath);

      // Check if link target is valid
      const cleanTarget = targetPath.replace(/\/+$/, "") || "/";
      if (!validRoutePaths.has(cleanTarget)) {
        brokenLinkItems.push({ sourceUrl: item.url, brokenTarget: targetPath });
        issues.push({
          id: `broken-link-${item.id}-${encodeURIComponent(targetPath)}`,
          severity: "error",
          code: "BROKEN_INTERNAL_LINK",
          url: item.url,
          title: item.title,
          message: `Broken internal link detected: ${targetPath}`,
          suggestion: `Update or remove the link to "${targetPath}" or create a 301 redirect.`,
          metadata: { brokenTarget: targetPath },
        });
      }
    });

    // 5. NoIndex notice
    if (item.isNoIndex) {
      issues.push({
        id: `noindex-${item.id}`,
        severity: "warning",
        code: "NOINDEX_WARNING",
        url: item.url,
        title: item.title,
        message: "Page is marked with noindex directive.",
        suggestion: "Verify this page was intentionally excluded from search engines.",
      });
    }
  });

  // Pass 2: Duplicate Title verification
  const duplicateTitleGroups: Record<string, string[]> = {};
  let duplicateTitlesCount = 0;
  titleMap.forEach((urls, titleKey) => {
    if (urls.length > 1) {
      duplicateTitlesCount += urls.length;
      duplicateTitleGroups[titleKey] = urls;
      urls.forEach((url) => {
        issues.push({
          id: `dup-title-${encodeURIComponent(url)}`,
          severity: "error",
          code: "DUPLICATE_TITLE",
          url,
          title: titleKey,
          message: `Duplicate title tag shared with ${urls.length - 1} other page(s).`,
          suggestion: "Ensure every public page has a unique, descriptive title.",
          metadata: { collidingUrls: urls },
        });
      });
    }
  });

  // Pass 3: Orphan Page detection (pages not linked anywhere)
  const orphanedSlugs: string[] = [];
  items.forEach((item) => {
    // Home page is never an orphan
    if (item.slug === "home" || item.slug === "") return;

    const shortPath = item.type === "page" ? `/${item.slug}` : `/blog/${item.slug}`;
    const fullTenantPath =
      item.type === "page"
        ? `/u/${companySlug}/${item.slug}`
        : `/u/${companySlug}/blog/${item.slug}`;

    const isReferenced =
      internalLinkSet.has(shortPath) ||
      internalLinkSet.has(fullTenantPath) ||
      internalLinkSet.has(item.url);

    if (!isReferenced) {
      orphanedSlugs.push(item.slug);
      issues.push({
        id: `orphan-${item.id}`,
        severity: "warning",
        code: "ORPHAN_PAGE",
        url: item.url,
        title: item.title,
        message: "Orphan page detected: zero internal links point to this page.",
        suggestion: "Add a link from your main navigation menu, footer, or related articles.",
      });
    }
  });

  // Health score calculation
  const criticalErrors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  const notices = issues.filter((i) => i.severity === "notice").length;

  const totalPages = items.filter((i) => i.type === "page").length;
  const totalPosts = items.filter((i) => i.type === "post").length;
  const scannedCount = items.length;

  // Weighted health score (base 100, -8 per critical error, -3 per warning, -1 per notice)
  let rawScore = 100 - criticalErrors * 8 - warnings * 3 - notices * 1;
  if (scannedCount === 0) rawScore = 100;
  const healthScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    timestamp: new Date().toISOString(),
    totalPages,
    totalPosts,
    scannedCount,
    healthScore,
    summary: {
      criticalErrors,
      warnings,
      notices,
      missingTitles,
      missingDescriptions,
      duplicateTitles: duplicateTitlesCount,
      missingImages,
      brokenLinks: brokenLinkItems.length,
      orphanPages: orphanedSlugs.length,
    },
    issues,
    orphanedSlugs,
    duplicateTitleGroups,
    brokenLinkItems,
  };
}

/**
 * Server function: Runs the crawl audit on-demand for a workspace.
 */
export const runTenantCrawlAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data: input, context }) => {
    // Audit fix 2026-12-19: was unauthenticated, accepted an arbitrary
    // companyId, and defaulted to the first company in the database —
    // a cross-tenant service-role read of titles/content/link graph.
    // The audit is a workspace SEO tool: require seo.manage in the named
    // company before any service-role read, and never guess a tenant.
    const companyId = input.companyId;
    await requireCapability({
      supabase: context.supabase,
      userId: context.userId,
      companyId,
      capability: ["seo.manage"],
    });

    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("id, slug")
      .eq("id", companyId)
      .maybeSingle();

    const companySlug = company?.slug || "demo";

    // 1. Fetch published pages
    const { data: pages } = await supabaseAdmin
      .from("published_pages")
      .select("id, slug, title, blocks, published_at")
      .eq("company_id", companyId);

    // 2. Fetch published posts
    const { data: posts } = await supabaseAdmin
      .from("posts")
      .select(
        "id, slug, title, excerpt, content_html, featured_image, published_at, seo_title, seo_description, is_noindex",
      )
      .eq("company_id", companyId)
      .eq("status", "published");

    // 3. Fetch nav menu links
    const { data: navItems } = await supabaseAdmin
      .from("nav_menu_items")
      .select("label, url, target_type, target_id")
      .eq("company_id", companyId);

    const scannableItems: ScannableContentItem[] = [];

    (pages ?? []).forEach((p) => {
      const blocks = (p.blocks as unknown as Array<{ props?: unknown }> | null) ?? [];
      const contentText = blocks.map((b) => JSON.stringify(b.props || {})).join(" ");

      scannableItems.push({
        id: p.id,
        type: "page",
        url: p.slug === "home" ? `/u/${companySlug}` : `/u/${companySlug}/${p.slug}`,
        slug: p.slug,
        title: p.title,
        metaTitle: p.title,
        metaDescription: null,
        contentHtmlOrText: contentText,
        publishedAt: p.published_at,
      });
    });

    (posts ?? []).forEach((p) => {
      scannableItems.push({
        id: p.id,
        type: "post",
        url: `/u/${companySlug}/blog/${p.slug}`,
        slug: p.slug,
        title: p.title,
        metaTitle: p.seo_title || p.title,
        metaDescription: p.seo_description || p.excerpt,
        featuredImageUrl: p.featured_image,
        ogImageUrl: p.featured_image,
        contentHtmlOrText: p.content_html,
        isNoIndex: p.is_noindex,
        publishedAt: p.published_at,
      });
    });

    const navLinks: NavItemLink[] = (navItems ?? []).map((n) => ({
      label: n.label,
      url: n.url || "/",
    }));

    return evaluateCrawlAudit(scannableItems, navLinks, companySlug);
  });
