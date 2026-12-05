import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";

export const requiredPublicBuildVariables = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_PROJECT_ID",
];

export function loadPublicBuildEnvironment(root, env = process.env) {
  const configured = env.QUE_BUILD_ENV_FILE?.trim();
  const systemFile = "/etc/que-build.env";
  const file = configured
    ? resolve(root, configured)
    : existsSync(systemFile)
      ? systemFile
      : resolve(root, ".env");
  if (!configured && !existsSync(file)) return;
  let parsed;
  try {
    parsed = parse(readFileSync(file));
  } catch {
    throw new Error("Unable to read the selected build environment file.");
  }
  for (const name of requiredPublicBuildVariables) {
    if (!env[name]?.trim() && parsed[name]?.trim()) env[name] = parsed[name].trim();
  }
}
