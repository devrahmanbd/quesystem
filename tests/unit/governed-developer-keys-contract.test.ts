import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  classifyGovernedDeveloperKeyError,
  GovernedDeveloperKeySchema,
  GovernedDeveloperKeyStatusSchema,
  GOVERNED_DEVELOPER_KEY_DISABLED_MESSAGE,
} from "../../src/lib/governed-developer-keys";

const repositoryRoot = resolve(__dirname, "../..");
const source = (relativePath: string) =>
  readFileSync(resolve(repositoryRoot, relativePath), "utf8");

const migration = source("supabase/migrations/20260827150000_governed_developer_key_lifecycle.sql");
const capabilityRegistry = source("src/lib/capability-registry.ts");
const legacyKeyHelper = source("src/lib/api-keys.server.ts");
const legacyAuth = source("src/lib/api-v1-auth.server.ts");
const governedKeyFunctions = source("src/lib/governed-developer-keys.functions.ts");
const webhookCron = source("src/routes/api/public/cron.webhooks.ts");
const developerConsole = source("src/routes/_authenticated/dashboard.developers.tsx");
const retiredDeveloperConsole = source("src/routes/_authenticated/account.developers.tsx");
const retiredRouteFiles = [
  "src/routes/api/v1/availability.ts",
  "src/routes/api/v1/bookings.ts",
  "src/routes/api/v1/bookings/$id.ts",
  "src/routes/api/v1/customers.ts",
  "src/routes/api/v1/event-types.ts",
  "src/routes/api/v1/event-types.$id.ts",
  "src/routes/api/v1/me.ts",
  "src/routes/api/v1/schedules.ts",
  "src/routes/api/v1/schedules.$id.ts",
  "src/routes/api/v1/webhooks.ts",
].map(source);

describe("Phase 8 governed developer keys", () => {
  it("keeps the operator contract closed, redacted, test-only, and disabled", () => {
    expect(GovernedDeveloperKeyStatusSchema.options).toEqual(["issuance_disabled", "revoked"]);
    expect(
      GovernedDeveloperKeySchema.parse({
        id: "f427c0d4-7f66-4e49-8f9a-859a7f9a8fcd",
        company_id: "8df1f4f5-af4b-43f7-9203-ecc8c9e022e5",
        label: "Local integration review",
        key_prefix: "que_dev_",
        environment: "test",
        status: "issuance_disabled",
        reason_code: "public_api_not_enabled",
        operation_version: 1,
        created_at: "2026-08-27T08:00:00.000Z",
        revoked_at: null,
        secret: "que_dev_this_must_not_be_in_the_persisted_operator_model_12345",
        key_digest: "a".repeat(64),
      }),
    ).toEqual({
      id: "f427c0d4-7f66-4e49-8f9a-859a7f9a8fcd",
      company_id: "8df1f4f5-af4b-43f7-9203-ecc8c9e022e5",
      label: "Local integration review",
      key_prefix: "que_dev_",
      environment: "test",
      status: "issuance_disabled",
      reason_code: "public_api_not_enabled",
      operation_version: 1,
      created_at: "2026-08-27T08:00:00.000Z",
      revoked_at: null,
    });
    expect(GOVERNED_DEVELOPER_KEY_DISABLED_MESSAGE).toContain("cannot authenticate");
    expect(classifyGovernedDeveloperKeyError({ code: "42501" })).toBe("forbidden");
  });

  it("makes issuance and revocation database-governed while protecting immutable lifecycle evidence", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.governed_developer_keys");
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.governed_developer_key_events");
    expect(migration).toContain("key_digest text NOT NULL UNIQUE");
    expect(migration).toContain("status text NOT NULL DEFAULT 'issuance_disabled'");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.issue_governed_developer_key(");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.revoke_governed_developer_key(");
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.list_governed_developer_keys(_company_id uuid)",
    );
    expect(migration).toContain("governed_developer_keys_immutable");
    expect(migration).toContain("governed_developer_key_events_immutable");
    expect(migration).toContain("governed_developer_key_stale_revoke");
    expect(migration).toContain("has_permission(auth.uid(), 'developer_keys.manage', _company_id)");
    expect(migration).toContain("REVOKE ALL ON public.governed_developer_keys");
    expect(migration).toContain("REVOKE ALL ON public.governed_developer_key_events");
    expect(migration).toContain(
      "GRANT EXECUTE ON FUNCTION public.list_governed_developer_keys(uuid) TO authenticated",
    );
    expect(migration).toContain("REVOKE ALL ON public.api_keys");
    expect(migration).toContain("UPDATE public.api_keys\nSET status = 'revoked'");
    expect(governedKeyFunctions).toContain('rpc("list_governed_developer_keys"');
    expect(governedKeyFunctions).not.toContain('.from("governed_developer_keys")');
  });

  it("retires legacy external developer-platform routes before authentication or work", () => {
    expect(capabilityRegistry).toContain('"developer_keys.manage"');
    expect(capabilityRegistry).toContain('prefix: "/dashboard/developers"');
    expect(legacyKeyHelper).toContain("legacyDeveloperPlatformError");
    expect(legacyAuth).toContain("Developer API authentication is retired");
    expect(webhookCron).toContain("retiredDeveloperPlatformResponse");
    for (const route of retiredRouteFiles) {
      expect(route).toContain("retiredDeveloperPlatformResponse");
      expect(route).not.toContain("supabase");
      expect(route).not.toContain("fetch(");
    }
  });

  it("keeps the canonical console honest about disabled access and retires the personal legacy surface", () => {
    expect(developerConsole).toContain("Lifecycle evidence, not API access");
    expect(developerConsole).toContain("Every credential is created in");
    expect(developerConsole).toContain("No developer access is assumed.");
    expect(developerConsole).toContain("Record disabled credential");
    expect(developerConsole).not.toMatch(/developerKey\.(key_digest|secret|raw|scope|webhook)/);
    expect(retiredDeveloperConsole).toContain("Legacy API-key settings are retired");
    expect(retiredDeveloperConsole).toContain('to="/dashboard/developers"');
    expect(retiredDeveloperConsole).not.toMatch(/useServerFn|useMutation|createServerFn/);
  });
});
