import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * §U6 Settings-Driven Per-Tenant robots.txt (TODO.md step 178).
 *
 * Implements:
 * - Settings-driven robots.txt generator per tenant
 * - Safe defaults: disallow auth, preview, dashboard, and API paths
 * - Link to dynamic per-tenant sitemap (/sitemap.xml)
 * - Support for custom AI bot directives (allow_ai_bots setting) and custom disallow paths
 */
export const Route = createFileRoute("/api/public/tenant-robots/$slug.txt")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const slug = (
          (params as Record<string, string>).slug ??
          (params as Record<string, string>)["slug.txt"] ??
          ""
        ).replace(/\.txt$/i, "");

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
          .select("id, slug, is_published, custom_domain, custom_domain_status")
          .eq("slug", slug)
          .eq("is_published", true)
          .maybeSingle();

        if (!company) {
          return new Response("User-agent: *\nDisallow: /\n", {
            status: 404,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }

        // Fetch company SEO settings if configured
        const { data: seoSettings } = await sb
          .from("seo_settings")
          .select("allow_ai_bots, disallow_paths")
          .eq("company_id", company.id)
          .maybeSingle();

        const onOwnHost =
          company.custom_domain_status === "verified" &&
          company.custom_domain &&
          host.toLowerCase().includes(company.custom_domain.toLowerCase());

        const sitemapUrl = onOwnHost
          ? `${base}/sitemap.xml`
          : `${base}/api/public/tenant-sitemap/${company.slug}.xml`;

        const disallowPaths = [
          "/auth",
          "/dashboard",
          "/admin",
          "/account",
          "/api/",
          "/preview",
          ...(seoSettings?.disallow_paths ?? []),
        ];

        const lines = [
          "# robots.txt for " + company.slug,
          "User-agent: *",
          ...disallowPaths.map((p) => `Disallow: ${p}`),
          "Allow: /",
          "",
        ];

        if (seoSettings?.allow_ai_bots === false) {
          lines.push(
            "# Disallow common AI scraping crawlers per company settings",
            "User-agent: GPTBot",
            "Disallow: /",
            "",
            "User-agent: CCBot",
            "Disallow: /",
            "",
            "User-agent: Google-Extended",
            "Disallow: /",
            "",
            "User-agent: Anthropic-AI",
            "Disallow: /",
            "",
          );
        }

        lines.push(`Sitemap: ${sitemapUrl}`);

        return new Response(lines.join("\n"), {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=600, s-maxage=600",
          },
        });
      },
    },
  },
});
