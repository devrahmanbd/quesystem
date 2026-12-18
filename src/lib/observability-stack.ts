// QUE self-hosted observability and infrastructure constitution (R11).
// This module is the single source of truth for the closed registries that
// govern what may run, what may be exposed, what may be scraped, and what may
// be alerted on in a QUE deployment. It deliberately carries NO runtime
// dependencies so it can be audited statically by tests and by operators.
//
// Contract surface (all values are frozen at module load):
//   OBSERVABILITY_STACK_CONTRACT_VERSION — this document's version
//   OBSERVABILITY_SERVICES               — closed registry of every service
//                                          a QUE deployment may run
//   EXPOSURE_CLASSES                     — the four lawful exposure classes
//   OBSERVABILITY_METRIC_NAMESPACE       — namespace prefix rule
//   OBSERVABILITY_METRIC_NAMES           — closed set of sanctioned names
//   ALERTMANAGER_RULES                   — closed alert set with severities
//   ALERTMANAGER_INHIBITION_SOURCE       — the inhibition anchor alert
//   SENTRY_SDK_NAME / SENTRY_RELEASE_RE  — server-side Sentry contract
//   SENTRY_FORBIDDEN_CONTEXT_KEYS        — context keys that must be redacted
//   findMissingServices / findOrphanAlerts / sanitizeMetricLine /
//   validateSentryDsn / sanitizeSentryContext — audit helpers
//
// Design: QUE is self-hosted-only. No managed SaaS is required at runtime;
// every dependency runs on the operator's machine. The ingress boundary is
// singular — exactly one public-exposure service (the OpenResty edge) may
// publish host ports; everything else is loopback-bound or network-internal.

export const OBSERVABILITY_STACK_CONTRACT_VERSION = "11.0.0" as const;

// ── 1. Closed service registry ──────────────────────────────────────────────

export type ExposureClass =
  | "public" // the single sanctioned public ingress — the edge tier
  | "loopback" // host-only 127.0.0.1 bindings
  | "private_services" // Docker-internal network only
  | "edge_route" // behind an authenticated OpenResty route
  | "daemon"; // shipper with no listening port (promtail)

export interface ServiceSpec {
  readonly role: string;
  readonly exposure: ExposureClass;
  readonly imageFamily: string; // sanctioned registry prefix (may be "")
  readonly defaultPort: number | null;
  readonly dataVolume: string | null;
}

export const OBSERVABILITY_SERVICES: Readonly<Record<string, ServiceSpec>> = Object.freeze({
  edge: Object.freeze({
    role: "Public TLS ingress — OpenResty + lua-resty-acme, rate limiting, micro-cache",
    exposure: "public" as const,
    imageFamily: "", // locally built from ops/edge
    defaultPort: 443,
    dataVolume: null,
  }),
  app: Object.freeze({
    role: "QUE application (TanStack Start, server + client shells)",
    exposure: "private_services" as const,
    imageFamily: "que-", // locally built
    defaultPort: 3000,
    dataVolume: null,
  }),
  supabase: Object.freeze({
    role: "Self-hosted Postgres, auth, storage, realtime, kong API gateway",
    exposure: "loopback" as const,
    imageFamily: "supabase/",
    defaultPort: 5432,
    dataVolume: "/opt/que-ops/supabase",
  }),
  redis: Object.freeze({
    role: "Rate-limit buckets, edge TLS cert state, app cache",
    exposure: "loopback" as const,
    imageFamily: "redis:",
    defaultPort: 6379,
    dataVolume: "redis-data",
  }),
  prometheus: Object.freeze({
    role: "Metric collection — scrapes /api/public/metrics and exporters",
    exposure: "loopback" as const,
    imageFamily: "prom/",
    defaultPort: 9090,
    dataVolume: "prom-data",
  }),
  alertmanager: Object.freeze({
    role: "Alert routing, grouping, inhibition, notification",
    exposure: "loopback" as const,
    imageFamily: "prom/",
    defaultPort: 9093,
    dataVolume: "alertmanager-data",
  }),
  loki: Object.freeze({
    role: "Log aggregation — receives Promtail pushes",
    exposure: "loopback" as const,
    imageFamily: "grafana/loki:",
    defaultPort: 3100,
    dataVolume: "loki-data",
  }),
  promtail: Object.freeze({
    role: "Log shipper — docker socket + nginx logs → Loki",
    exposure: "daemon" as const,
    imageFamily: "grafana/promtail:",
    defaultPort: null,
    dataVolume: null,
  }),
  grafana: Object.freeze({
    role: "Dashboards — provisioned datasources (prometheus/loki/sentry) + JSON dashboards",
    exposure: "loopback" as const,
    imageFamily: "grafana/grafana-oss:",
    defaultPort: 3001,
    dataVolume: "grafana-data",
  }),
  sentry: Object.freeze({
    role: "Self-hosted error ingestion + UI (getsentry/self-hosted)",
    exposure: "loopback" as const,
    imageFamily: "getsentry/",
    defaultPort: 9000,
    dataVolume: "/opt/que-ops/sentry",
  }),
} as const);

export const EXPOSURE_CLASSES = Object.freeze([
  "public",
  "loopback",
  "private_services",
  "edge_route",
  "daemon",
] as const);

// The singular-ingress rule: across a whole fleet there must be exactly one
// service whose exposure class is "public". Dev/staging profiles may declare
// the edge too, but only with loopback-bound ports.
export const PUBLIC_SERVICE_COUNT_PERMITTED = 1;

export function findMissingServices(declared: ReadonlyArray<string>): ReadonlyArray<string> {
  return Object.keys(OBSERVABILITY_SERVICES).filter((name) => !declared.includes(name));
}

export function findOrphanServices(declared: ReadonlyArray<string>): ReadonlyArray<string> {
  return declared.filter((name) => !(name in OBSERVABILITY_SERVICES));
}

// ── 2. Metric contract ──────────────────────────────────────────────────────

export const OBSERVABILITY_METRIC_NAMESPACE = "que_" as const;

// Legacy app_* names were shipped in §9.1 and are pinned for continuity;
// QUE_* names are the canonical form. Both sets together are the closed
// sanctioned metric names emitted by /api/public/metrics.
// Protect round (2026-11-26): que_cache_operations_total,
// que_supabase_rpc_duration_seconds, que_alertmanager_webhooks_total and
// que_alertmanager_webhook_rejections_total were removed — the endpoint
// only ever emitted them as permanent zero stubs with no data source
// behind them. A sanctioned name must name a real series.
export const OBSERVABILITY_METRIC_NAMES: ReadonlyArray<string> = Object.freeze([
  // Canonical que_* family
  "que_errors_total",
  "que_bookings_total",
  "que_companies_total",
  "que_analytics_events_total",
  "que_observability_prune_last_run_timestamp_seconds",
  "que_rate_limit_hits_total",
  // Phase 28 secops family
  "que_rate_limit_fail_closed_total",
  "que_dispute_rate_ratio",
  "que_cross_tenant_attempts_total",
  "que_invite_ato_attempts_total",
  "que_backup_age_seconds",
  "que_last_drill_age_seconds",
  "que_webhook_delivery_failures_total",
  "que_chain_hash_broken_total",
  "que_prechain_events_total",
  // Walkthrough-visibility family (2026-12-18): real series from
  // platform_errors / notification_log / the in-process HTTP registry.
  "que_platform_errors_total",
  "que_workspace_verification_failures_total",
  "que_notifications_total",
  "que_http_requests_total",
  "que_http_request_duration_seconds",
  "que_http_request_duration_seconds_bucket",
  "que_http_request_duration_seconds_sum",
  "que_http_request_duration_seconds_count",
  "que_process_start_time_seconds",
  "que_cpu_throttled_seconds_total",
  // §9.1 legacy family (pinned for continuity)
  "app_errors_total",
  "app_bookings_total",
  "app_companies_total",
  "app_analytics_events_total",
  "app_observability_prune_last_run_timestamp_seconds",
] as const);

// Per-line sanitization of a raw Prometheus exposition line: every metric
// name in the text must either be in the sanctioned set or carry a sanctioned
// prefix. Values and labels are never rewritten — only names are gated.
export function sanitizeMetricLine(line: string): { ok: boolean; name: string | null } {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return { ok: true, name: null };
  }
  // A metric line starts with the name; labels follow in {…}.
  const name = trimmed.split(/[{\s]/, 1)[0];
  if (!name) return { ok: false, name: null };
  const sanctioned =
    OBSERVABILITY_METRIC_NAMES.includes(name) || name.startsWith(OBSERVABILITY_METRIC_NAMESPACE);
  return { ok: sanctioned, name };
}

// ── 3. Alert contract ───────────────────────────────────────────────────────

export type AlertSeverity = "critical" | "warning";

export interface AlertRule {
  readonly name: string;
  readonly severity: AlertSeverity;
  readonly duration: string; // Prometheus "for:" duration
  readonly summary: string;
}

export const ALERTMANAGER_RULES: ReadonlyArray<AlertRule> = Object.freeze([
  {
    name: "QueAppDown",
    severity: "critical",
    duration: "1m",
    summary: "QUE edge does not respond",
  },
  {
    name: "QueHealthzFailing",
    severity: "critical",
    duration: "3m",
    summary: "App /api/public/healthz failing",
  },
  {
    name: "QueHighErrorRate5xx",
    severity: "critical",
    duration: "5m",
    summary: ">5% of requests 5xx",
  },
  {
    name: "QueHighBookingFailureRate",
    severity: "warning",
    duration: "10m",
    summary: "Booking failure rate elevated",
  },
  {
    name: "QueRedisUnreachable",
    severity: "critical",
    duration: "2m",
    summary: "Redis unreachable — fail-closed",
  },
  {
    name: "QueSupabaseDown",
    severity: "critical",
    duration: "2m",
    summary: "Supabase (Postgres/Kong) unreachable",
  },
  {
    name: "QuePrometheusTargetDown",
    severity: "warning",
    duration: "5m",
    summary: "Scrape target unreachable",
  },
  { name: "QueLokiUnhealthy", severity: "warning", duration: "5m", summary: "Loki /ready failing" },
  { name: "QueDiskLow", severity: "warning", duration: "10m", summary: "Host or volume disk low" },
  {
    name: "QueContainerRestartLoop",
    severity: "warning",
    duration: "5m",
    summary: "Container restart loop",
  },
  {
    name: "QueHostMemoryPressure",
    severity: "warning",
    duration: "5m",
    summary: "Host memory pressure",
  },
  // Phase 28 secops family — see ops/prometheus/alerts.yml que-secops group.
  {
    name: "QueRateLimitFailClosed",
    severity: "critical",
    duration: "2m",
    summary: "Rate-limit store failing closed",
  },
  {
    name: "QueDisputeRateHigh",
    severity: "warning",
    duration: "15m",
    summary: "Stripe dispute ratio exceeds 10%",
  },
  {
    name: "QueCrossTenantAttemptCluster",
    severity: "critical",
    duration: "2m",
    summary: "Cross-tenant attempt cluster",
  },
  {
    name: "QueInviteATOCluster",
    severity: "warning",
    duration: "5m",
    summary: "Account-takeover pattern cluster",
  },
  {
    name: "QueBackupAgeVsRPO",
    severity: "warning",
    duration: "15m",
    summary: "Backup age exceeds 24h RPO",
  },
  {
    name: "QueRestoreDrillOverdue",
    severity: "warning",
    duration: "1h",
    summary: "Last restore drill is >90 days old",
  },
  {
    name: "QueWebhookDeliveryFailureCluster",
    severity: "warning",
    duration: "10m",
    summary: "Webhook delivery failures exceed threshold",
  },
  {
    name: "QueAuditChainBroken",
    severity: "critical",
    duration: "5m",
    summary: "Audit chain hash mismatch detected",
  },
  {
    name: "QueAuditChainBackfillStale",
    severity: "warning",
    duration: "1h",
    summary: "Pre-chain security events not backfilled",
  },
] as const);

// The inhibition anchor: when the edge itself is down, downstream alerts
// would page redundantly. Alertmanager must carry an inhibition rule whose
// source matcher names this alert.
export const ALERTMANAGER_INHIBITION_SOURCE = "QueAppDown" as const;

export function findOrphanAlerts(declared: ReadonlyArray<string>): ReadonlyArray<string> {
  const closed = new Set(ALERTMANAGER_RULES.map((r) => r.name));
  return declared.filter((name) => !closed.has(name));
}

// ── 4. Sentry contract ──────────────────────────────────────────────────────

export const SENTRY_SDK_NAME = "que-server" as const;
export const SENTRY_SDK_VERSION = "11.0.0" as const;
export const SENTRY_PLATFORM = "javascript" as const;

// A valid self-hosted or sentry.io DSN: scheme://public-key@host/project.
export const SENTRY_DSN_RE = /^https?:\/\/[a-f0-9]+@[\w.-]+(?::\d+)?\/\d+$/;

export function validateSentryDsn(dsn: string): { ok: boolean; reason: string | null } {
  if (!dsn)
    return { ok: false, reason: "empty — server reporting is disabled (fail-open to console)" };
  if (!SENTRY_DSN_RE.test(dsn))
    return { ok: false, reason: "malformed Sentry DSN (scheme://key@host/project)" };
  return { ok: true, reason: null };
}

// Release identifiers must look like semver-ish builds: 1.2.3, 1.2.3-rc1, or
// a git commit-ish of ≥7 hex characters. Nothing else may ship.
export const SENTRY_RELEASE_RE = /^(\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?|[0-9a-f]{7,40})$/;

// Context keys that must NEVER reach an error sink — they include secrets and
// PII. The redactor walks objects recursively and replaces values under these
// keys (case-insensitive) with a redaction marker.
export const SENTRY_FORBIDDEN_CONTEXT_KEYS: ReadonlyArray<string> = Object.freeze([
  "authToken",
  "accessToken",
  "serviceRoleKey",
  "password",
  "secret",
  "apiKey",
  "supabaseKey",
  "email",
  "phone",
] as const);

export const REDACTION_MARKER = "[REDACTED]" as const;

export function sanitizeSentryContext(value: unknown, depth = 0): unknown {
  if (depth > 8) return REDACTION_MARKER; // recursion budget
  if (Array.isArray(value)) return value.map((item) => sanitizeSentryContext(item, depth + 1));
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (
        SENTRY_FORBIDDEN_CONTEXT_KEYS.some(
          (forbidden) => key.toLowerCase() === forbidden.toLowerCase(),
        )
      ) {
        out[key] = REDACTION_MARKER;
        continue;
      }
      out[key] = sanitizeSentryContext(child, depth + 1);
    }
    return out;
  }
  return value;
}

// Builds a Sentry-envelope-style payload with the fixed SDK identifiers. The
// real POST happens in observability-report.server.ts; this pure builder is
// testable without network access.
export function buildSentryServerEvent(options: {
  dsn: string;
  err: Error;
  context?: Record<string, unknown>;
  release?: string;
  environment?: string;
}): { ok: boolean; payload: Record<string, unknown> | null; reason: string | null } {
  const dsnCheck = validateSentryDsn(options.dsn);
  if (!dsnCheck.ok) return { ok: false, payload: null, reason: dsnCheck.reason };
  const release = options.release ?? "";
  if (release && !SENTRY_RELEASE_RE.test(release)) {
    return {
      ok: false,
      payload: null,
      reason: `release does not match SENTRY_RELEASE_RE (${release})`,
    };
  }
  const event = {
    event_id: cryptoRandomHex(16),
    timestamp: new Date().toISOString(),
    platform: SENTRY_PLATFORM,
    level: "error",
    environment: options.environment ?? "production",
    release: release || undefined,
    sdk: {
      name: `${SENTRY_SDK_NAME}@${SENTRY_SDK_VERSION}`,
      packages: [],
      version: SENTRY_SDK_VERSION,
    },
    exception: {
      values: [
        {
          type: options.err.name || "Error",
          value: options.err.message || String(options.err),
          stacktrace: options.err.stack ? { frames: stackToFrames(options.err.stack) } : undefined,
        },
      ],
    },
    extra: {
      context: sanitizeSentryContext(options.context ?? {}),
    },
    tags: { project: "que", environment: options.environment ?? "production" },
  };
  return { ok: true, payload: event, reason: null };
}

export function cryptoRandomHex(bytes: number): string {
  // Works in Node ≥19 and browsers; falls back to Math.random only as a last
  // resort so tests never blow up in exotic environments.
  try {
    const buffer =
      typeof globalThis.crypto !== "undefined" &&
      typeof globalThis.crypto.getRandomValues === "function"
        ? globalThis.crypto.getRandomValues(new Uint8Array(bytes))
        : null;
    if (!buffer) throw new Error("no crypto");
    return Array.from(buffer)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return Array.from({ length: bytes })
      .map(() => Math.floor(Math.random() * 16).toString(16))
      .join("");
  }
}

// ── 5. Runtime assembly (used by tests/scripts/validate-observability-infra.ts) —
// mirrors the infrastructure contract so the verdict is computed from one
// closed registry, not from hand-written per-file checks. The heavy YAML
// parsing lives in the Python auditor; this stays framework-free.

export interface ObservabilityDoor {
  readonly name: string;
  readonly state: "open" | "closed_absent" | "closed_broken" | "closed_misconfigured";
  readonly reason: string | null;
}

export function classifyServiceExposure(
  name: string,
  ports: ReadonlyArray<unknown>,
): { exposure: ExposureClass; issues: ReadonlyArray<string> } {
  const spec = OBSERVABILITY_SERVICES[name];
  const issues: string[] = [];
  if (!spec)
    return { exposure: "private_services", issues: [`${name}: not in OBSERVABILITY_SERVICES`] };
  const nonLoopback = (ports as string[]).filter((p) => !String(p).startsWith("127.0.0.1"));
  if (spec.exposure === "public" && nonLoopback.length === 0) {
    // A dev-profile edge: classified as its contractual class anyway; the
    // fleet rule separately forbids publishing its ports.
    return { exposure: "public", issues: [] };
  }
  if (nonLoopback.length > 0 && spec.exposure !== "public") {
    issues.push(`${name}: ${spec.exposure} service publishes non-loopback ports`);
  }
  return { exposure: spec.exposure, issues };
}

export function computeSealHash(pieces: ReadonlyArray<string>): string {
  // FNV-1a 64-bit, same family as the R10 seal hash so operators can trace a
  // seal back to the contract version that produced it.
  let hash = BigInt("0xcbf29ce484222325");
  const prime = BigInt("0x100000001b3");
  const mod = BigInt("0x10000000000000000");
  for (const piece of pieces) {
    for (let i = 0; i < piece.length; i += 1) {
      hash = (hash ^ BigInt(piece.charCodeAt(i))) * prime;
      hash = hash % mod;
    }
  }
  return `que-obs-${hash.toString(16).padStart(16, "0")}`;
}

function stackToFrames(stack: string) {
  return stack
    .split("\n")
    .slice(1)
    .map((raw) => {
      const m = raw.match(/at\s+(?:(.+)\s+)?\(?([^)\s]+?)(?::(\d+))?(?::(\d+))?\)?\s*$/);
      return {
        function: m?.[1] || "",
        filename: m?.[2] || raw.trim(),
        lineno: m?.[3] ? Number(m[3]) : undefined,
        colno: m?.[4] ? Number(m[4]) : undefined,
      };
    })
    .filter((f) => f.filename !== "");
}
