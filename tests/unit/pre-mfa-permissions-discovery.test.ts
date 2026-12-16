import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { capabilityRequirementForPath, routePolicyForPath } from "@/lib/capability-registry";

/**
 * Pre-MFA super-admin discovery pins (PR #63 gated-E2E failure, run
 * 49768555493). The database request hook rejects every super-admin Data
 * API request at AAL1 except the boolean current_session_active /
 * has_role RPCs. getMyPermissions previously read user_roles through the
 * user JWT, so an AAL1 super admin's permission envelope always failed,
 * the route guard rendered "Workspace permissions unavailable", and the
 * authenticator enrollment page — itself capability-gated — was
 * unreachable: AAL2 was required to reach the page that grants AAL2.
 * These pins keep the enrollment path reachable at AAL1 without
 * disclosing any permission data before step-up.
 */
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("pre-MFA super-admin discovery", () => {
  it("authenticator enrollment is an authenticated entry route, not capability-gated", () => {
    expect(routePolicyForPath("/dashboard/security")?.kind).toBe("entry");
    expect(capabilityRequirementForPath("/dashboard/security")).toBeNull();
  });

  it("getMyPermissions resolves AAL1 super admins via the exempt has_role boolean only", () => {
    const src = read("src/lib/permissions.functions.ts");
    const start = src.indexOf("export const getMyPermissions");
    const end = src.indexOf("export const listRolePermissions");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const body = src.slice(start, end);
    const hasRoleAt = body.indexOf('rpc(\n      "has_role"');
    const userRolesAt = body.indexOf('.from("user_roles")');
    expect(hasRoleAt).toBeGreaterThanOrEqual(0);
    // The exempt boolean probe runs before any table read.
    expect(hasRoleAt).toBeLessThan(userRolesAt);
    expect(body).toContain("mfaRequired: true");
    expect(body).toContain('aal !== "aal2"');
    // No permission keys are disclosed before step-up.
    expect(body).toContain("permissions: [] as string[]");
  });

  it("route guard directs AAL1 super admins to enrollment instead of a dead end", () => {
    const guard = read("src/routes/_authenticated/route.tsx");
    expect(guard).toContain("mfaRequired");
    expect(guard).toContain("MfaStepUpRequired");
    expect(guard).toContain('href="/dashboard/security"');
    const hook = read("src/hooks/use-permissions.tsx");
    expect(hook).toContain("mfaRequired");
  });
});
