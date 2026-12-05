import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnvironment } from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// This launcher is for isolated, non-production browser certification only.
// Production keeps using `start:node` and must receive runtime configuration
// from its deployment environment. The explicit opt-in prevents accidental
// reliance on a local file in a real host process.
if (process.env.QUE_LOAD_LOCAL_ENV !== "1") {
  console.error(
    "[start-node-certification] Set QUE_LOAD_LOCAL_ENV=1 for isolated local certification.",
  );
  process.exit(1);
}

const environmentFile = path.join(root, ".env");
if (!existsSync(environmentFile)) {
  console.error(
    "[start-node-certification] Missing local .env required for isolated certification.",
  );
  process.exit(1);
}

loadEnvironment({ path: environmentFile, override: true, quiet: true });

// Several existing server-only public-query helpers use the deployment names,
// while the committed local template provides their browser-public VITE_* pair.
// Map only safe endpoint metadata for this opt-in local runner; a production
// deployment still supplies its own server environment and never reads .env.
if (!process.env.SUPABASE_URL && process.env.VITE_SUPABASE_URL) {
  process.env.SUPABASE_URL = process.env.VITE_SUPABASE_URL;
}
if (!process.env.SUPABASE_PUBLISHABLE_KEY && process.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  process.env.SUPABASE_PUBLISHABLE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
}
await import(path.join(root, ".output", "server", "index.mjs"));
