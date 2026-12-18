import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
// Prometheus exposition for GET /api/public/metrics, extracted from the
// route so the emitted series are unit-testable against a fake data client.
// The route keeps authentication (scrape-token check) and delegates here.
//
// Honesty rules applied (Protect round, 2026-11-26 — the Observe stage found
// permanent zero stubs and one mislabeled counter):
// - A series is emitted only when it is computed from a real source.
//   Removed as source-less stubs: que_cache_operations_total (no cache
//   counters are persisted anywhere), que_supabase_rpc_duration_seconds
//   (no latency instrumentation exists in the request path),
//   que_alertmanager_webhooks_total and
//   que_alertmanager_webhook_rejections_total (the webhook receiver keeps
//   only per-request counts in its own logs; nothing durable is readable
//   from this endpoint).
// - que_rate_limit_hits_total is now the real count of
//   abuse.rate_limit_triggered security events in the last hour (the rate
//   limiter records them in security_events). The source carries no route
//   dimension, so the old route="api" stub label is gone.
// - que_rate_limit_fail_closed_total previously ran the UNFILTERED
//   platform_errors count — it counted all errors, not fail-closed rate
//   limiting. It now counts abuse.rate_limit_fail_closed security events,
//   which is what its name and its alert have always claimed.
// - que_backup_age_seconds is the real age from backup_runs via
//   disaster-recovery.server; que_last_drill_age_seconds is the age of the
//   most recent successful drill in drill_results. Both are OMITTED when
//   no backup/drill exists — emitting 0 would falsely claim one just ran.
// - que_chain_hash_broken_total counts recorded audit.chain_hash_broken
//   security events (all-time, like que_prechain_events_total beside it)
//   instead of printing a literal 0 regardless of the data.

export async function renderMetricsExposition(
  supabaseAdmin: SupabaseClient<Database>,
  opts: { trackingEnabled?: boolean | null },
): Promise<string> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const [errorsRes, bookingsRes, companiesRes, analyticsRes, pruneRes] = await Promise.all([
    supabaseAdmin
      .from("platform_errors")
      .select("level, source, context, message", { count: "exact" })
      .gte("occurred_at", since),
    supabaseAdmin.from("bookings").select("status", { count: "exact" }).gte("created_at", since),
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

  const pruneRanAt: string | null = (pruneRes.data as { ran_at?: string } | null)?.ran_at ?? null;
  const pruneTs = pruneRanAt ? Math.floor(new Date(pruneRanAt).getTime() / 1000) : 0;
  const project = process.env.PROJECT_NAME || process.env.VITE_PROJECT_NAME || "que";
  const env = process.env.NODE_ENV || "production";
  const baseLabels = `project="${project}",environment="${env}"`;

  const lines: string[] = [];

  // ---------------------------------------------------------------------
  // Canonical que_* family (sanctioned names — see
  // OBSERVABILITY_METRIC_NAMES in src/lib/observability-stack.ts).
  // DB-derived series are always emitted (a real 0 on a fresh database) so
  // PromQL never sees a missing metric — counters that disappear on scrape
  // make `rate()` expressions flaky. Age gauges are the exception: they are
  // omitted when the underlying event has never happened (see header).
  // ---------------------------------------------------------------------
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
  // Walkthrough visibility (2026-12-18): platform_errors split by source
  // and client-error kind, so a single customer's browser failure is a
  // series an alert can fire on — the by-level total alone could not
  // distinguish hydration noise from a real client break, and handled
  // workspace-verification failures were not counted at all.
  const safeLabel = (v: unknown): string =>
    typeof v === "string" && /^[a-z0-9_-]{1,32}$/i.test(v) ? v : "other";
  const platformBySourceKind = new Map<string, number>();
  let workspaceVerificationFailures = 0;
  for (const row of (errorsRes.data ?? []) as Array<{
    level: string;
    source?: string | null;
    context?: { kind?: unknown } | null;
    message?: string | null;
  }>) {
    const key = `${safeLabel(row.source ?? "unknown")}\0${safeLabel(row.level)}\0${safeLabel(row.context?.kind ?? "none")}`;
    platformBySourceKind.set(key, (platformBySourceKind.get(key) ?? 0) + 1);
    if (
      typeof row.message === "string" &&
      /workspace (permissions|access)|could ?n.t verify|staff workspace could not be verified/i.test(
        row.message,
      )
    ) {
      workspaceVerificationFailures += 1;
    }
  }
  lines.push(
    "# HELP que_platform_errors_total Platform errors in the last hour by source, level and kind",
  );
  lines.push("# TYPE que_platform_errors_total counter");
  if (platformBySourceKind.size === 0) {
    lines.push(
      `que_platform_errors_total{${baseLabels},source="client",level="error",kind="other"} 0`,
    );
  }
  for (const [key, n] of [...platformBySourceKind.entries()].sort()) {
    const [source, level, kind] = key.split("\0");
    lines.push(
      `que_platform_errors_total{${baseLabels},source="${source}",level="${level}",kind="${kind}"} ${n}`,
    );
  }
  lines.push(
    "# HELP que_workspace_verification_failures_total Workspace verification/permission failures in the last hour",
  );
  lines.push("# TYPE que_workspace_verification_failures_total counter");
  lines.push(
    `que_workspace_verification_failures_total{${baseLabels}} ${workspaceVerificationFailures}`,
  );

  // Notification outcomes in the last hour by channel/status — email send
  // failures were previously only visible by reading notification_log.
  const notificationsRes = await supabaseAdmin
    .from("notification_log" as never)
    .select("channel, status")
    .gte("created_at", since);
  const notificationsByChannelStatus = new Map<string, number>();
  for (const row of (notificationsRes.data ?? []) as Array<{
    channel?: string | null;
    status?: string | null;
  }>) {
    const key = `${safeLabel(row.channel ?? "unknown")}\0${safeLabel(row.status ?? "unknown")}`;
    notificationsByChannelStatus.set(key, (notificationsByChannelStatus.get(key) ?? 0) + 1);
  }
  lines.push("# HELP que_notifications_total Notifications in the last hour by channel and status");
  lines.push("# TYPE que_notifications_total counter");
  if (notificationsByChannelStatus.size === 0) {
    lines.push(`que_notifications_total{${baseLabels},channel="email",status="failed"} 0`);
    lines.push(`que_notifications_total{${baseLabels},channel="email",status="sent"} 0`);
  }
  for (const [key, n] of [...notificationsByChannelStatus.entries()].sort()) {
    const [channel, status] = key.split("\0");
    lines.push(
      `que_notifications_total{${baseLabels},channel="${channel}",status="${status}"} ${n}`,
    );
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

  // Rate-limit hits: real count of abuse.rate_limit_triggered events the
  // rate limiter recorded in security_events over the last hour.
  lines.push("# HELP que_rate_limit_hits_total Rate-limit rejections (HTTP 429) in the last hour");
  lines.push("# TYPE que_rate_limit_hits_total counter");
  const rateLimitHitsRes = await supabaseAdmin
    .from("security_events" as never)
    .select("id", { count: "exact" })
    .eq("event", "abuse.rate_limit_triggered")
    .gte("created_at", since);
  lines.push(`que_rate_limit_hits_total{${baseLabels}} ${rateLimitHitsRes.count ?? 0}`);

  // Phase 28 secops family — these metrics back the que-secops alert
  // group in ops/prometheus/alerts.yml. They are DB-driven, so each is
  // queried below and always emitted (zero on a fresh database).
  lines.push(
    "# HELP que_rate_limit_fail_closed_total Requests rejected by fail-closed rate limiting",
  );
  lines.push("# TYPE que_rate_limit_fail_closed_total counter");
  const failClosedRes = await supabaseAdmin
    .from("security_events" as never)
    .select("id", { count: "exact" })
    .eq("event", "abuse.rate_limit_fail_closed")
    .gte("created_at", since);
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
    .in("event", [
      "cross_tenant.read_attempt",
      "cross_tenant.write_attempt",
      "booking.foreign_uuid_access",
    ])
    .gte("created_at", since);
  lines.push(`que_cross_tenant_attempts_total{${baseLabels}} ${crossTenantRes.count ?? 0}`);

  lines.push(
    "# HELP que_invite_ato_attempts_total Account-takeover pattern events in the last hour",
  );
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

  // Backup age: real value from backup_runs. Omitted when no successful
  // backup exists — 0 would falsely claim a backup just completed.
  try {
    const { getLastBackupAgeSeconds } = await import("@/lib/disaster-recovery.server");
    const backupAge = await getLastBackupAgeSeconds(supabaseAdmin);
    if (backupAge != null) {
      lines.push("# HELP que_backup_age_seconds Age of the most recent backup in seconds");
      lines.push("# TYPE que_backup_age_seconds gauge");
      lines.push(`que_backup_age_seconds{${baseLabels}} ${backupAge}`);
    }
  } catch (e) {
    console.warn("[metrics] backup age failed", (e as Error).message);
  }

  // Last-drill age: most recent successful drill in drill_results.
  // Omitted when no drill has ever completed, for the same reason.
  try {
    const { data: lastDrillData } = await supabaseAdmin
      .from("drill_results" as never)
      .select("completed_at")
      .eq("status", "success")
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastDrill = lastDrillData as unknown as { completed_at: string | null } | null;
    const drillAge =
      lastDrill?.completed_at != null
        ? Math.floor((Date.now() - new Date(lastDrill.completed_at).getTime()) / 1000)
        : null;
    if (drillAge != null) {
      lines.push(
        "# HELP que_last_drill_age_seconds Age of the most recent restore drill in seconds",
      );
      lines.push("# TYPE que_last_drill_age_seconds gauge");
      lines.push(`que_last_drill_age_seconds{${baseLabels}} ${drillAge}`);
    }
  } catch (e) {
    console.warn("[metrics] drill age failed", (e as Error).message);
  }

  lines.push(
    "# HELP que_webhook_delivery_failures_total Customer webhook delivery failures in the last hour",
  );
  lines.push("# TYPE que_webhook_delivery_failures_total counter");
  const webhookFailRes = await supabaseAdmin
    .from("webhook_delivery_attempts" as never)
    .select("id", { count: "exact" })
    .eq("success", false)
    .gte("created_at", since);
  lines.push(`que_webhook_delivery_failures_total{${baseLabels}} ${webhookFailRes.count ?? 0}`);

  lines.push("# HELP que_chain_hash_broken_total Security events with broken chain hash");
  lines.push("# TYPE que_chain_hash_broken_total gauge");
  const chainBrokenRes = await supabaseAdmin
    .from("security_events" as never)
    .select("id", { count: "exact" })
    .eq("event", "audit.chain_hash_broken");
  lines.push(`que_chain_hash_broken_total{${baseLabels}} ${chainBrokenRes.count ?? 0}`);

  lines.push("# HELP que_prechain_events_total Security events still without chain hash");
  lines.push("# TYPE que_prechain_events_total gauge");
  const prechainRes = await supabaseAdmin
    .from("security_events" as never)
    .select("id", { count: "exact" })
    .is("chain_hash", null);
  lines.push(`que_prechain_events_total{${baseLabels}} ${prechainRes.count ?? 0}`);

  // In-process HTTP registry + cgroup throttling (http-metrics.server.ts):
  // 5xx rate, per-route latency histogram and CPU throttling for the app
  // and the quebase containers. Best-effort — a registry read failure must
  // never take the whole exposition down.
  try {
    const { renderHttpMetrics, renderCpuThrottlingMetrics } =
      await import("@/lib/http-metrics.server");
    lines.push(...renderHttpMetrics(baseLabels));
    lines.push(...renderCpuThrottlingMetrics(baseLabels));
  } catch (e) {
    console.warn("[metrics] http metrics failed", (e as Error).message);
  }

  // ---------------------------------------------------------------------
  // Legacy app_* family (§9.1 pinned exposition). Mirrors the canonical
  // que_* series so older dashboards/recording rules survive; like the
  // canonical family, every series is always emitted (zero on a fresh
  // database) so PromQL never sees a missing metric.
  // ---------------------------------------------------------------------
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
  lines.push(`# tracking_enabled ${opts.trackingEnabled ? 1 : 0}`);

  // TLS edge / tenant domain gauges (§8)
  try {
    const { domainMetricsPrometheus } = await import("@/lib/tenant-domain-metrics.server");
    lines.push(await domainMetricsPrometheus());
  } catch (e) {
    console.warn("[metrics] domain metrics failed", (e as Error).message);
  }

  return lines.join("\n") + "\n";
}
