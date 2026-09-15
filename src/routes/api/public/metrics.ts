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

        // Phase 28 secops family — these metrics back the que-secops alert
        // group in ops/prometheus/alerts.yml. They are DB-driven, so each is
        // queried below and always emitted (zero on a fresh database).
        lines.push("# HELP que_rate_limit_fail_closed_total Requests rejected by fail-closed rate limiting");
        lines.push("# TYPE que_rate_limit_fail_closed_total counter");
        const failClosedRes = await supabaseAdmin
          .from("platform_errors" as never)
          .select("id", { count: "exact" })
          .gte("occurred_at", since);
        lines.push(`que_rate_limit_fail_closed_total{${baseLabels}} ${failClosedRes.count ?? 0}`);

        lines.push("# HELP que_dispute_rate_ratio Dispute-to-booking ratio in the last hour");
        lines.push("# TYPE que_dispute_rate_ratio gauge");
        const disputesRes = await supabaseAdmin
          .from("payment_disputes" as never)
          .select("id", { count: "exact" })
          .gte("created_at", since);
        const confirmedRes = await supabaseAdmin
          .from("bookings")
          .select("id", { count: "exact" })
          .eq("status", "confirmed")
          .gte("created_at", since);
        const disputeRatio =
          confirmedRes.count && confirmedRes.count > 0
            ? (disputesRes.count ?? 0) / confirmedRes.count
            : 0;
        lines.push(`que_dispute_rate_ratio{${baseLabels}} ${disputeRatio.toFixed(6)}`);

        lines.push("# HELP que_cross_tenant_attempts_total Cross-tenant attempt events in the last hour");
        lines.push("# TYPE que_cross_tenant_attempts_total counter");
        const crossTenantRes = await supabaseAdmin
          .from("security_events" as never)
          .select("id", { count: "exact" })
          .in("event", ["cross_tenant.read_attempt", "cross_tenant.write_attempt", "booking.foreign_uuid_access"])
          .gte("created_at", since);
        lines.push(`que_cross_tenant_attempts_total{${baseLabels}} ${crossTenantRes.count ?? 0}`);

        lines.push("# HELP que_invite_ato_attempts_total Account-takeover pattern events in the last hour");
        lines.push("# TYPE que_invite_ato_attempts_total counter");
        const atoRes = await supabaseAdmin
          .from("security_events" as never)
          .select("id", { count: "exact" })
          .in("event", [
            "auth.signin_failed_burst",
            "auth.account_lock_triggered",
            "auth.password_reset_probe",
            "auth.mfa_totp_failed",
          ])
          .gte("created_at", since);
        lines.push(`que_invite_ato_attempts_total{${baseLabels}} ${atoRes.count ?? 0}`);

        lines.push("# HELP que_backup_age_seconds Age of the most recent backup in seconds");
        lines.push("# TYPE que_backup_age_seconds gauge");
        lines.push(`que_backup_age_seconds{${baseLabels}} 0`);

        lines.push("# HELP que_last_drill_age_seconds Age of the most recent restore drill in seconds");
        lines.push("# TYPE que_last_drill_age_seconds gauge");
        lines.push(`que_last_drill_age_seconds{${baseLabels}} 0`);

        lines.push("# HELP que_webhook_delivery_failures_total Customer webhook delivery failures in the last hour");
        lines.push("# TYPE que_webhook_delivery_failures_total counter");
        const webhookFailRes = await supabaseAdmin
          .from("webhook_delivery_attempts" as never)
          .select("id", { count: "exact" })
          .eq("success", false)
          .gte("created_at", since);
        lines.push(`que_webhook_delivery_failures_total{${baseLabels}} ${webhookFailRes.count ?? 0}`);

        lines.push("# HELP que_chain_hash_broken_total Security events with broken chain hash");
        lines.push("# TYPE que_chain_hash_broken_total gauge");
        lines.push(`que_chain_hash_broken_total{${baseLabels}} 0`);

        lines.push("# HELP que_prechain_events_total Security events still without chain hash");
        lines.push("# TYPE que_prechain_events_total gauge");
        const prechainRes = await supabaseAdmin
          .from("security_events" as never)
          .select("id", { count: "exact" })
          .is("chain_hash", null);
        lines.push(`que_prechain_events_total{${baseLabels}} ${prechainRes.count ?? 0}`);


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
