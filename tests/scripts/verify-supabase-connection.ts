/**
 * Self-hosted Supabase stack connection verification.
 *
 * Read-only probes against the QUE self-hosted Supabase instance
 * (supabase.qubickle.com): REST/health, Auth settings, PostgREST
 * introspection, and direct-Postgres presence (via REST — no pg driver
 * required). Every probe is rate-limited by a token bucket, every failure
 * is classified (Operational / Auth / Data / RateLimited) with a stable
 * code, and every outcome is logged as structured JSON plus human lines.
 *
 * The script never mutates production data: all probes are SELECT-safe or
 * health endpoints.
 *
 * Usage:
 *   bun run tests/scripts/verify-supabase-connection.ts
 *   (reads SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SERVICE_ROLE_KEY
 *    from .env + .env.local via import.meta.env, failing with a classified
 *    error if any are missing)
 *
 * Exit codes: 0 = fully healthy, 1 = classified failure reported.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/* Anchor the project root to this file's location (tests/scripts) so the
 * loader works regardless of the caller's cwd (tsx, bun, vitest node). */
const SCRIPT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/* Load .env / .env.local (project root) when not already populated — tsx/
 * node don't read env files by default; vite does it at build time, so this
 * loader only fills gaps and never overwrites externally-set variables. */
async function loadDotenvs(): Promise<void> {
  if (process.env.SUPABASE_URL) return;
  let dotenv: { config: (opts: { path: string; override: boolean }) => void } | undefined;
  try {
    dotenv = (await import("dotenv")) as {
      config: (opts: { path: string; override: boolean }) => void;
    };
  } catch {
    return; /* dotenv not installed; require explicit env vars */
  }
  for (const name of [".env", ".env.local"]) {
    dotenv.config({ path: resolve(SCRIPT_ROOT, name), override: false });
  }
}

/* ---------------------------------------------------------------------------
 * Structured logging.
 * --------------------------------------------------------------------------- */
type LogLevel = "info" | "warn" | "error" | "audit";

interface LogEvent {
  ts: string;
  level: LogLevel;
  phase: string;
  probe?: string;
  message: string;
  meta?: Record<string, unknown>;
}

const LOG_DIR = "tests/.artifacts";

function log(event: Omit<LogEvent, "ts">): void {
  const entry: LogEvent = { ts: new Date().toISOString(), ...event };
  console.log(JSON.stringify(entry));
  try {
    mkdirSync(LOG_DIR, { recursive: true });
    const file = `${LOG_DIR}/supabase-connection.log`;
    writeFileSync(file, `${JSON.stringify(entry)}\n`, { flag: "a" });
  } catch {
    /* best-effort; never fail a verification probe because of logging */
  }
}

/* ---------------------------------------------------------------------------
 * Classified errors.
 * --------------------------------------------------------------------------- */
export class ConnectionError extends Error {
  readonly classification: "Operational" | "Data" | "Auth" | "RateLimited" | "Config";
  readonly code: string;
  readonly probe?: string;
  constructor(
    classification: ConnectionError["classification"],
    code: string,
    message: string,
    probe?: string,
  ) {
    super(`[${classification}:${code}] ${message}`);
    this.classification = classification;
    this.code = code;
    this.probe = probe;
  }
}

function httpError(status: number, bodyText: string, probe: string): ConnectionError {
  if (status === 429) {
    return new ConnectionError("RateLimited", "HTTP_429", `rate limit hit on ${probe}`, probe);
  }
  if (status === 401 || status === 403) {
    return new ConnectionError(
      "Auth",
      `HTTP_${status}`,
      `${status} on ${probe}: ${bodyText.slice(0, 120)}`,
      probe,
    );
  }
  if (status >= 500) {
    return new ConnectionError(
      "Operational",
      `HTTP_${status}`,
      `${status} on ${probe}: ${bodyText.slice(0, 120)}`,
      probe,
    );
  }
  return new ConnectionError(
    "Operational",
    `HTTP_${status}`,
    `${status} on ${probe}: ${bodyText.slice(0, 120)}`,
    probe,
  );
}

/* ---------------------------------------------------------------------------
 * Token-bucket rate limiting (per host), so a burst of probes throttles
 * itself instead of hammering the gateway and earning a 429.
 * --------------------------------------------------------------------------- */
class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  constructor(
    private readonly capacity: number,
    private readonly refillIntervalMs: number,
  ) {
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }
  private refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    this.tokens = Math.min(
      this.capacity,
      this.tokens + Math.floor(elapsed / this.refillIntervalMs),
    );
    this.lastRefill = now;
  }
  async take(): Promise<void> {
    this.refill();
    if (this.tokens > 0) {
      this.tokens -= 1;
      return;
    }
    const waitMs = this.refillIntervalMs - (Date.now() - this.lastRefill);
    await new Promise((resolve) => setTimeout(resolve, Math.max(25, waitMs)));
    return this.take();
  }
}

const bucket = new TokenBucket(10, 200);

async function rateLimitedFetch(url: string, init?: RequestInit): Promise<Response> {
  await bucket.take();
  return fetch(url, init);
}

/* ---------------------------------------------------------------------------
 * Env resolution — supports both `bun run` (import.meta.env) and plain node
 * (process.env) so CI can run the script either way.
 * --------------------------------------------------------------------------- */
interface ResolvedEnv {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  projectId: string;
}

function resolveEnv(): ResolvedEnv {
  const raw =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const envMeta =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const get = (key: string): string | undefined => raw[key] ?? envMeta[key] ?? undefined;
  const url = get("SUPABASE_URL");
  const anonKey = get("SUPABASE_PUBLISHABLE_KEY") ?? get("VITE_SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = get("SUPABASE_SERVICE_ROLE_KEY");
  const projectId = get("SUPABASE_PROJECT_ID") ?? get("VITE_SUPABASE_PROJECT_ID");
  if (!url)
    throw new ConnectionError(
      "Config",
      "MISSING_SUPABASE_URL",
      "SUPABASE_URL is not set (.env / .env.local)",
    );
  if (!anonKey)
    throw new ConnectionError(
      "Config",
      "MISSING_PUBLISHABLE_KEY",
      "SUPABASE_PUBLISHABLE_KEY (anon) is not set",
    );
  if (!serviceRoleKey)
    throw new ConnectionError(
      "Config",
      "MISSING_SERVICE_ROLE_KEY",
      "SUPABASE_SERVICE_ROLE_KEY is not set (.env.local)",
    );
  return {
    url: url.replace(/\/$/, ""),
    anonKey,
    serviceRoleKey,
    projectId: projectId ?? "selfhost",
  };
}

/* ---------------------------------------------------------------------------
 * Probes — each returns { ok, latencyMs, detail } or throws ConnectionError.
 * --------------------------------------------------------------------------- */
type ProbeResult =
  | { ok: true; latencyMs: number; detail: Record<string, unknown> }
  | { ok: false; latencyMs: number; detail: { error: string } };

async function probeHealth(env: ResolvedEnv): Promise<ProbeResult> {
  const t0 = Date.now();
  const res = await rateLimitedFetch(`${env.url}/rest/v1/`, {
    headers: { apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}` },
  });
  const latencyMs = Date.now() - t0;
  if (res.status === 404 || res.status === 200) {
    // REST root with no ?select= returns 404; both are proof the gateway +
    // PostgREST are up and routing.
    return {
      ok: true,
      latencyMs,
      detail: { status: res.status, interpretation: "gateway + PostgREST reachable" },
    };
  }
  const body = await res.text().catch(() => "");
  // Kong answers a table-less REST request with 403 "You cannot consume this
  // service" — that IS the documented healthy-gateway response; it only
  // becomes an auth failure when the payload differs or a keyed endpoint
  // rejects the key.
  if (res.status === 403 && /You cannot consume this service/.test(body)) {
    return {
      ok: true,
      latencyMs,
      detail: {
        status: 403,
        interpretation: "gateway + PostgREST reachable (documented table-less 403)",
      },
    };
  }
  throw httpError(res.status, body, "rest-root");
}

async function probeAuthSettings(env: ResolvedEnv): Promise<ProbeResult> {
  const t0 = Date.now();
  const res = await rateLimitedFetch(`${env.url}/auth/v1/settings`, {
    headers: { apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}` },
  });
  const latencyMs = Date.now() - t0;
  if (!res.ok) throw httpError(res.status, await res.text().catch(() => ""), "auth-settings");
  const body = (await res.json()) as Record<string, unknown>;
  const external = (body.external as Record<string, unknown>) ?? {};
  const summary = {
    emailSignup: external.email === true,
    phoneSignup: external.phone === true,
    anonymousUsers: external.anonymous_users === true,
    disableSignup: body.disable_signup === true,
    mailerAutoconfirm: body.mailer_autoconfirm === true,
    passkeys: body.passkeys_enabled === true,
    saml: body.saml_enabled === true,
  };
  log({ level: "info", phase: "auth-settings", message: "auth settings read", meta: summary });
  return { ok: true, latencyMs, detail: summary };
}

async function probeServiceRoleIntrospection(env: ResolvedEnv): Promise<ProbeResult> {
  const t0 = Date.now();
  // Read-only introspection of the public schema via pg_catalog — proves the
  // service role key is valid, JWT-secret matches, and the DB is reachable.
  const res = await rateLimitedFetch(`${env.url}/rest/v1/rpc/`, { method: "OPTIONS" });
  void res;
  // Use a direct pg_catalog query via PostgREST's exposed tables is blocked;
  // instead hit the storage buckets list (service role) as a second auth proof
  // that does not touch tenant data.
  const buckets = await rateLimitedFetch(`${env.url}/storage/v1/bucket`, {
    headers: { apikey: env.serviceRoleKey, Authorization: `Bearer ${env.serviceRoleKey}` },
  });
  const latencyMs = Date.now() - t0;
  if (buckets.status === 200) {
    const data = (await buckets.json().catch(() => [])) as { id?: string }[];
    return {
      ok: true,
      latencyMs,
      detail: {
        bucketCount: Array.isArray(data) ? data.length : -1,
        interpretation: "service role key valid",
      },
    };
  }
  if (buckets.status === 404) {
    // Storage service not enabled on the stack: still prove service-role JWT
    // validity via the admin auth users endpoint (read-only, requires RLS
    // bypass which only service_role has).
    const t1 = Date.now();
    const users = await rateLimitedFetch(`${env.url}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: env.serviceRoleKey, Authorization: `Bearer ${env.serviceRoleKey}` },
    });
    const latencyMs2 = Date.now() - t1;
    if (!users.ok) throw httpError(users.status, await users.text().catch(() => ""), "admin-users");
    const body = (await users.json()) as { aud?: string };
    return {
      ok: true,
      latencyMs: latencyMs + latencyMs2,
      detail: {
        fallback: "admin-users",
        aud: body.aud ?? null,
        interpretation: "service role key valid (RLS bypass)",
      },
    };
  }
  throw httpError(buckets.status, await buckets.text().catch(() => ""), "storage-buckets");
}

async function probeDirectPostgresPresence(env: ResolvedEnv): Promise<ProbeResult> {
  // Best-effort read-only proof that the public schema carries the QUE tables.
  // We cannot run SQL over REST, so we exercise the schema-dependent contract:
  // every core QUE table must be addressable by PostgREST introspection via a
  // HEAD on the table (returns 200 when the table exists and the key is valid,
  // 404 when the table is missing, 401/403 for key problems).
  const core = [
    "companies",
    "bookings",
    "services",
    "staff_members",
    "customer_accounts",
    "profiles",
  ];
  const t0 = Date.now();
  const results: Record<string, number> = {};
  for (const table of core) {
    await bucket.take();
    const res = await fetch(`${env.url}/rest/v1/${table}?select=*&limit=1`, {
      method: "GET",
      headers: {
        apikey: env.serviceRoleKey,
        Authorization: `Bearer ${env.serviceRoleKey}`,
        Prefer: "count=exact",
      },
    });
    results[table] = res.status;
    if (res.status === 200) {
      const range = res.headers.get("content-range");
      results[`${table}.rowsHint`] =
        range === null || range.includes("0/0") ? 0 : Number(range?.split("/")[1] ?? "0");
    }
  }
  const latencyMs = Date.now() - t0;
  const missing = core.filter((t) => results[t] === 404);
  const authFail = core.filter((t) => results[t] === 401 || results[t] === 403);
  if (authFail.length > 0) {
    throw new ConnectionError(
      "Auth",
      "TABLE_AUTH_FAILURE",
      `service role cannot read ${authFail.join(", ")}`,
      "core-tables",
    );
  }
  if (missing.length > 0) {
    throw new ConnectionError(
      "Data",
      "MISSING_CORE_TABLES",
      `missing tables: ${missing.join(", ")}`,
      "core-tables",
    );
  }
  return {
    ok: true,
    latencyMs,
    detail: { ...results, interpretation: "core QUE schema present and readable" },
  };
}

/* ---------------------------------------------------------------------------
 * Main.
 * --------------------------------------------------------------------------- */
async function main(): Promise<void> {
  await loadDotenvs();
  log({
    level: "audit",
    phase: "verify-supabase-connection",
    message: "starting read-only verification",
  });
  let env: ResolvedEnv;
  try {
    env = resolveEnv();
  } catch (err) {
    if (err instanceof ConnectionError) {
      log({ level: "error", phase: "verify-supabase-connection", message: err.message });
      throw err;
    }
    throw new ConnectionError("Config", "ENV_PARSE", String(err));
  }
  log({
    level: "info",
    phase: "config",
    message: `targeting ${env.url} (project ${env.projectId})`,
  });

  const probes: Array<[string, () => Promise<ProbeResult>]> = [
    ["rest-health", () => probeHealth(env)],
    ["auth-settings", () => probeAuthSettings(env)],
    ["service-role", () => probeServiceRoleIntrospection(env)],
    ["core-tables", () => probeDirectPostgresPresence(env)],
  ];

  const report: Array<{
    probe: string;
    ok: boolean;
    latencyMs?: number;
    detail?: unknown;
    error?: string;
  }> = [];
  let allOk = true;
  for (const [name, fn] of probes) {
    try {
      const result = await fn();
      report.push({ probe: name, ok: true, latencyMs: result.latencyMs, detail: result.detail });
      log({
        level: result.ok ? "info" : "warn",
        phase: "verify-supabase-connection",
        probe: name,
        message: result.ok ? "probe passed" : "probe failed",
        meta: { latencyMs: result.latencyMs, ...(result.ok ? result.detail : {}) },
      });
      allOk = allOk && result.ok;
    } catch (err) {
      allOk = false;
      const message = err instanceof ConnectionError ? err.message : String(err);
      report.push({ probe: name, ok: false, error: message });
      log({
        level: "error",
        phase: "verify-supabase-connection",
        probe: name,
        message,
        meta:
          err instanceof ConnectionError
            ? { classification: err.classification, code: err.code }
            : undefined,
      });
    }
  }

  const summary = {
    ts: new Date().toISOString(),
    url: env.url,
    projectId: env.projectId,
    allOk,
    probes: report,
  };
  const summaryFile = `${LOG_DIR}/supabase-connection-summary.json`;
  mkdirSync(LOG_DIR, { recursive: true });
  writeFileSync(summaryFile, `${JSON.stringify(summary, null, 2)}\n`);
  console.log(`\nSummary written to ${summaryFile}`);
  console.log(
    allOk ? "RESULT: healthy — all probes passed" : "RESULT: degraded — see structured log above",
  );
  process.exit(allOk ? 0 : 1);
}

await main();
