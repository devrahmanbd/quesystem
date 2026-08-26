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
  for (const name of requiredPublicValues) {
    const value = parsed?.[name]?.trim();
    if (value) process.env[name] = value;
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
