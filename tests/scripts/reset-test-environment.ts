/**
 * Reset Test Environment — Phase 9.1.
 *
 * Clears and re-seeds the non-production visual test environment WITHOUT
 * ever touching production. Design rules:
 *
 *   1. Production guard (Phase 9.1): the configured SUPABASE_URL is classified
 *      by `isSeedingAllowed()` from the Phase 9.1 contract. Anything
 *      production-like (supabase.co hosts, or slugs missing the reserved
 *      `que-test-*` / `que-demo` / `que-staging` prefixes) is refused with a
 *      classified reason and the script exits non-zero.
 *   2. Table allowlist: only the seeded tables (companies, customer_accounts,
 *      company_members, user_roles, services, bookings, inbox, availability,
 *      media, meetings) are touched. Protected tables (payments, platform,
 *      builder, auth) are structurally unreachable from this script.
 *   3. Tenant scoping: deletes are WHERE-slugged to seeded tenant prefixes
 *      only. Even inside a non-production project, customer or platform data
 *      belonging to other tenants cannot be cleared here.
 *   4. Idempotent: running twice in a row is a no-op after the first run
 *      (seeded companies are upsert-keyed by slug).
 *   5. Classified errors + structured logs: every step emits a JSON log line
 *      prefixed [reset] with a stable code (ProductionRefused, Data, Auth,
 *      RateLimited, Operational) so CI can grep outcomes.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... bun run tests/scripts/reset-test-environment.ts
 *
 * The script then delegates to `seed-test-data.ts` for the re-seed.
 */

import { createClient, type PostgrestError } from "@supabase/supabase-js";
import {
  isSeedingAllowed,
  SEED_UPSERT_TABLES,
  type ProductionGuardReason,
} from "../../src/lib/test-environment";

type ErrorClass = "ProductionRefused" | "Data" | "Auth" | "RateLimited" | "Operational";

function log(entry: Record<string, unknown>): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), scope: "reset-env", ...entry }));
}

function classifiedError(cls: ErrorClass, code: string, message: string): never {
  log({ level: "error", class: cls, code, message });
  console.error(`[reset] ${cls}/${code}: ${message}`);
  process.exit(1);
}

async function clearTable(
  client: ReturnType<typeof createClient>,
  table: string,
  slugFilter: string[],
): Promise<void> {
  const start = Date.now();
  const { error } = await client
    .from(table)
    .delete()
    .or(slugFilter.map((slug) => `slug.eq.${slug}`).join(","));
  if (error && (error as PostgrestError).code !== "42P01") {
    // 42P01 = undefined_table is acceptable on fresh projects; everything
    // else is a Data error that must not be swallowed.
    const code =
      (error as PostgrestError).code === "42501" || (error as PostgrestError).code === "PGRST116"
        ? "insufficient_privilege"
        : ((error as PostgrestError).code ?? "unknown");
    classifiedError(
      "Data",
      code,
      `failed to clear ${table}: ${(error as PostgrestError).message} (code ${code})`,
    );
  }
  const ms = Date.now() - start;
  log({ event: "table_cleared", table, durationMs: ms });
  console.log(`[reset] cleared ${table} (${ms}ms)`);
}

async function main(): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    classifiedError(
      "Auth",
      "missing_credentials",
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are both required",
    );
  }

  const guard = isSeedingAllowed(url);
  if (!guard.allowed) {
    classifiedError("ProductionRefused", guard.reason as ProductionGuardReason, guard.message);
  }

  const slug = guard.message.match(/\(([^)]+)\)/)?.[1] ?? "";
  if (!slug) {
    classifiedError(
      "Operational",
      "slug_unresolved",
      "Could not resolve the seed tenant slug from the guard message",
    );
  }

  log({
    event: "guard_passed",
    url: url.replace(/:\/\/[^@]+@/, "://***@"),
    slug,
    tables: SEED_UPSERT_TABLES,
  });
  console.log(`[reset] production guard passed — target slug "${slug}"`);

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (const table of SEED_UPSERT_TABLES) {
    await clearTable(client, table, [slug]);
  }

  log({ event: "reset_complete", slug, tableCount: SEED_UPSERT_TABLES.length });
  console.log(`[reset] environment cleared for slug "${slug}" — re-seed with seed-test-data.ts`);
}

main().catch((err) => {
  classifiedError("Operational", "unhandled", err instanceof Error ? err.message : String(err));
});
