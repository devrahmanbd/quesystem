import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Per-tenant OG/social preview image — rendered as SVG (Workers runtime
 * has no native image libs). Cached at the edge for 24h. Consumers can
 * link directly to `/api/public/og/<slug>.svg`.
 */
export const Route = createFileRoute("/api/public/og/$slug.svg")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const slug =
          (params as { _splat?: string; slug?: string; "slug.svg"?: string }).slug ??
          (params as Record<string, string>)["slug.svg"]?.replace(/\.svg$/i, "") ??
          "";
        const sb = createClient<Database>(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
        );
        const { data: company } = await sb
          .from("companies")
          .select("name, tagline, accent_color, secondary_color, logo_url")
          .eq("slug", slug)
          .eq("is_published", true)
          .maybeSingle();

        const name = company?.name ?? "Que";
        const tagline = (company?.tagline ?? "Bookings, content, and growth.").slice(0, 110);
        const primary = company?.accent_color ?? "#0ea5e9";
        const secondary = company?.secondary_color ?? "#0f172a";

        const esc = (s: string) =>
          s
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");

        const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${esc(primary)}"/>
      <stop offset="100%" stop-color="${esc(secondary)}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <rect x="48" y="48" width="1104" height="534" rx="32" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)"/>
  <text x="96" y="220" font-family="system-ui, -apple-system, Segoe UI, Inter, sans-serif" font-size="76" font-weight="700" fill="#ffffff">${esc(name)}</text>
  <text x="96" y="300" font-family="system-ui, -apple-system, Segoe UI, Inter, sans-serif" font-size="34" font-weight="400" fill="rgba(255,255,255,0.85)">${esc(tagline)}</text>
  <text x="96" y="540" font-family="system-ui, -apple-system, Segoe UI, Inter, sans-serif" font-size="22" font-weight="500" fill="rgba(255,255,255,0.75)">Powered by Que</text>
</svg>`;
        return new Response(svg, {
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
          },
        });
      },
    },
  },
});
