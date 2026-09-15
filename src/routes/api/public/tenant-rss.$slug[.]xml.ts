import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function escXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Per-tenant RSS 2.0 feed — lists the verified tenant's published blog posts.
 * Reachable at `/api/public/tenant-rss/<slug>.xml` or `/u/<slug>/blog/rss.xml`.
 */
export const Route = createFileRoute("/api/public/tenant-rss/$slug.xml")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const slug = (
          (params as Record<string, string>).slug ??
          (params as Record<string, string>)["slug.xml"] ??
          ""
        ).replace(/\.xml$/i, "");

        const url = new URL(request.url);
        const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
        const host =
          request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
        const base = `${proto}://${host}`;

        const sb = createClient<Database>(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
        );

        const { data: company } = await (sb as any)
          .from("companies")
          .select("id, slug, name, tagline")
          .eq("slug", slug)
          .eq("is_published", true)
          .maybeSingle();

        if (!company) return new Response("Tenant not found", { status: 404 });

        const onOwnHost = false; //
          // company.custom_domain_status === "verified" &&
          // company.custom_domain &&
          // host.toLowerCase().includes(company.custom_domain.toLowerCase());
        const prefix = onOwnHost ? "" : `/u/${company.slug}`;

        const { data: posts } = await (sb as any)
          .from("posts")
          .select("id, slug, title, excerpt, published_at")
          .eq("company_id", company.id)
          .eq("status", "published")
          .lte("published_at", new Date().toISOString())
          .order("published_at", { ascending: false })
          .limit(50);

        const blogUrl = `${base}${prefix}/blog`;
        const channelTitle = `${company.name} Blog`;
        const channelDesc =
          company.tagline || `Latest updates and articles from ${company.name}.`;

        const itemsXml = ((posts as any[]) ?? []).map((p: any) => {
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

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
          `  <channel>`,
          `    <title>${escXml(channelTitle)}</title>`,
          `    <link>${escXml(blogUrl)}</link>`,
          `    <description>${escXml(channelDesc)}</description>`,
          `    <language>en-US</language>`,
          `    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
          `    <atom:link href="${escXml(base)}${prefix}/blog/rss.xml" rel="self" type="application/rss+xml"/>`,
          ...itemsXml,
          `  </channel>`,
          `</rss>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/rss+xml; charset=utf-8",
            "Cache-Control": "public, max-age=600, s-maxage=600",
          },
        });
      },
    },
  },
});
