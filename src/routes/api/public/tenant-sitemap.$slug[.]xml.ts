import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Per-tenant sitemap — lists only the verified tenant's public pages.
 * Surfaced at `/sitemap.xml` for custom domains / wildcard subdomains via
 * host-based rewrite, and reachable directly at `/u/<slug>/sitemap.xml`.
 */
export const Route = createFileRoute("/api/public/tenant-sitemap/$slug.xml")({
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
        const { data: company } = await sb
          .from("companies")
          .select("id, slug, updated_at, custom_domain, custom_domain_status")
          .eq("slug", slug)
          .eq("is_published", true)
          .maybeSingle();
        if (!company) return new Response("not found", { status: 404 });

        const onOwnHost =
          company.custom_domain_status === "verified" &&
          company.custom_domain &&
          host.toLowerCase().includes(company.custom_domain.toLowerCase());
        const prefix = onOwnHost ? "" : `/u/${company.slug}`;

        const urls: string[] = [`${base}${prefix || "/"}`];
        const [{ data: pages }, { data: posts }] = await Promise.all([
          sb
            .from("pages")
            .select("slug, updated_at, status")
            .eq("company_id", company.id)
            .eq("status", "published"),
          sb
            .from("posts")
            .select("slug, updated_at, status, published_at")
            .eq("company_id", company.id)
            .eq("status", "published")
            .lte("published_at", new Date().toISOString()),
        ]);

        for (const p of pages ?? []) {
          urls.push(`${base}${prefix}/${p.slug}`);
        }

        if (posts && posts.length > 0) {
          urls.push(`${base}${prefix}/blog`);
          for (const post of posts) {
            urls.push(`${base}${prefix}/blog/${post.slug}`);
          }
        }

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls.map((u) => `  <url><loc>${u}</loc><changefreq>weekly</changefreq></url>`),
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=300, s-maxage=300",
          },
        });
      },
    },
  },
});
