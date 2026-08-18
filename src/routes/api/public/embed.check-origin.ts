import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

/**
 * GET /api/public/embed/check-origin?origin={origin}&tenant={slug}
 *
 * Checks if the given embedder origin is allowed to embed the booking
 * widget for the given tenant. Uses the embed_allowlist table.
 *
 * If no allowlist entries exist for the tenant, defaults to allowing all
 * origins (legacy behavior / no restriction configured).
 */

export const Route = createFileRoute("/api/public/embed/check-origin")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const origin = url.searchParams.get("origin") || "";
        const tenant = url.searchParams.get("tenant") || "";

        // Basic validation
        if (!tenant || !/^[a-z0-9-]+$/.test(tenant) || tenant.length > 64) {
          return Response.json({ allowed: false, reason: "invalid_tenant" }, { status: 400 });
        }

        // Origin must be a valid URL origin
        if (!origin || origin === "null") {
          // No origin (file:// or same-origin script) — allow for dev
          return Response.json({ allowed: true, reason: "no_origin" }, { status: 200 });
        }

        try {
          const sb = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );

          // Use the check_embed_allowed RPC
          const { data, error } = await sb.rpc("check_embed_allowed", {
            _company_slug: tenant,
            _embedder_origin: origin,
            _booking_slug: null,
          });

          if (error) {
            // On DB error, fail open (graceful degradation) but log
            console.error("[embed-origin] RPC error:", error.message);
            return Response.json({ allowed: true, reason: "infra_error_fail_open" }, { status: 200 });
          }

          return Response.json({ allowed: data === true, reason: data ? "allowlist_match" : "origin_not_allowed" }, { status: 200 });
        } catch (err) {
          // Network error — fail open
          console.error("[embed-origin] network error:", err);
          return Response.json({ allowed: true, reason: "infra_error_fail_open" }, { status: 200 });
        }
      },
    },
  },
});
