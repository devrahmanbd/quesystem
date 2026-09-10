import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { LOGO_CORAL, LOGO_CORAL_LIGHT, LOGO_INK_DARK } from "@/lib/asset-policy";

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
        // Tenant themes may pick their own background gradients, but the
        // QUE identity mark is fixed to its approved hues — the coral
        // signal dots never follow an arbitrary tenant palette.
        const safeColor = (value: string | null | undefined, fallback: string) =>
          /^#[0-9a-fA-F]{6}$/.test(value ?? "") ? value! : fallback;
        const primary = safeColor(company?.accent_color, "#0ea5e9");
        const secondary = safeColor(company?.secondary_color, "#0f172a");
        const mark = {
          stripes: LOGO_INK_DARK,
          coral: LOGO_CORAL,
          coralLight: LOGO_CORAL_LIGHT,
        };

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
  <!-- Canonical QUE identity mark — geometry frozen by public/que-logo.svg
       (Phase 2.3 asset policy; accent dot fixed, never tenant-tinted). -->
  <g transform="translate(96, 408) scale(0.12)">
    <path fill="${mark.stripes}" d="m277.11 429.41c-25.41-63.36 2.37-109.93 36.09-133.4 60.24-41.97 147-79.18 262.5-101.91 273.72-53.93 128.8-216.15-82.74-180.87-54.75 9.14-105.77 31.64-152.27 57.94-142.54 80.59-226.47 255.14-64.1 358.76-53.93 53.92-73.09 125.6 3.41 226.99-21.02-44.34-2-91.81 36.03-110.08 51.47-24.81 125.53-41.52 183.83-67 141.73-61.8 158.74-253.58-43.89-158.28-59.35 27.93-132.07 61.28-178.86 107.85z"/>
    <path fill="${mark.coral}" d="m381.32 616.96c-57.05 0-103.25 46.2-103.25 103.25 0 56.97 46.2 103.24 103.25 103.24 57.04 0 103.24-46.27 103.24-103.24 0-57.05-46.2-103.25-103.24-103.25z"/>
    <text x="960" y="580" font-family="Sora, system-ui, -apple-system, sans-serif" font-size="330" font-weight="700" fill="#ffffff">QUE</text>
  </g>
  <text x="96" y="220" font-family="Sora, system-ui, -apple-system, sans-serif" font-size="76" font-weight="700" fill="#ffffff">${esc(name)}</text>
  <text x="96" y="300" font-family="Manrope, system-ui, -apple-system, sans-serif" font-size="34" font-weight="400" fill="rgba(255,255,255,0.85)">${esc(tagline)}</text>
  <text x="96" y="540" font-family="Manrope, system-ui, -apple-system, sans-serif" font-size="22" font-weight="500" fill="rgba(255,255,255,0.75)">Powered by QUE</text>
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
