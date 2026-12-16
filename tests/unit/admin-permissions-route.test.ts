import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * /admin/permissions reachability regression pins.
 *
 * The legacy admin.tsx parent beforeLoad redirects every authenticated
 * user to /root. While the permissions page was nested under it
 * (admin.permissions.tsx) it was unreachable for everyone, including
 * AAL2 super admins, despite listRolePermissions/setRolePermission
 * being live super-admin + requireAal2 functions with no /root
 * equivalent. The page must stay escaped from that parent
 * (admin_.permissions.tsx) at the same URL, gated like the /root
 * console (checkIsAdmin: role + whitelist + AAL2, mfaRequired
 * step-up direction for AAL1 super admins).
 */
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("/admin/permissions route", () => {
  it("escapes the legacy /admin redirect parent at the same URL", () => {
    expect(
      existsSync(join(root, "src/routes/_authenticated/admin.permissions.tsx")),
      "nested admin.permissions.tsx would be swallowed by admin.tsx beforeLoad",
    ).toBe(false);
    const page = read("src/routes/_authenticated/admin_.permissions.tsx");
    expect(page).toContain('createFileRoute("/_authenticated/admin_/permissions")');
  });

  it("is registered in the route tree as /admin/permissions under _authenticated, not admin", () => {
    const tree = read("src/routeTree.gen.ts");
    expect(tree).toContain("id: '/_authenticated/admin_/permissions'");
    expect(tree).toContain("fullPath: '/admin/permissions'");
    expect(tree).not.toContain("id: '/_authenticated/admin/permissions'");
  });

  it("gates on checkIsAdmin (role + whitelist + AAL2) with step-up direction", () => {
    const page = read("src/routes/_authenticated/admin_.permissions.tsx");
    expect(page).toContain("checkIsAdmin");
    expect(page).toContain("mfaRequired");
    expect(page).toContain("Super admin only.");
    // Data queries only run for a fully gated admin.
    expect(page).toContain("enabled: isSuperAdmin");
  });

  it("data functions stay super-admin + requireAal2 server-side", () => {
    const fns = read("src/lib/permissions.functions.ts");
    for (const name of ["listRolePermissions", "setRolePermission"]) {
      const start = fns.indexOf(`export const ${name} = createServerFn`);
      expect(start, `${name} exported`).toBeGreaterThanOrEqual(0);
      const slice = fns.slice(start, start + 300);
      expect(slice).toContain("requireAal2");
    }
  });
});
