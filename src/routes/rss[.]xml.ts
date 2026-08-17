import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { listCmsPosts } from "@/lib/content.public.functions";
import { editorialArticles } from "@/lib/phase-9-editorial";

const BASE_URL = process.env.PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "";
const FEED_TITLE = "QUE Blog";
const FEED_DESC =
  "Practical editorial thinking about booking operations, availability, self-hosting, tenant isolation, and calm operational software.";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const base = BASE_URL || new URL(request.url).origin;
        const staticItems = editorialArticles.map((article) => ({
          slug: article.slug,
          title: article.title,
          excerpt: article.excerpt,
          publishedAt: article.publishedAt,
        }));
        let cmsItems: Array<{
          slug: string;
          title: string;
          excerpt: string | null;
          published_at: string | null;
        }> = [];
        try {
          cmsItems = (await listCmsPosts({ data: { kind: "blog" } })) as typeof cmsItems;
        } catch (error) {
          console.warn("[rss] CMS feed source unavailable; serving static editorial catalog", {
            message: error instanceof Error ? error.message : "unknown error",
          });
        }
        const known = new Set(staticItems.map((item) => item.slug));
        const items = [
          ...staticItems,
          ...cmsItems
            .filter((item) => !known.has(item.slug))
            .map((item) => ({
              slug: item.slug,
              title: item.title,
              excerpt: item.excerpt ?? "Published QUE editorial content.",
              publishedAt: item.published_at,
            })),
        ]
          .filter((item) => item.publishedAt)
          .slice(0, 50)
          .map((item) => {
            const link = `${base}/blog/${item.slug}`;
            return [
              `    <item>`,
              `      <title>${esc(item.title)}</title>`,
              `      <link>${esc(link)}</link>`,
              `      <guid isPermaLink="true">${esc(link)}</guid>`,
              `      <pubDate>${new Date(item.publishedAt!).toUTCString()}</pubDate>`,
              `      <description>${esc(item.excerpt)}</description>`,
              `    </item>`,
            ].join("\n");
          })
          .join("\n");
        const lastBuild = items.length > 0 ? new Date().toUTCString() : new Date().toUTCString();
        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
          `  <channel>`,
          `    <title>${esc(FEED_TITLE)}</title>`,
          `    <link>${esc(`${base}/blog`)}</link>`,
          `    <description>${esc(FEED_DESC)}</description>`,
          `    <language>en</language>`,
          `    <lastBuildDate>${lastBuild}</lastBuildDate>`,
          `    <atom:link href="${esc(`${base}/rss.xml`)}" rel="self" type="application/rss+xml" />`,
          items,
          `  </channel>`,
          `</rss>`,
        ].join("\n");
        return new Response(xml, {
          headers: {
            "Content-Type": "application/rss+xml; charset=utf-8",
            "Cache-Control": "public, max-age=600",
          },
        });
      },
    },
  },
});
