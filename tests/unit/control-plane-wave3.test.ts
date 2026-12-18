import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assertNotProtectedTarget,
  deriveOverviewAlerts,
  isMissingSchemaError,
  measureSection,
  normalizeSubscription,
  projectAuthUser,
  quotaPressure,
  tenantDirectoryInput,
  userDirectoryInput,
} from "@/lib/control-plane/wave3-shared";
import { ROOT_TABS } from "@/components/admin/root-nav";

/**
 * Wave 3: Overview / Tenants / Users. Pure-contract tests for the
 * honest-state machinery plus source pins for the boundary wiring that
 * unit mocks cannot observe (middleware + assertSuperAdmin + audit).
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("honest unavailable states", () => {
  it("classifies missing table/RPC errors as unapplied-migration", () => {
    expect(isMissingSchemaError({ code: "42P01", message: "relation does not exist" })).toBe(true);
    expect(isMissingSchemaError({ code: "PGRST202", message: "Could not find the function" })).toBe(
      true,
    );
    expect(isMissingSchemaError({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isMissingSchemaError(null)).toBe(false);
  });

  it("measureSection never fabricates: failure is unavailable with reason", async () => {
    const ok = await measureSection("X", async () => 3);
    expect(ok).toEqual({ state: "healthy", data: 3 });
    const bad = await measureSection("Overrides", async () => {
      throw { code: "42P01", message: "relation tenant_entitlement_overrides does not exist" };
    });
    expect(bad.state).toBe("unavailable");
    expect(bad.data).toBeNull();
    expect(bad.detail).toContain("migration not applied");
  });
});

describe("tenant plan-cell bug", () => {
  it("normalizeSubscription accepts object, array, and null embeds", () => {
    const sub = { plan_id: "p1" };
    expect(normalizeSubscription(sub)).toBe(sub);
    expect(normalizeSubscription([sub])).toBe(sub);
    expect(normalizeSubscription([])).toBeNull();
    expect(normalizeSubscription(null)).toBeNull();
    expect(normalizeSubscription(undefined)).toBeNull();
  });

  it("directory input validates pagination, filters, plan id", () => {
    expect(tenantDirectoryInput.parse({}).pageSize).toBe(25);
    expect(() => tenantDirectoryInput.parse({ pageSize: 101 })).toThrow();
    expect(() => tenantDirectoryInput.parse({ status: "bogus" })).toThrow();
    expect(() => tenantDirectoryInput.parse({ planId: "not-a-uuid" })).toThrow();
    expect(userDirectoryInput.parse({ role: "manager" }).role).toBe("manager");
    expect(() => userDirectoryInput.parse({ role: "root" })).toThrow();
  });
});

describe("overview alerts + quotas derive only from measured values", () => {
  it("null (unavailable) inputs produce no numeric alerts", () => {
    const alerts = deriveOverviewAlerts({
      errors24h: null,
      securityCritical7d: null,
      suspendedTenants: null,
      pastDueSubscriptions: null,
      supportOpen: null,
      emailFailures24h: null,
      latestBackupAgeHours: null,
      backupState: "healthy",
      pendingInvitations: null,
    });
    expect(alerts).toEqual([]);
  });
  it("measured problems alert with module links; stale backup warns", () => {
    const alerts = deriveOverviewAlerts({
      errors24h: 2,
      securityCritical7d: 1,
      suspendedTenants: 0,
      pastDueSubscriptions: 3,
      supportOpen: 0,
      emailFailures24h: 0,
      latestBackupAgeHours: 72,
      backupState: "stale",
      pendingInvitations: 0,
    });
    expect(alerts.map((a) => a.severity)).toEqual(["critical", "warning", "warning", "warning"]);
    expect(alerts[0].tab).toBe("observability");
  });
  it("quotaPressure ignores uncapped tenants", () => {
    expect(
      quotaPressure([
        { used: 10, cap: 10 },
        { used: 8, cap: 10 },
        { used: 99, cap: null },
        { used: 1, cap: 10 },
      ]),
    ).toEqual({ measured: 3, atOrOverCap: 1, nearCap: 1 });
  });
});

describe("user projection + super-admin protection", () => {
  it("projects only safe fields; MFA unknown stays null", () => {
    const u = projectAuthUser({
      id: "u1",
      email: "a@example.com",
      email_confirmed_at: "2026-01-01T00:00:00Z",
      user_metadata: { display_name: "A" },
    } as never);
    expect(u.displayName).toBe("A");
    expect(u.mfaFactorCount).toBeNull();
    expect(u.suspended).toBe(false);
    expect(Object.keys(u)).not.toContain("encrypted_password");
  });
  it("refuses self and allowlisted super-admin targets", () => {
    expect(() =>
      assertNotProtectedTarget({
        actorId: "a",
        targetId: "a",
        targetIsAllowlistedSuperAdmin: false,
        action: "suspend",
      }),
    ).toThrow();
    expect(() =>
      assertNotProtectedTarget({
        actorId: "a",
        targetId: "b",
        targetIsAllowlistedSuperAdmin: true,
        action: "suspend",
      }),
    ).toThrow();
    expect(() =>
      assertNotProtectedTarget({
        actorId: "a",
        targetId: "b",
        targetIsAllowlistedSuperAdmin: false,
        action: "suspend",
      }),
    ).not.toThrow();
  });
});

describe("wave 3 wiring pins", () => {
  const modules: Record<string, string[]> = {
    "src/lib/control-overview.functions.ts": ["getControlOverview"],
    "src/lib/control-tenants.functions.ts": [
      "listTenantsDirectory",
      "getTenantDetail",
      "adminSetTenantSuspension",
      "adminSetTenantPlan",
      "adminUpdateTenantInfo",
      "adminGrantEntitlementOverride",
      "adminRevokeEntitlementOverride",
      "adminUpsertTenantOnboarding",
    ],
    "src/lib/control-users.functions.ts": [
      "listUsersDirectory",
      "getUserDetail",
      "adminInviteOrCreateUser",
      "adminUpdateUserProfile",
      "adminAddMembership",
      "adminChangeMembershipRole",
      "adminRemoveMembership",
      "adminSetUserSuspended",
      "adminStartUserErasure",
    ],
  };
  it("every wave-3 server fn is AAL2-gated and asserts super admin", () => {
    for (const [file, names] of Object.entries(modules)) {
      const src = read(file);
      for (const name of names) {
        const start = src.indexOf(`export const ${name} = createServerFn`);
        expect(start, `${file}:${name}`).toBeGreaterThanOrEqual(0);
        const slice = src.slice(start, start + 300);
        expect(slice, name).toContain("requireAal2");
      }
      expect(src).toContain("requireAal2");
      expect(src.match(/assertSuperAdmin\(context\)/g)?.length).toBe(names.length);
    }
  });
  it("mutations audit fail-closed; suspension/plan use atomic RPCs with honest fallback", () => {
    const tenants = read("src/lib/control-tenants.functions.ts");
    expect(tenants).toContain('admin_set_tenant_suspension');
    expect(tenants).toContain('admin_set_tenant_plan');
    expect(tenants).toContain("legacy-fallback");
    expect(tenants).toContain("recordAdminAudit");
    const users = read("src/lib/control-users.functions.ts");
    expect(users.match(/recordAdminAudit\(db/g)?.length).toBeGreaterThanOrEqual(7);
    expect(users).toContain("revokeUserSessionsAsAdmin");
    expect(users).toContain("createErasureRequest");
    // No super_admin grant path on this surface.
    expect(users).not.toMatch(/user_roles"\)\.insert/);
    expect(users).not.toContain("deleteUser");
  });
  it("nav registry carries overview/tenants/users as real modules", () => {
    const ids = ROOT_TABS.map((t) => t.id);
    expect(ids.slice(0, 3)).toEqual(["overview", "tenants", "users"]);
    const root = read("src/routes/_authenticated/root.tsx");
    for (const id of ["overview", "tenants", "users"]) expect(root).toContain(`tab === "${id}"`);
  });
  it("wave-3 migration is additive, justified, audited, RLS-gated", () => {
    const sql = read(
      "supabase/migrations/20261219070000_control_plane_tenant_overrides_onboarding.sql",
    );
    expect(sql).toContain("tenant_entitlement_overrides");
    expect(sql).toContain("tenant_onboarding_records");
    expect(sql).toContain("control_plane_assert_super_admin()");
    expect(sql).toContain("justification is required");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).not.toMatch(/DROP TABLE|DELETE FROM/);
  });
  it("panels distinguish unavailable and confirm consequential actions", () => {
    expect(read("src/components/admin/overview-panel.tsx")).toContain("unavailable");
    expect(read("src/components/admin/tenants-panel.tsx")).toContain("alertdialog");
    expect(read("src/components/admin/users-panel.tsx")).toContain("alertdialog");
    expect(read("src/components/admin/users-panel.tsx")).toContain("adminRevokeUserSessions");
  });
});
