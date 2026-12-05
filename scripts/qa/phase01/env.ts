/**
 * Phase 01 staging acceptance — environment loading + fail-closed identity.
 *
 * The QA tooling may only ever write to the QUE staging stack. Identity is
 * established BEFORE any mutation and fails closed:
 *   - the staging env file must exist and carry the required keys;
 *   - SUPABASE_URL must resolve to the staging target (server-local Kong
 *     127.0.0.1:8011 of the staging stack, or the public staging hostname);
 *   - the service-role key must carry the service_role role (the stack is
 *     self-hosted: its JWTs carry no ref claim, so a ref is enforced only
 *     when present) and SUPABASE_PROJECT_ID must be the staging project
 *     name "que-staging";
 *   - the staging service key must not be the production service key
 *     (env-file mixup guard, when the production file is readable);
 *   - a live probe must find the seeded staging tenants.
 * There is deliberately NO fallback from a staging value to a production
 * value anywhere in this module. Values are never printed.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as fs from "node:fs";

export const STAGING_ENV_FILE_DEFAULT = "/etc/que-staging.env";
export const PRODUCTION_ENV_FILE = "/etc/que.env";
export const STAGING_IDENTITY_LABEL =
  "staging (staging-supabase.qubickle.com / server-local Kong 8011 stack)";
/** The staging stack's configured project name (self-hosted Supabase). */
export const STAGING_PROJECT_NAME = "que-staging";

export interface QaEnv {
  envFile: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  publishableKey: string;
  projectId: string;
  qaPort: number;
  baseUrl: string;
  fileEnv: Record<string, string>;
}

export class QaIdentityError extends Error {}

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

export function resolveQaEnv(): QaEnv {
  const envFile = process.env.QUE_STAGING_ENV_FILE || STAGING_ENV_FILE_DEFAULT;
  if (!fs.existsSync(envFile)) {
    throw new QaIdentityError(
      `Staging env file not found at ${envFile}. Set QUE_STAGING_ENV_FILE to the staging EnvironmentFile. Refusing to continue.`,
    );
  }
  const fileEnv = loadEnvFile(envFile);
  const supabaseUrl = fileEnv.SUPABASE_URL?.trim();
  const serviceRoleKey = fileEnv.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const projectId = fileEnv.SUPABASE_PROJECT_ID?.trim();
  const publishableKey = fileEnv.SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  if (!supabaseUrl || !serviceRoleKey || !projectId) {
    throw new QaIdentityError(
      "Staging env file is missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or SUPABASE_PROJECT_ID. Refusing to continue.",
    );
  }
  const qaPort = Number(process.env.QUE_QA_PORT || "3222");
  if (!Number.isInteger(qaPort) || qaPort <= 0 || qaPort > 65535) {
    throw new QaIdentityError(`QUE_QA_PORT is not a valid port: ${process.env.QUE_QA_PORT}`);
  }
  const baseUrl = (process.env.QUE_QA_BASE_URL || `http://127.0.0.1:${qaPort}`).replace(/\/$/, "");
  return {
    envFile,
    supabaseUrl,
    serviceRoleKey,
    publishableKey,
    projectId,
    qaPort,
    baseUrl,
    fileEnv,
  };
}

/** Static identity checks (no network). Throws QaIdentityError on any doubt. */
export function assertStagingIdentity(env: QaEnv): void {
  let url: URL;
  try {
    url = new URL(env.supabaseUrl);
  } catch {
    throw new QaIdentityError("SUPABASE_URL is not a parseable URL. Refusing to continue.");
  }
  const host = url.hostname;
  const isServerLocalStaging = host === "127.0.0.1" && url.port === "8011";
  const isPublicStaging = host === "staging-supabase.qubickle.com";
  if (!isServerLocalStaging && !isPublicStaging) {
    throw new QaIdentityError(
      `SUPABASE_URL host "${host}${url.port ? `:${url.port}` : ""}" is not the staging target ` +
        `(expected 127.0.0.1:8011 or staging-supabase.qubickle.com). Refusing to continue.`,
    );
  }
  if (/quebase/.test(host) || host === "que.qubickle.com" || host === "supabase.qubickle.com") {
    throw new QaIdentityError(`SUPABASE_URL host "${host}" names a non-staging stack. Refusing.`);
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
  // The staging stack is self-hosted: its keys carry iss=supabase and no
  // ref claim. When a ref claim IS present it must match the configured
  // project id; the project identity itself is pinned by name below and
  // by the live database probe (probeStagingDatabase).
  if (typeof payload.ref === "string" && payload.ref !== env.projectId) {
    throw new QaIdentityError(
      "SUPABASE_SERVICE_ROLE_KEY ref does not match SUPABASE_PROJECT_ID in the staging env file. Refusing.",
    );
  }
  if (env.projectId !== STAGING_PROJECT_NAME) {
    throw new QaIdentityError(
      `SUPABASE_PROJECT_ID "${env.projectId}" is not the staging project ("${STAGING_PROJECT_NAME}"). Refusing to continue.`,
    );
  }
  // Env-file mixup guard: if the production env file is readable, the
  // staging service key must not be the production service key.
  if (fs.existsSync(PRODUCTION_ENV_FILE)) {
    try {
      const prod = loadEnvFile(PRODUCTION_ENV_FILE);
      if (prod.SUPABASE_SERVICE_ROLE_KEY && prod.SUPABASE_SERVICE_ROLE_KEY === env.serviceRoleKey) {
        throw new QaIdentityError(
          "The staging env file carries the production service-role key. Refusing to continue.",
        );
      }
    } catch (err) {
      if (err instanceof QaIdentityError) throw err;
      // An unreadable production file is not fatal: the host pin, the
      // project-name pin and the live probe already bind the target.
    }
  }
}

export function adminClient(env: QaEnv): SupabaseClient {
  return createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

/**
 * Live identity probe: the staging database carries the seeded tenants and
 * the disposable-tenant population of the staging programme; production
 * carries a single empty company shell. Fail closed on anything else.
 */
export async function probeStagingDatabase(env: QaEnv): Promise<{ companyCount: number }> {
  const sb = adminClient(env);
  const { data, error } = await sb.from("companies").select("slug");
  if (error) {
    throw new QaIdentityError(`Staging identity probe failed: ${error.message}`);
  }
  const slugs = new Set((data ?? []).map((r) => r.slug as string));
  if (!slugs.has("acme-studio") || !slugs.has("beam-co")) {
    throw new QaIdentityError(
      "Staging identity probe failed: the seeded staging tenants (acme-studio, beam-co) were not found. Refusing to continue.",
    );
  }
  if ((data ?? []).length < 3) {
    throw new QaIdentityError(
      "Staging identity probe failed: company population is too small to be the staging database. Refusing to continue.",
    );
  }
  return { companyCount: (data ?? []).length };
}
