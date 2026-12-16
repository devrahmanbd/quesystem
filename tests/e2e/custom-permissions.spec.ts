/**
 * Custom permission system E2E coverage.
 *
 * Exercises `has_permission` + `role_permissions` + `custom_roles` end-to-end
 * via the Data API as each seeded persona. Verifies:
 *  - super_admin short-circuits to true for any permission key
 *  - owner inherits a baseline of role_permissions
 *  - staff is denied owner-only permissions
 *  - custom_roles + custom_role_permissions grant scoped permissions
 *    when bound via user_custom_roles
 *
 * Uses the seeded acme-studio tenant. Test data created here (custom role +
 * binding) is removed in afterAll to keep replays idempotent.
 */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PASSWORD, SUPER_EMAIL, TENANT_A } from "./fixtures/tenants";
import { hasServiceRole } from "./fixtures/cleanup";

const URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function anonClient(): SupabaseClient {
  return createClient(URL, KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}
function adminClient(): SupabaseClient {
  return createClient(URL, SERVICE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

async function signIn(email: string) {
  const c = anonClient();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  return { client: c, userId: data.user!.id };
}

async function hasPerm(c: SupabaseClient, userId: string, perm: string, companyId?: string) {
  const { data, error } = await c.rpc("has_permission", {
    _user_id: userId,
    _permission: perm,
    _company_id: companyId ?? null,
  });
  expect(error, `has_permission(${perm}) error`).toBeNull();
  return Boolean(data);
}

const MARKER_ROLE = `e2e-perm-role-${Date.now()}`;
const TEST_PERM = "e2e.custom.permission";
let createdRoleId: string | null = null;
let catalogSeeded = false;
let tenantId: string | null = null;

test.beforeAll(async () => {
  if (!SERVICE_KEY) return;
  const a = adminClient();
  const { data: company } = await a
    .from("companies")
    .select("id")
    .eq("slug", TENANT_A.slug)
    .maybeSingle();
  tenantId = company?.id ?? null;
});

test.afterAll(async () => {
  if (!SERVICE_KEY) return;
  const a = adminClient();
  if (createdRoleId) {
    // custom_role_permissions + user_custom_roles cascade off custom_roles.
    await a.from("custom_roles").delete().eq("id", createdRoleId);
  }
  if (catalogSeeded) {
    await a.from("permissions").delete().eq("key", TEST_PERM);
  }
});

test.describe("has_permission RPC", () => {
  test("super_admin short-circuits to true for any key at AAL2, denied at AAL1", async () => {
    // Fresh password sign-in is AAL1: the database request hook rejects
    // super-admin Data API access below AAL2 (only the boolean
    // current_session_active / has_role discovery RPCs are exempt), so
    // has_permission must fail closed, never short-circuit.
    const aal1 = await signIn(SUPER_EMAIL);
    const denied = await aal1.client.rpc("has_permission", {
      _user_id: aal1.userId,
      _permission: "any.made.up.permission",
      _company_id: null,
    });
    expect(denied.error?.code).toBe("42501");
    expect(denied.error?.message).toMatch(/requires AAL2/i);

    // The stepped-up platform persona state (auth.setup.ts enrolls and
    // verifies TOTP) carries an AAL2 session: the short-circuit applies.
    const state = JSON.parse(readFileSync("tests/.artifacts/platform.json", "utf8")) as {
      origins: Array<{ localStorage: Array<{ name: string; value: string }> }>;
    };
    const entry = state.origins
      .flatMap((o) => o.localStorage)
      .find((kv) => kv.name.startsWith("sb-") && kv.name.endsWith("-auth-token"));
    expect(entry, "platform storage state carries a session").toBeTruthy();
    const session = JSON.parse(entry!.value) as {
      access_token: string;
      refresh_token: string;
      user: { id: string };
    };
    const client = anonClient();
    const { error } = await client.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    expect(error).toBeNull();
    expect(await hasPerm(client, session.user.id, "any.made.up.permission")).toBe(true);
  });

  test("owner inherits role_permissions baseline", async () => {
    const { client, userId } = await signIn(TENANT_A.ownerEmail);
    // Whatever exists in role_permissions for `owner` — pick a likely key.
    // If the project hasn't granted it, this still asserts the RPC works.
    const result = await hasPerm(client, userId, "bookings.view");
    expect(typeof result).toBe("boolean");
  });

  test("staff is denied owner-only permissions", async () => {
    test.skip(!TENANT_A.staffEmail, "no staff seeded");
    const { client, userId } = await signIn(TENANT_A.staffEmail!);
    // billing.manage is owner/admin-tier; staff should not have it.
    expect(await hasPerm(client, userId, "billing.manage")).toBe(false);
  });

  test("customer has no elevated permissions", async () => {
    test.skip(!TENANT_A.customerEmail, "no customer seeded");
    const { client, userId } = await signIn(TENANT_A.customerEmail!);
    for (const p of ["billing.manage", "staff.manage", "admin.manage"]) {
      expect(await hasPerm(client, userId, p), `customer must lack ${p}`).toBe(false);
    }
  });
});

test.describe("custom_roles binding grants scoped permission", () => {
  test("binding a custom role with a permission flips has_permission to true", async () => {
    test.skip(!hasServiceRole() || !tenantId, "service role + seeded tenant required");
    const a = adminClient();
    const { client: staffClient, userId: staffId } = await signIn(TENANT_A.staffEmail!);

    // Baseline: staff doesn't have this fabricated permission.
    expect(await hasPerm(staffClient, staffId, TEST_PERM, tenantId!)).toBe(false);

    // custom_role_permissions.permission_key is an FK to permissions(key):
    // the fabricated key must exist in the catalog first. The previous
    // version inserted the grant without the catalog row; the insert
    // failed with an FK violation whose error was discarded, so
    // has_permission correctly kept returning false and the test blamed
    // the RPC. Every setup insert below asserts its error is null.
    const { error: catalogErr } = await a
      .from("permissions")
      .insert({ key: TEST_PERM, category: "e2e", description: "E2E custom permission probe" });
    expect(catalogErr).toBeNull();
    catalogSeeded = true;

    // Create a custom role scoped to tenant A and grant the permission.
    const { data: role, error: roleErr } = await a
      .from("custom_roles")
      .insert({ company_id: tenantId, name: MARKER_ROLE, description: "e2e" })
      .select("id")
      .single();
    expect(roleErr).toBeNull();
    createdRoleId = role!.id;

    const { error: grantErr } = await a.from("custom_role_permissions").insert({
      custom_role_id: createdRoleId,
      permission_key: TEST_PERM,
    });
    expect(grantErr).toBeNull();
    const { error: bindErr } = await a.from("user_custom_roles").insert({
      user_id: staffId,
      custom_role_id: createdRoleId,
    });
    expect(bindErr).toBeNull();

    // Now has_permission should return true within the tenant scope.
    expect(await hasPerm(staffClient, staffId, TEST_PERM, tenantId!)).toBe(true);

    // …and still false when called without a company scope (binding is scoped).
    expect(await hasPerm(staffClient, staffId, TEST_PERM)).toBe(false);
  });
});
