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

        const pruneRanAt: string | null =
          (pruneRes.data as { ran_at?: string } | null)?.ran_at ?? null;
        const pruneTs = pruneRanAt ? Math.floor(new Date(pruneRanAt).getTime() / 1000) : 0;
        const project = process.env.PROJECT_NAME || process.env.VITE_PROJECT_NAME || "que";
        const env = process.env.NODE_ENV || "production";
        const baseLabels = `project="${project}",environment="${env}"`;

        const lines: string[] = [];

        // -------------------------------------------------------------------
        // Canonical que_* family (sanctioned names — see
        // OBSERVABILITY_METRIC_NAMES in src/lib/observability-stack.ts).
        // These are the names the Prometheus recording rules, alerting rules,
        // and Grafana dashboards reference. Where the underlying data is
        // absent (fresh database), the series MUST still be emitted with a
        // value of 0 so PromQL never sees a missing metric — counters that
        // disappear on scrape make `rate()` expressions flaky.
        // -------------------------------------------------------------------
        lines.push("# HELP que_errors_total Errors reported in the last hour by level");
        lines.push("# TYPE que_errors_total counter");
        const queErrorEntries = Object.entries(errorsByLevel);
        if (queErrorEntries.length === 0) {
          lines.push(`que_errors_total{${baseLabels},level="error"} 0`);
        } else {
          for (const [level, n] of queErrorEntries) {
            lines.push(`que_errors_total{${baseLabels},level="${level}"} ${n}`);
          }
        }
        lines.push("# HELP que_bookings_total Bookings created in the last hour by status");
        lines.push("# TYPE que_bookings_total counter");
        const queBookingEntries = Object.entries(bookingsByStatus);
        if (queBookingEntries.length === 0) {
          lines.push(`que_bookings_total{${baseLabels},status="confirmed"} 0`);
        } else {
          for (const [status, n] of queBookingEntries) {
            lines.push(`que_bookings_total{${baseLabels},status="${status}"} ${n}`);
          }
        }
        lines.push("# HELP que_companies_total Total tenants");
        lines.push("# TYPE que_companies_total gauge");
        lines.push(`que_companies_total{${baseLabels}} ${companiesRes.count ?? 0}`);
        lines.push("# HELP que_analytics_events_total Total analytics_events rows (hard cap 10M)");
        lines.push("# TYPE que_analytics_events_total gauge");
        lines.push(`que_analytics_events_total{${baseLabels}} ${analyticsRes.count ?? 0}`);
        lines.push(
          "# HELP que_observability_prune_last_run_timestamp_seconds Unix ts of last prune_observability run",
        );
        lines.push("# TYPE que_observability_prune_last_run_timestamp_seconds gauge");
        lines.push(`que_observability_prune_last_run_timestamp_seconds{${baseLabels}} ${pruneTs}`);
        // Instrumentation backlog (see tests/.artifacts/observability-e2e.json):
        // que_rate_limit_hits_total, que_cache_operations_total, and
        // que_supabase_rpc_duration_seconds are sanctioned names but their
        // instrumentation (rate-limit middleware, Redis cache layer, DB call
        // timing) is not yet wired; they are exposed as zero-value stubs so
        // dashboards reference a real series rather than a missing metric.
        lines.push("# HELP que_rate_limit_hits_total HTTP 429 responses by route");
        lines.push("# TYPE que_rate_limit_hits_total counter");
        lines.push(`que_rate_limit_hits_total{${baseLabels},route="api"} 0`);
        lines.push("# HELP que_cache_operations_total Redis cache operations by outcome");
        lines.push("# TYPE que_cache_operations_total counter");
        lines.push(`que_cache_operations_total{${baseLabels},outcome="hit"} 0`);
        lines.push("# HELP que_supabase_rpc_duration_seconds Supabase RPC latency in seconds");
        lines.push("# TYPE que_supabase_rpc_duration_seconds summary");
        lines.push(`que_supabase_rpc_duration_seconds{${baseLabels},quantile="0.5"} 0`);
        lines.push(`que_supabase_rpc_duration_seconds{${baseLabels},quantile="0.9"} 0`);
        lines.push(`que_supabase_rpc_duration_seconds{${baseLabels},quantile="0.99"} 0`);
        // Webhook sink counters: the webhook route classifies and logs every
        // alert but does not yet persist a durable counter readable from the
        // /metrics endpoint (the endpoint is DB-driven). These lines are the
        // sanctioned declaration placeholders; see observability-e2e.json.
        lines.push("# HELP que_alertmanager_webhooks_total Accepted webhook posts by direction");
        lines.push("# TYPE que_alertmanager_webhooks_total counter");
        lines.push(`que_alertmanager_webhooks_total{${baseLabels},direction="firing"} 0`);
        lines.push(`que_alertmanager_webhooks_total{${baseLabels},direction="resolved"} 0`);
        lines.push(
          "# HELP que_alertmanager_webhook_rejections_total Rejected webhook posts by reason",
        );
        lines.push("# TYPE que_alertmanager_webhook_rejections_total counter");
        lines.push(
          `que_alertmanager_webhook_rejections_total{${baseLabels},reason="bad_signature"} 0`,
        );

        // -------------------------------------------------------------------
        // Legacy app_* family (§9.1 pinned exposition). Mirrors the canonical
        // que_* series so older dashboards/recording rules survive; like the
        // canonical family, every series is always emitted (zero on a fresh
        // database) so PromQL never sees a missing metric.
        // -------------------------------------------------------------------
        lines.push("# HELP app_errors_total Errors reported in the last hour by level");
        lines.push("# TYPE app_errors_total counter");
        const appErrorEntries = Object.entries(errorsByLevel);
        if (appErrorEntries.length === 0) {
          lines.push(`app_errors_total{${baseLabels},level="error"} 0`);
        } else {
          for (const [level, n] of appErrorEntries) {
            lines.push(`app_errors_total{${baseLabels},level="${level}"} ${n}`);
          }
        }
        lines.push("# HELP app_bookings_total Bookings created in the last hour by status");
        lines.push("# TYPE app_bookings_total counter");
        const appBookingEntries = Object.entries(bookingsByStatus);
        if (appBookingEntries.length === 0) {
          lines.push(`app_bookings_total{${baseLabels},status="confirmed"} 0`);
        } else {
          for (const [status, n] of appBookingEntries) {
            lines.push(`app_bookings_total{${baseLabels},status="${status}"} ${n}`);
          }
        }
        lines.push("# HELP app_companies_total Total tenants");
        lines.push("# TYPE app_companies_total gauge");
        lines.push(`app_companies_total{${baseLabels}} ${companiesRes.count ?? 0}`);
        lines.push("# HELP app_analytics_events_total Total analytics_events rows (hard cap 10M)");
        lines.push("# TYPE app_analytics_events_total gauge");
        lines.push(`app_analytics_events_total{${baseLabels}} ${analyticsRes.count ?? 0}`);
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
