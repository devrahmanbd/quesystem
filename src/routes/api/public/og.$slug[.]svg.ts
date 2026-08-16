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
       (Phase 2.3 asset policy; coral dots fixed, never tenant-tinted). -->
  <g transform="translate(96, 408) scale(1.15)">
    <g transform="rotate(45 100 100)">
      <rect fill="${mark.stripes}" x="58" y="59" width="84" height="14" rx="7"/>
      <rect fill="${mark.stripes}" x="58" y="127" width="84" height="14" rx="7"/>
      <rect fill="${mark.stripes}" x="36" y="93" width="128" height="14" rx="7"/>
      <circle cx="157" cy="66" r="14" fill="${mark.coral}" opacity="0.16"/>
      <circle cx="157" cy="66" r="7.5" fill="${mark.coral}"/>
      <circle cx="43" cy="134" r="14" fill="${mark.coral}" opacity="0.16"/>
      <circle cx="43" cy="134" r="7.5" fill="${mark.coral}"/>
    </g>
    <text x="215" y="115" font-family="Sora, system-ui, -apple-system, sans-serif" font-size="40" font-weight="700" fill="#ffffff">QUE</text>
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
