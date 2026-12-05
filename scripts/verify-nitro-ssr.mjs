/**
 * Prevent a fresh build from shipping the known Rolldown/Nitro SSR circular
 * import. Generated chunk names vary, so the assertion is content-based.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const outputRoot = resolve(".output/server");
const ssrRoot = resolve(outputRoot, "_ssr");
const entry = resolve(outputRoot, "index.mjs");

function fail(message) {
  console.error(`[verify-nitro-ssr] ${message}`);
  process.exit(1);
}

if (!existsSync(entry)) fail("Missing .output/server/index.mjs");
if (!existsSync(ssrRoot)) fail("Missing .output/server/_ssr");

const chunks = readdirSync(ssrRoot)
  .filter((name) => /^server-.*\.mjs$/.test(name))
  .map((name) => ({ name, source: readFileSync(resolve(ssrRoot, name), "utf8") }));

if (chunks.length === 0) fail("No generated server SSR chunks were found");

const unresolved = chunks.filter(({ source }) =>
  /import\s*\{[^}]*\ba\s+as\s+createMiddleware\b[^}]*\}\s*from\s*["']\.\/server-[^"']+\.mjs["'];/.test(
    source,
  ),
);

if (unresolved.length > 0) {
  fail(
    `Unresolved SSR circular-import pattern in ${unresolved.map(({ name }) => name).join(", ")}`,
  );
}

console.log(`[verify-nitro-ssr] verified ${chunks.length} SSR chunks and ${entry}`);
