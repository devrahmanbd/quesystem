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

        const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const [errorsRes, bookingsRes, companiesRes, analyticsRes, pruneRes] = await Promise.all([
          supabaseAdmin
            .from("platform_errors")
            .select("level", { count: "exact" })
            .gte("occurred_at", since),
          supabaseAdmin
            .from("bookings")
            .select("status", { count: "exact" })
            .gte("created_at", since),
          supabaseAdmin.from("companies").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("analytics_events").select("id", { count: "exact", head: true }),
          supabaseAdmin
            .from("observability_prune_log")
            .select("ran_at")
            .order("ran_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        const errorsByLevel: Record<string, number> = {};
        for (const row of errorsRes.data ?? []) {
          errorsByLevel[row.level] = (errorsByLevel[row.level] ?? 0) + 1;
        }
        const bookingsByStatus: Record<string, number> = {};
        for (const row of bookingsRes.data ?? []) {
          bookingsByStatus[row.status] = (bookingsByStatus[row.status] ?? 0) + 1;
        }

        const project = process.env.PROJECT_NAME || process.env.VITE_PROJECT_NAME || "que";
        const env = process.env.NODE_ENV || "production";
        const baseLabels = `project="${project}",environment="${env}"`;

        const lines: string[] = [];
        lines.push("# HELP app_errors_total Errors reported in the last hour by level");
        lines.push("# TYPE app_errors_total counter");
        for (const [level, n] of Object.entries(errorsByLevel)) {
          lines.push(`app_errors_total{${baseLabels},level="${level}"} ${n}`);
        }
        lines.push("# HELP app_bookings_total Bookings created in the last hour by status");
        lines.push("# TYPE app_bookings_total counter");
        for (const [status, n] of Object.entries(bookingsByStatus)) {
          lines.push(`app_bookings_total{${baseLabels},status="${status}"} ${n}`);
        }
        lines.push("# HELP app_companies_total Total tenants");
        lines.push("# TYPE app_companies_total gauge");
        lines.push(`app_companies_total{${baseLabels}} ${companiesRes.count ?? 0}`);
        lines.push("# HELP app_analytics_events_total Total analytics_events rows (hard cap 10M)");
        lines.push("# TYPE app_analytics_events_total gauge");
        lines.push(`app_analytics_events_total{${baseLabels}} ${analyticsRes.count ?? 0}`);
        const pruneTs = (pruneRes.data as any)?.ran_at
          ? Math.floor(new Date((pruneRes.data as any).ran_at).getTime() / 1000)
          : 0;
        lines.push(
          "# HELP app_observability_prune_last_run_timestamp_seconds Unix ts of last prune_observability run",
        );
        lines.push("# TYPE app_observability_prune_last_run_timestamp_seconds gauge");
        lines.push(`app_observability_prune_last_run_timestamp_seconds{${baseLabels}} ${pruneTs}`);
        lines.push(`# tracking_enabled ${settings?.tracking_enabled ? 1 : 0}`);

        // TLS edge / tenant domain gauges (§8)
        try {
          const { domainMetricsPrometheus } = await import("@/lib/tenant-domain-metrics.server");
          lines.push(await domainMetricsPrometheus());
        } catch (e) {
          console.warn("[metrics] domain metrics failed", (e as Error).message);
        }

        return new Response(lines.join("\n") + "\n", {
          headers: { "Content-Type": "text/plain; version=0.0.4" },
        });
      },
    },
  },
});
