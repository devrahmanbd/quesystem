// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/metrics")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: settings } = await supabaseAdmin
          .from("platform_observability")
          .select("prometheus_scrape_token, tracking_enabled")
          .eq("id", true)
          .maybeSingle();

        // Fail closed: never expose metrics when no scrape token is configured.
        if (!settings?.prometheus_scrape_token) {
          return new Response("Unauthorized", { status: 401 });
        }
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.replace(/^Bearer\s+/i, "");
        if (token !== settings.prometheus_scrape_token) {
          return new Response("Unauthorized", { status: 401 });
        }

        // The exposition itself lives in src/lib/metrics.server.ts so the
        // emitted series are unit-testable (tests/unit/metrics-exposition).
        const { renderMetricsExposition } = await import("@/lib/metrics.server");
        const body = await renderMetricsExposition(supabaseAdmin, {
          trackingEnabled: settings?.tracking_enabled,
        });

        return new Response(body, {
          headers: { "Content-Type": "text/plain; version=0.0.4" },
        });
      },
    },
  },
});
