/**
 * Staging build entry point (owner decision 2026-11-19, Option A).
 *
 * The staging app must never authenticate against production. The old
 * defect: scripts/build-production.mjs overwrote shell VITE_* values from
 * the tracked production .env, so every staging build baked the production
 * Supabase URL and the staging app posted sign-ins to production.
 *
 * This entry point sets the browser-facing values explicitly and hands off
 * to the production build pipeline, which now respects explicit environment
 * (env-wins) and fails a staging build that resolves to production
 * (QUE_BUILD_TARGET=staging guard in build-production.mjs).
 *
 * Value sources (read by NAME from the staging EnvironmentFile; values are
 * never printed):
 *   VITE_SUPABASE_URL             constant public staging hostname below.
 *                                 SUPABASE_URL in the staging env file is
 *                                 the server-local Kong address
 *                                 (127.0.0.1:8011) and must NEVER be used
 *                                 as the browser URL.
 *   VITE_SUPABASE_PUBLISHABLE_KEY <- SUPABASE_PUBLISHABLE_KEY (legacy anon
 *                                 value; PostgREST rejects sb_publishable_
 *                                 keys, PGRST301).
 *   VITE_SUPABASE_PROJECT_ID      <- SUPABASE_PROJECT_ID.
 *
 * The env file path is configurable via QUE_STAGING_ENV_FILE and defaults
 * to the staging service EnvironmentFile on the server.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnvironment } from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stagingEnvFile = process.env.QUE_STAGING_ENV_FILE || "/etc/que-staging.env";
const STAGING_PUBLIC_URL = "https://staging-supabase.qubickle.com";

if (!existsSync(stagingEnvFile)) {
  console.error(
    `[build-staging] Staging env file not found: ${stagingEnvFile}. Set QUE_STAGING_ENV_FILE to the staging EnvironmentFile.`,
  );
  process.exit(1);
}

const { parsed } = loadEnvironment({ path: stagingEnvFile, processEnv: {}, quiet: true });
const publishableKey = parsed?.SUPABASE_PUBLISHABLE_KEY?.trim();
const projectId = parsed?.SUPABASE_PROJECT_ID?.trim();
if (!publishableKey || !projectId) {
  console.error(
    "[build-staging] Staging env file is missing SUPABASE_PUBLISHABLE_KEY or SUPABASE_PROJECT_ID; refusing the build.",
  );
  process.exit(1);
}

process.env.VITE_SUPABASE_URL = STAGING_PUBLIC_URL;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = publishableKey;
process.env.VITE_SUPABASE_PROJECT_ID = projectId;
process.env.QUE_BUILD_TARGET = "staging";

// Hand off to the production build pipeline in-process so the values above
// survive into the verifier, Vite, and the client-env check.
await import("./build-production.mjs");
