import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDirectory = path.join(root, ".output", "public", "assets");
const requiredPublicValues = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];

const assets = readdirSync(assetsDirectory)
  .filter((name) => name.endsWith(".js"))
  .map((name) => readFileSync(path.join(assetsDirectory, name), "utf8"));

for (const name of requiredPublicValues) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`[verify-production-client-env] Missing ${name} after build configuration.`);
    process.exit(1);
  }
  if (!assets.some((asset) => asset.includes(value))) {
    console.error(
      `[verify-production-client-env] ${name} was not embedded in a browser asset; refusing the artifact.`,
    );
    process.exit(1);
  }
}

console.log("[verify-production-client-env] verified browser Supabase configuration is embedded.");
