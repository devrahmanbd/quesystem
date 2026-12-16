import { test, expect } from "@playwright/test";

/**
 * /admin/permissions reachability + gate regression.
 *
 * The page was nested under the legacy admin.tsx parent, whose
 * beforeLoad redirects every authenticated user to /root, so the
 * role-permission matrix was unreachable for everyone. It now escapes
 * that parent (admin_.permissions.tsx) at the same URL and gates like
 * the /root console: checkIsAdmin (super_admin role + admin email
 * whitelist + AAL2). The platform persona (admin@qubickle.com, AAL2
 * via auth.setup.ts) reaches the matrix; owner and the non-whitelisted
 * AAL1 super_admin persona are denied in place, never bounced to /root.
 */

test.describe("/admin/permissions", () => {
  test("AAL2 super admin reaches the role-permission matrix (desktop)", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "tests/.artifacts/platform.json",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/admin/permissions", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /role permissions/i })).toBeVisible({
      timeout: 20_000,
    });
    expect(new URL(page.url()).pathname).toBe("/admin/permissions");
    // Real matrix content from listPermissions/listRolePermissions
    // (super-admin + requireAal2), not an empty shell.
    await expect(page.getByRole("columnheader", { name: /permission/i }).first()).toBeVisible();
    await page.screenshot({ path: "tests/.artifacts/admin-permissions-desktop.png" });
    await context.close();
  });

  test("AAL2 super admin reaches the matrix (mobile)", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "tests/.artifacts/platform.json",
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto("/admin/permissions", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /role permissions/i })).toBeVisible({
      timeout: 20_000,
    });
    expect(new URL(page.url()).pathname).toBe("/admin/permissions");
    await page.screenshot({ path: "tests/.artifacts/admin-permissions-mobile.png" });
    await context.close();
  });

  test("owner is denied in place, not bounced to /root", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "tests/.artifacts/owner.json",
    });
    const page = await context.newPage();
    await page.goto("/admin/permissions", { waitUntil: "domcontentloaded" });
    // Denied in place: the workspace shell's admin.manage 403 (or the
    // page's own super-admin gate) — never the matrix, never /root.
    await expect(page.getByText(/super admin only|you don.t have access/i)).toBeVisible({
      timeout: 20_000,
    });
    expect(new URL(page.url()).pathname).toBe("/admin/permissions");
    await expect(page.getByRole("heading", { name: /role permissions/i })).toHaveCount(0);
    await context.close();
  });

  test("non-whitelisted AAL1 super admin is denied", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "tests/.artifacts/super.json",
    });
    const page = await context.newPage();
    await page.goto("/admin/permissions", { waitUntil: "domcontentloaded" });
    // Denied in place at the step-up gate: an AAL1 super admin gets no
    // permission envelope (database hook rejects super-admin Data API
    // access below AAL2), so the guard directs them to authenticator
    // enrollment instead of rendering the matrix or bouncing to /root.
    await expect(page.getByText(/two-factor step-up/i).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: /role permissions/i })).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe("/admin/permissions");
    await context.close();
  });
});
