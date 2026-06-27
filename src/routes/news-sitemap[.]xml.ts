/**
 * Google News sitemap for blog posts published in the last 48 hours.
 * Spec: https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
 *
 * Uses relative <loc> values until a project URL is assigned (matches the
 * convention in src/routes/sitemap[.]xml.ts).
 */
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { listCmsPosts } from "@/lib/content.public.functions";

// TODO: replace with your project URL once a project name or custom domain is set.
const BASE_URL = "";
const PUBLICATION_NAME = "QUE";
const PUBLICATION_LANG = "en";

export const Route = createFileRoute("/news-sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const posts = (await listCmsPosts({ data: { kind: "blog" } })) as Array<{
          slug: string;
          title: string;
          published_at: string | null;
        }>;
        const cutoff = Date.now() - 48 * 60 * 60 * 1000;
        const recent = posts.filter(
          (p) => p.published_at && new Date(p.published_at).getTime() >= cutoff,
        );

        const urls = recent
          .map((p) =>
            [
              `  <url>`,
              `    <loc>${BASE_URL}/blog/${p.slug}</loc>`,
              `    <news:news>`,
              `      <news:publication>`,
              `        <news:name>${PUBLICATION_NAME}</news:name>`,
              `        <news:language>${PUBLICATION_LANG}</news:language>`,
              `      </news:publication>`,
              `      <news:publication_date>${p.published_at}</news:publication_date>`,
              `      <news:title>${p.title.replace(/[<&]/g, (c) => (c === "<" ? "&lt;" : "&amp;"))}</news:title>`,
              `    </news:news>`,
              `  </url>`,
            ].join("\n"),
          )
          .join("\n");

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"`,
          `        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">`,
          urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=600",
          },
        });
      },
    },
  },
});
