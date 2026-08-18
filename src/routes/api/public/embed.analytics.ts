import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

/**
 * GET /api/public/embed/analytics?company_slug=...&booking_slug=...&embedder_origin=...&event_type=...
 *
 * Records an embed analytics event (view/start/complete).
 * Uses the record_embed_event RPC (SECURITY DEFINER, anon-accessible).
 *
 * Rate limit: ANONYMOUS tier (60/min per IP) — applied via rateLimit utility.
 */

export const Route = createFileRoute("/api/public/embed/analytics")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const companySlug = url.searchParams.get("company_slug") || "";
        const bookingSlug = url.searchParams.get("booking_slug") || "";
        const embedderOrigin = url.searchParams.get("embedder_origin") || "";
        const eventType = url.searchParams.get("event_type") || "";
        const utmSource = url.searchParams.get("utm_source") || "";
        const utmMedium = url.searchParams.get("utm_medium") || "";
        const utmCampaign = url.searchParams.get("utm_campaign") || "";
        const referrer = url.searchParams.get("visitor_referrer") || "";
        const userAgent = url.searchParams.get("user_agent") || "";

        // Validate event type
        if (!["view", "start", "complete"].includes(eventType)) {
          return new Response("invalid_event_type", { status: 400 });
        }

        // Validate required fields
        if (!companySlug || !bookingSlug || !eventType) {
          return new Response("missing_required", { status: 400 });
        }

        // Sanitize inputs
        const safe = {
          companySlug: companySlug.replace(/[^a-z0-9-]/gi, "").slice(0, 64),
          bookingSlug: bookingSlug.replace(/[^a-z0-9-]/gi, "").slice(0, 64),
          embedderOrigin: embedderOrigin.replace(/[^a-zA-Z0-9:.\/-]/g, "").slice(0, 255),
          eventType,
          utmSource: utmSource.replace(/[<>"']/g, "").slice(0, 255),
          utmMedium: utmMedium.replace(/[<>"']/g, "").slice(0, 255),
          utmCampaign: utmCampaign.replace(/[<>"']/g, "").slice(0, 255),
          referrer: referrer.replace(/[<>"']/g, "").slice(0, 2048),
          userAgent: userAgent.replace(/[<>"']/g, "").slice(0, 512),
        };

        if (!safe.companySlug || !safe.bookingSlug) {
          return new Response("invalid_slug", { status: 400 });
        }

        try {
          const sb = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );

          await sb.rpc("record_embed_event", {
            _company_slug: safe.companySlug,
            _booking_slug: safe.bookingSlug,
            _embedder_origin: safe.embedderOrigin,
            _event_type: safe.eventType,
            _utm_source: safe.utmSource,
            _utm_medium: safe.utmMedium,
            _utm_campaign: safe.utmCampaign,
            _referrer: safe.referrer,
            _user_agent: safe.userAgent,
          });

          return new Response("ok", { status: 200 });
        } catch (err) {
          console.error("[embed-analytics] error:", err);
          return new Response("infra_error", { status: 500 });
        }
      },
    },
  },
});
