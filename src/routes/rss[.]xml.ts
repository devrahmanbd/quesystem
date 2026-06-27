/**
 * RSS 2.0 feed for blog posts.
 *
 * Uses relative <link> values until a project URL is assigned (matches the
 * convention in src/routes/sitemap[.]xml.ts and news-sitemap[.]xml.ts).
 * Once a domain is set, swap BASE_URL for the absolute origin so readers
 * and search crawlers resolve item links correctly.
 */
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { listCmsPosts } from "@/lib/content.public.functions";

// TODO: replace with your project URL once a project name or custom domain is set.
const BASE_URL = "";
const FEED_TITLE = "QUE Blog";
const FEED_DESC = "Product updates, customer stories, and notes from the QUE team.";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async () => {
        const posts = (await listCmsPosts({ data: { kind: "blog" } })) as Array<{
          slug: string;
          title: string;
          excerpt: string | null;
          published_at: string | null;
        }>;

        const items = posts
          .filter((p) => p.published_at)
          .slice(0, 50)
          .map((p) => {
            const link = `${BASE_URL}/blog/${p.slug}`;
            const pubDate = new Date(p.published_at!).toUTCString();
            return [
              `    <item>`,
              `      <title>${esc(p.title)}</title>`,
              `      <link>${link}</link>`,
              `      <guid isPermaLink="true">${link}</guid>`,
              `      <pubDate>${pubDate}</pubDate>`,
              p.excerpt ? `      <description>${esc(p.excerpt)}</description>` : null,
            ]
              .filter(Boolean)
              .concat([`    </item>`])
              .join("\n");
          })
          .join("\n");

        const lastBuild = posts[0]?.published_at
          ? new Date(posts[0].published_at).toUTCString()
          : new Date().toUTCString();

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
          `  <channel>`,
          `    <title>${esc(FEED_TITLE)}</title>`,
          `    <link>${BASE_URL}/blog</link>`,
          `    <description>${esc(FEED_DESC)}</description>`,
          `    <language>en</language>`,
          `    <lastBuildDate>${lastBuild}</lastBuildDate>`,
          `    <atom:link href="${BASE_URL}/rss.xml" rel="self" type="application/rss+xml" />`,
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
