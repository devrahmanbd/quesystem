// In-process HTTP request metrics for the QUE app server.
//
// Why this exists (2026-12-18, owner walkthrough readiness): the metrics
// endpoint only exposed DB-derived last-hour counts. There was no 5xx
// rate, no latency histogram and no per-route signal, so a slow or
// failing page during a customer walkthrough was invisible to
// Prometheus/Grafana/alerts. This registry is fed by the request
// middleware in src/start.ts and rendered by src/lib/metrics.server.ts.
//
// Cardinality discipline: route labels are normalized (ids, slugs and
// tokens collapse to ":id", server-function RPCs collapse to one class)
// and the number of distinct route classes is capped; overflow lands in
// route="other". No query strings, headers, user ids or tenant ids are
// ever recorded — method, route class and status class only.
//
// Counters are process-lifetime (they reset on deploy/restart, which
// Prometheus rate()/increase() handle as a counter reset). The scrape
// and health endpoints and static assets are excluded so monitoring
// traffic does not drown customer traffic.

import { readFileSync, readdirSync } from "node:fs";

export const HTTP_DURATION_BUCKETS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10] as const;

const MAX_ROUTE_CLASSES = 60;
const EXCLUDED_PREFIXES = ["/api/public/metrics", "/api/public/healthz", "/assets/", "/fonts/"];
const EXCLUDED_PATHS = new Set(["/favicon.ico", "/favicon.svg", "/robots.txt", "/sitemap.xml"]);

type CounterKey = string;

const requestCounts = new Map<CounterKey, number>();
const durationBuckets = new Map<string, number[]>(); // route -> cumulative bucket counts
const durationSum = new Map<string, number>();
const durationCount = new Map<string, number>();
const knownRoutes = new Set<string>();
const processStartSeconds = Math.floor(Date.now() / 1000);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[A-Za-z0-9_-]{24,}$/;

/** Normalize a pathname into a bounded-cardinality route class. */
export function routeClass(pathname: string): string {
  if (pathname.startsWith("/_serverFn")) return "server_fn";
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return "/";
  const normalized = segments.slice(0, 4).map((seg) => {
    if (UUID_RE.test(seg) || TOKEN_RE.test(seg) || /^\d+$/.test(seg)) return ":id";
    // Long or dotted segments are slugs/filenames, not route names.
    if (seg.length > 32 || seg.includes(".")) return ":id";
    return seg;
  });
  // Tenant public pages are /<slug>/... — the first segment is a business
  // slug unless it is a known top-level route word. Keep known words,
  // collapse the rest so one series per tenant never appears.
  const KNOWN_TOP = new Set([
    "api",
    "auth",
    "dashboard",
    "manager",
    "staff",
    "account",
    "admin",
    "pricing",
    "features",
    "about",
    "blog",
    "docs",
    "contact",
    "status",
    "u",
    "book",
    "login",
    "signup",
    "onboarding",
  ]);
  if (!KNOWN_TOP.has(normalized[0])) normalized[0] = ":slug";
  return "/" + normalized.join("/");
}

export function shouldRecordHttp(pathname: string): boolean {
  if (EXCLUDED_PATHS.has(pathname)) return false;
  return !EXCLUDED_PREFIXES.some((p) => pathname.startsWith(p));
}

function boundedRoute(pathname: string): string {
  const route = routeClass(pathname);
  if (knownRoutes.has(route)) return route;
  if (knownRoutes.size >= MAX_ROUTE_CLASSES) return "other";
  knownRoutes.add(route);
  return route;
}

export function recordHttpRequest(input: {
  method: string;
  pathname: string;
  status: number;
  durationMs: number;
}): void {
  if (!shouldRecordHttp(input.pathname)) return;
  const route = boundedRoute(input.pathname);
  const method = (input.method || "GET").toUpperCase().slice(0, 10);
  const statusClass = `${Math.floor(input.status / 100)}xx`;
  const key = `${method}\0${route}\0${statusClass}`;
  requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1);

  const seconds = Math.max(0, input.durationMs / 1000);
  let buckets = durationBuckets.get(route);
  if (!buckets) {
    buckets = new Array(HTTP_DURATION_BUCKETS.length).fill(0);
    durationBuckets.set(route, buckets);
  }
  HTTP_DURATION_BUCKETS.forEach((bound, i) => {
    if (seconds <= bound) buckets![i] += 1;
  });
  durationSum.set(route, (durationSum.get(route) ?? 0) + seconds);
  durationCount.set(route, (durationCount.get(route) ?? 0) + 1);
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

/** Prometheus exposition lines for the HTTP registry. */
export function renderHttpMetrics(baseLabels: string): string[] {
  const lines: string[] = [];
  lines.push(
    "# HELP que_http_requests_total HTTP requests by method, route class and status class (process lifetime)",
  );
  lines.push("# TYPE que_http_requests_total counter");
  if (requestCounts.size === 0) {
    lines.push(
      `que_http_requests_total{${baseLabels},method="GET",route="/",status_class="2xx"} 0`,
    );
  }
  for (const [key, n] of [...requestCounts.entries()].sort()) {
    const [method, route, statusClass] = key.split("\0");
    lines.push(
      `que_http_requests_total{${baseLabels},method="${escapeLabel(method)}",route="${escapeLabel(route)}",status_class="${statusClass}"} ${n}`,
    );
  }
  lines.push("# HELP que_http_request_duration_seconds HTTP request duration by route class");
  lines.push("# TYPE que_http_request_duration_seconds histogram");
  for (const route of [...durationCount.keys()].sort()) {
    const buckets = durationBuckets.get(route) ?? [];
    HTTP_DURATION_BUCKETS.forEach((bound, i) => {
      lines.push(
        `que_http_request_duration_seconds_bucket{${baseLabels},route="${escapeLabel(route)}",le="${bound}"} ${buckets[i] ?? 0}`,
      );
    });
    lines.push(
      `que_http_request_duration_seconds_bucket{${baseLabels},route="${escapeLabel(route)}",le="+Inf"} ${durationCount.get(route) ?? 0}`,
    );
    lines.push(
      `que_http_request_duration_seconds_sum{${baseLabels},route="${escapeLabel(route)}"} ${(durationSum.get(route) ?? 0).toFixed(6)}`,
    );
    lines.push(
      `que_http_request_duration_seconds_count{${baseLabels},route="${escapeLabel(route)}"} ${durationCount.get(route) ?? 0}`,
    );
  }
  lines.push("# HELP que_process_start_time_seconds Unix start time of the app process");
  lines.push("# TYPE que_process_start_time_seconds gauge");
  lines.push(`que_process_start_time_seconds{${baseLabels}} ${processStartSeconds}`);
  return lines;
}

// ---------------------------------------------------------------------------
// cgroup CPU throttling. The walkthrough failure mode "everything is slow"
// was previously unmeasurable: cAdvisor on this host only exposes the root
// cgroup and node-exporter is down. The app runs on the host, so it can read
// its own cgroup cpu.stat plus the quebase containers' cgroup scopes
// (mapping docker scope id -> container name via the name field only).
// Everything is best-effort: on any failure the series is omitted rather
// than emitted as a lying zero.
// ---------------------------------------------------------------------------

export function parseCpuStatThrottledSeconds(content: string): number | null {
  for (const line of content.split("\n")) {
    const [key, raw] = line.trim().split(/\s+/);
    if (key === "throttled_usec") {
      const usec = Number(raw);
      return Number.isFinite(usec) ? usec / 1_000_000 : null;
    }
  }
  return null;
}

const QUEBASE_CONTAINERS = [
  "quebase-supabase-db",
  "quebase-supabase-auth",
  "quebase-supabase-rest",
  "quebase-supabase-kong",
] as const;

let containerScopeCache: { at: number; scopes: Map<string, string> } | null = null;

function quebaseContainerScopes(): Map<string, string> {
  const now = Date.now();
  if (containerScopeCache && now - containerScopeCache.at < 60_000) {
    return containerScopeCache.scopes;
  }
  const scopes = new Map<string, string>();
  try {
    for (const id of readdirSync("/var/lib/docker/containers")) {
      try {
        const cfg = JSON.parse(
          readFileSync(`/var/lib/docker/containers/${id}/config.v2.json`, "utf8"),
        ) as { Name?: string };
        const name = (cfg.Name ?? "").replace(/^\//, "");
        if ((QUEBASE_CONTAINERS as readonly string[]).includes(name)) {
          scopes.set(name, id);
        }
      } catch {
        /* unreadable container dir — skip */
      }
    }
  } catch {
    /* docker dir unavailable (dev/test) — no container series */
  }
  containerScopeCache = { at: now, scopes };
  return scopes;
}

function readThrottled(cgroupPath: string): number | null {
  try {
    return parseCpuStatThrottledSeconds(readFileSync(`${cgroupPath}/cpu.stat`, "utf8"));
  } catch {
    return null;
  }
}

/** Throttled-seconds exposition for the app + quebase containers. */
export function renderCpuThrottlingMetrics(baseLabels: string): string[] {
  const samples: Array<{ scope: string; seconds: number }> = [];
  try {
    const selfCgroup = readFileSync("/proc/self/cgroup", "utf8")
      .split("\n")
      .map((l) => l.split(":")[2])
      .find((p) => p && p.length > 1);
    if (selfCgroup) {
      const seconds = readThrottled(`/sys/fs/cgroup${selfCgroup}`);
      if (seconds != null) samples.push({ scope: "que-app", seconds });
    }
  } catch {
    /* not on a cgroup-v2 host — omit */
  }
  for (const [name, id] of quebaseContainerScopes()) {
    const seconds =
      readThrottled(`/sys/fs/cgroup/system.slice/docker-${id}.scope`) ??
      readThrottled(`/sys/fs/cgroup/docker/${id}`);
    if (seconds != null) samples.push({ scope: name, seconds });
  }
  if (samples.length === 0) return [];
  const lines = [
    "# HELP que_cpu_throttled_seconds_total Cumulative cgroup CPU throttling time by scope",
    "# TYPE que_cpu_throttled_seconds_total counter",
  ];
  for (const s of samples.sort((a, b) => a.scope.localeCompare(b.scope))) {
    lines.push(
      `que_cpu_throttled_seconds_total{${baseLabels},scope="${escapeLabel(s.scope)}"} ${s.seconds.toFixed(6)}`,
    );
  }
  return lines;
}

/** Test-only reset so unit tests start from a clean registry. */
export function resetHttpMetricsForTests(): void {
  requestCounts.clear();
  durationBuckets.clear();
  durationSum.clear();
  durationCount.clear();
  knownRoutes.clear();
}
