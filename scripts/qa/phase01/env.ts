/**
 * Phase 01 acceptance — disposable local environment identity.
 *
 * Staging was removed 2026-12-05; the QA tooling no longer reads
 * /etc/que-staging.env, the staging Kong, or the que-staging project.
 * The only target it may ever write to is a disposable, loopback-only
 * Supabase + app stack (scripts/qa/phase01/disposable.ts starts one, or
 * an already-running disposable stack is supplied through
 * QUE_QA_ENV_FILE / QUE_QA_* variables, e.g. the CI disposable stack).
 *
 * Identity is established BEFORE any mutation and fails closed:
 *   - SUPABASE_URL and the app base URL must be loopback
 *     (127.0.0.1 / localhost / ::1) and must not use the production
 *     (8013) or retired staging (8011) Kong ports;
 *   - the service-role key must carry the service_role role and must
 *     not be the production service key (env-file mixup guard, when
 *     the production file is readable);
 *   - the project id must not name the production or staging project;
 *   - a live probe must find the migration-seeded tenants.
 * There is deliberately NO fallback to staging or production values
 * anywhere in this module. Values are never printed.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

export const PRODUCTION_ENV_FILE = "/etc/que.env";
export const DISPOSABLE_IDENTITY_LABEL = "disposable local Supabase + app stack (loopback only)";
export const DISPOSABLE_PROJECT_ID = "que-phase01-local";
/** Kong ports of the production (8013) and retired staging (8011) stacks. */
export const FORBIDDEN_SUPABASE_PORTS = new Set(["8011", "8013"]);
const FORBIDDEN_PROJECT_IDS = new Set(["que-staging", "quebase", "que-production"]);

export interface QaEnv {
  /** Path of the disposable stack env file, when one backs this env. */
  envFile: string | null;
  supabaseUrl: string;
  serviceRoleKey: string;
  publishableKey: string;
  projectId: string;
  /** Port of the loopback proxy that fronts app + Supabase (baseUrl). */
  qaPort: number;
  /** Port of the Node app server behind the proxy. */
  appPort: number;
  /** Port of the disposable Supabase API (Kong). */
  supabasePort: number;
  baseUrl: string;
  /** Full environment handed to the app server / cron callers. */
  fileEnv: Record<string, string>;
}

export class QaIdentityError extends Error {}

/**
 * Scrub secret values out of a message before it is logged. QA errors
 * can embed env-derived values; nothing sensitive may reach stdout.
 */
export function scrubSecrets(message: string): string {
  let scrubbed = message;
  for (const [name, value] of Object.entries(process.env)) {
    if (!value || value.length < 8) continue;
    if (!/(SECRET|TOKEN|PASSWORD|_KEY|APIKEY)/i.test(name)) continue;
    scrubbed = scrubbed.split(value).join("[redacted]");
  }
  return scrubbed
    .replace(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}(\.[A-Za-z0-9_-]{10,})?/g, "[redacted]")
    .replace(/\b[A-Za-z0-9+/=_-]{40,}\b/g, "[redacted]");
}

export function loadEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = fs.readFileSync(path, "utf8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isLoopbackHost(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
}

function parsePort(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw === "") return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new QaIdentityError(`${name} is not a valid port. Refusing to continue.`);
  }
  return port;
}

/**
 * Build a QaEnv from raw values (stack env file or process env).
 * Throws QaIdentityError when required values are absent — there is
 * no staging/production fallback to fill the gap.
 */
export function qaEnvFromValues(
  values: Record<string, string | undefined>,
  envFile: string | null,
): QaEnv {
  const supabaseUrl = (values.QUE_QA_SUPABASE_URL || values.SUPABASE_URL || "").trim();
  const serviceRoleKey = (
    values.QUE_QA_SUPABASE_SERVICE_ROLE_KEY ||
    values.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  const publishableKey = (
    values.QUE_QA_SUPABASE_PUBLISHABLE_KEY ||
    values.SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();
  const projectId = (values.SUPABASE_PROJECT_ID || DISPOSABLE_PROJECT_ID).trim();
  if (!supabaseUrl || !serviceRoleKey || !publishableKey) {
    throw new QaIdentityError(
      "No disposable QA environment is configured (SUPABASE_URL, " +
        "SUPABASE_SERVICE_ROLE_KEY and SUPABASE_PUBLISHABLE_KEY are required, " +
        "via QUE_QA_ENV_FILE or QUE_QA_* variables). Refusing to fall back " +
        "to staging or production configuration.",
    );
  }
  const qaPort = parsePort(values.QUE_QA_PORT, 3222, "QUE_QA_PORT");
  const appPort = parsePort(values.QUE_QA_APP_PORT, qaPort + 1, "QUE_QA_APP_PORT");
  let supabasePort = 0;
  try {
    supabasePort = Number(new URL(supabaseUrl).port || "80");
  } catch {
    throw new QaIdentityError("SUPABASE_URL is not a parseable URL. Refusing to continue.");
  }
  const baseUrl = (values.QUE_QA_BASE_URL || values.BASE_URL || `http://127.0.0.1:${qaPort}`)
    .trim()
    .replace(/\/$/, "");
  const fileEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "string" && value !== "") fileEnv[key] = value;
  }
  return {
    envFile,
    supabaseUrl,
    serviceRoleKey,
    publishableKey,
    projectId,
    qaPort,
    appPort,
    supabasePort,
    baseUrl,
    fileEnv,
  };
}

/**
 * Resolve an already-running disposable stack from the environment:
 * QUE_QA_ENV_FILE (written by disposable.ts for a kept stack) wins,
 * otherwise QUE_QA_* / SUPABASE_* process variables (the CI shape).
 */
export function resolveQaEnv(): QaEnv {
  const defaultStackEnv = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "..",
    "tests",
    ".artifacts",
    "phase01-stack",
    "stack.env",
  );
  const envFile =
    process.env.QUE_QA_ENV_FILE?.trim() ||
    (fs.existsSync(defaultStackEnv) ? defaultStackEnv : undefined);
  if (envFile) {
    if (!fs.existsSync(envFile)) {
      throw new QaIdentityError(
        `QUE_QA_ENV_FILE does not exist: ${envFile}. Start a disposable stack ` +
          "first (bun run test:e2e:phase01 --keep-stack) or unset it. Refusing.",
      );
    }
    return qaEnvFromValues({ ...loadEnvFile(envFile), ...pickQaOverrides() }, envFile);
  }
  return qaEnvFromValues({ ...process.env }, null);
}

function pickQaOverrides(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ["QUE_QA_PORT", "QUE_QA_APP_PORT", "QUE_QA_BASE_URL"]) {
    const value = process.env[key];
    if (value) out[key] = value;
  }
  return out;
}

/** True when the caller supplied an external disposable stack. */
export function hasExternalQaEnv(): boolean {
  return Boolean(process.env.QUE_QA_ENV_FILE?.trim() || process.env.QUE_QA_SUPABASE_URL?.trim());
}

/** Static identity checks (no network). Throws QaIdentityError on any doubt. */
export function assertDisposableIdentity(env: QaEnv): void {
  let supabase: URL;
  let app: URL;
  try {
    supabase = new URL(env.supabaseUrl);
    app = new URL(env.baseUrl);
  } catch {
    throw new QaIdentityError("SUPABASE_URL or base URL is not parseable. Refusing.");
  }
  if (!isLoopbackHost(supabase.hostname)) {
    throw new QaIdentityError(
      `SUPABASE_URL host "${supabase.hostname}" is not loopback. The QA tooling ` +
        "only writes to a disposable local stack. Refusing to continue.",
    );
  }
  if (FORBIDDEN_SUPABASE_PORTS.has(supabase.port)) {
    throw new QaIdentityError(
      `SUPABASE_URL port ${supabase.port} is the production/retired-staging Kong ` +
        "port, not a disposable stack. Refusing to continue.",
    );
  }
  if (!isLoopbackHost(app.hostname)) {
    throw new QaIdentityError(
      `App base URL host "${app.hostname}" is not loopback. Refusing to continue.`,
    );
  }
  if (FORBIDDEN_PROJECT_IDS.has(env.projectId)) {
    throw new QaIdentityError(
      `SUPABASE_PROJECT_ID "${env.projectId}" names a non-disposable project. Refusing.`,
    );
  }
  const payload = decodeJwtPayload(env.serviceRoleKey);
  if (!payload) {
    throw new QaIdentityError("SUPABASE_SERVICE_ROLE_KEY is not a decodable JWT. Refusing.");
  }
  if (payload.role !== "service_role") {
    throw new QaIdentityError(
      "SUPABASE_SERVICE_ROLE_KEY does not carry the service_role role. Refusing.",
    );
  }
  // Env-file mixup guard: if the production env file is readable, the
  // disposable service key must not be the production service key.
  if (fs.existsSync(PRODUCTION_ENV_FILE)) {
    try {
      const prod = loadEnvFile(PRODUCTION_ENV_FILE);
      if (prod.SUPABASE_SERVICE_ROLE_KEY && prod.SUPABASE_SERVICE_ROLE_KEY === env.serviceRoleKey) {
        throw new QaIdentityError(
          "The disposable QA environment carries the production service-role key. Refusing.",
        );
      }
    } catch (err) {
      if (err instanceof QaIdentityError) throw err;
      // An unreadable production file is not fatal: the loopback pin and
      // the live probe already bind the target to a local stack.
    }
  }
}

export function adminClient(env: QaEnv): SupabaseClient {
  return createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

/**
 * Live identity probe: a disposable stack built from the migration
 * chain carries the migration-seeded tenants (acme-studio, beam-co).
 * Fail closed on anything else.
 */
export async function probeDisposableDatabase(env: QaEnv): Promise<{ companyCount: number }> {
  const sb = adminClient(env);
  const { data, error } = await sb.from("companies").select("slug");
  if (error) {
    throw new QaIdentityError(`Disposable identity probe failed: ${error.message}`);
  }
  const slugs = new Set((data ?? []).map((r) => r.slug as string));
  if (!slugs.has("acme-studio") || !slugs.has("beam-co")) {
    throw new QaIdentityError(
      "Disposable identity probe failed: the migration-seeded tenants " +
        "(acme-studio, beam-co) were not found. This is not a disposable " +
        "stack built from the repository migrations. Refusing to continue.",
    );
  }
  return { companyCount: (data ?? []).length };
}
