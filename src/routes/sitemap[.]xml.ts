import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";

import { platformPages, solutionPages } from "@/lib/marketing-content";
import { validateSitemap, type SitemapEntry } from "@/lib/public-seo";
import { editorialArticles } from "@/lib/phase-9-editorial";
import { listCompetitors } from "@/lib/comparison-data";

function resolveBaseUrl(request: Request): string {
  const envBase = process.env.PUBLIC_SITE_URL ?? process.env.SITE_URL;
  if (envBase) return envBase.replace(/\/$/, "");
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  return `${proto}://${host}`;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const BASE_URL = resolveBaseUrl(request);
        const staticEntries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/features", changefreq: "weekly", priority: "0.9" },
          { path: "/why-que", changefreq: "monthly", priority: "0.8" },
          { path: "/solutions", changefreq: "monthly", priority: "0.8" },
          { path: "/compare", changefreq: "weekly", priority: "0.8" },
          { path: "/pricing", changefreq: "weekly", priority: "0.9" },
          { path: "/about", changefreq: "monthly", priority: "0.7" },
          // /documentation is a redirect alias for /docs and is
          // deliberately not a sitemap entry (SITEMAP_EXCLUDED_ROUTES).
          { path: "/docs", changefreq: "weekly", priority: "0.7" },
          { path: "/developers", changefreq: "monthly", priority: "0.6" },
          { path: "/resources", changefreq: "monthly", priority: "0.7" },
          { path: "/contact", changefreq: "monthly", priority: "0.7" },
          { path: "/help", changefreq: "monthly", priority: "0.5" },
          { path: "/support", changefreq: "monthly", priority: "0.5" },
          { path: "/status", changefreq: "daily", priority: "0.4" },
          { path: "/security", changefreq: "monthly", priority: "0.6" },
          { path: "/blog", changefreq: "weekly", priority: "0.7" },
          ...editorialArticles.map((article) => ({
            path: `/blog/${article.slug}`,
            changefreq: "monthly" as const,
            priority: "0.7" as const,
            lastmod: new Date(article.updatedAt).toISOString(),
          })),
          { path: "/legal/privacy", changefreq: "yearly", priority: "0.3" },
          { path: "/legal/terms", changefreq: "yearly", priority: "0.3" },
          { path: "/refund-policy", changefreq: "yearly", priority: "0.3" },
          ...Object.keys(platformPages).map((slug) => ({
            path: `/platform/${slug}`,
            changefreq: "monthly" as const,
            priority: "0.8",
          })),
          ...Object.keys(solutionPages).map((slug) => ({
            path: `/solutions/${slug}`,
            changefreq: "monthly" as const,
            priority: "0.8",
          })),
          ...listCompetitors().map((c) => ({
            path: `/compare/${c.slug}`,
            changefreq: "weekly" as const,
            priority: "0.8",
          })),
        ];
        // Phase 3.4: the contract enforces that every statically
        // registered public route appears and no gated path slips in;
        // violations fail with a classified structured error instead of
        // shipping a broken sitemap silently.
        const staticCheck = validateSitemap(staticEntries, BASE_URL);
        if (!staticCheck.ok) {
          const report = [
            ...staticCheck.missing.map((p) => `missing:${p}`),
            ...staticCheck.gated.map((p) => `gated:${p}`),
            ...staticCheck.canonicalErrors,
          ].join("; ");
          throw new Error(`sitemap-validation-failed: ${report}`);
        }
        const entries: SitemapEntry[] = [...staticEntries];

        try {
          const sb = createPublicClient();
          const { data: companies } = await sb
            .from("companies")
            .select("slug, updated_at")
            .eq("is_published", true)
            .order("updated_at", { ascending: false })
            .limit(5000);
          for (const row of companies ?? []) {
            entries.push({
              path: `/u/${row.slug}`,
              changefreq: "weekly",
              priority: "0.8",
              lastmod: row.updated_at
                ? new Date(row.updated_at as string).toISOString()
                : undefined,
            });
          }
          const { data: posts } = await sb
            .from("cms_posts")
            .select("kind, slug, published_at")
            .eq("published", true)
            .limit(5000);
          for (const row of posts ?? []) {
            const prefix = row.kind === "legal" ? "/legal" : row.kind === "doc" ? "/docs" : "/blog";
            entries.push({
              path: `${prefix}/${row.slug}`,
              changefreq: "monthly",
              priority: row.kind === "blog" ? "0.6" : "0.5",
              lastmod: row.published_at ? new Date(row.published_at).toISOString() : undefined,
            });
          }
        } catch {
          /* If the DB read fails we still ship a minimal sitemap. */
        }

        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`,
          ]
            .filter(Boolean)
            .join("\n"),
        );

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            // Short TTL so newly published / deleted CMS posts surface quickly.
            "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
          },
        });
      },
    },
  },
});
