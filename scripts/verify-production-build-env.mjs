/**
 * Production build configuration gate.
 *
 * Vite embeds VITE_* values into browser assets during `vite build`; providing
 * them only when the container starts leaves client-side Supabase initialization
 * permanently blank. Fail before output generation so an invalid image cannot
 * pass Docker build and later surface as browser console errors.
 */
import { existsSync } from "node:fs";
import { config as loadEnvironment } from "dotenv";

const required = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_PROJECT_ID",
];

// Vite reads .env during its own build phase, but this guard intentionally runs
// first. Load a local developer/certification file here so the same required
// public values are validated in both phases. Docker and CI remain fail-closed:
// they must provide the values as build arguments or environment variables when
// no local file exists.
if (existsSync(".env")) {
  const { parsed } = loadEnvironment({ path: ".env", processEnv: {}, quiet: true });
  // Explicit environment wins over .env defaults (owner decision 2026-11-19,
  // Option A) - see scripts/build-production.mjs.
  for (const name of required) {
    const value = parsed?.[name]?.trim();
    if (value && !process.env[name]?.trim()) process.env[name] = value;
  }
}

const missing = required.filter((name) => !process.env[name]?.trim());

if (missing.length > 0) {
  console.error(
    `[verify-production-build-env] Refusing production build: missing ${missing.join(", ")}. ` +
      "Supply these as Docker build arguments (or Compose build.args), or through a local .env for controlled certification, because Vite embeds them into browser assets.",
  );
  process.exit(1);
}

console.info(`[verify-production-build-env] verified ${required.length} required VITE_* build variables`);
