import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnvironment } from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredPublicValues = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_PROJECT_ID",
];

// The verifier runs before Vite and can prove configuration exists, but shell
// process boundaries otherwise discard values it loaded from a local .env.
// Populate only browser-public values for this controlled local build. CI and
// Docker remain fail-closed because absent values are rejected by the verifier.
if (existsSync(path.join(root, ".env"))) {
  const { parsed } = loadEnvironment({
    path: path.join(root, ".env"),
    processEnv: {},
    quiet: true,
  });
  // Explicit environment wins over .env defaults (owner decision 2026-11-19,
  // Option A): a caller that sets VITE_* (e.g. the staging build) must not
  // have its values overwritten by the tracked production .env.
  for (const name of requiredPublicValues) {
    const value = parsed?.[name]?.trim();
    if (value && !process.env[name]?.trim()) process.env[name] = value;
  }
}

// Staging isolation guard (owner decision 2026-11-19, Option A): a staging
// build must never resolve to the production Supabase host. The check is on
// the exact hostname, so staging-supabase.qubickle.com (a different host)
// passes and only the bare production host fails.
const buildTarget = process.env.QUE_BUILD_TARGET?.trim() || "production";
if (buildTarget === "staging") {
  let host = "";
  try {
    host = new URL(process.env.VITE_SUPABASE_URL?.trim() || "").hostname;
  } catch {
    // Missing/invalid URL is reported by the verifier below.
  }
  if (host === "supabase.qubickle.com") {
    console.error(
      "[build-production] Refusing staging build: VITE_SUPABASE_URL resolves to the production Supabase host (supabase.qubickle.com). Staging must use staging-supabase.qubickle.com.",
    );
    process.exit(1);
  }
}

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, [path.join(root, "scripts", "verify-production-build-env.mjs")]);
run(process.execPath, [path.join(root, "node_modules", "vite", "bin", "vite.js"), "build"], {
  NITRO_PRESET: "node-server",
  RUNTIME: "node",
});
run(process.execPath, [path.join(root, "scripts", "verify-production-client-env.mjs")]);
