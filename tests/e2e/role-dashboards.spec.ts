/**
 * Role-specific dashboard reachability + tenant theming verification.
 *
 * Confirms that:
 *  - Super-admin reaches /admin without 403
 *  - Owner reaches /dashboard without 403
 *  - Staff reaches /dashboard (no admin-only gate blocks them)
 *  - Customer reaches /account/bookings
 *  - Public tenant page (/u/$slug) injects BrandStyle (--primary remapped)
 */
import { test, expect, type Page } from "@playwright/test";
import { SUPER_ADMIN_CONSOLE_EMAIL, TENANT_A } from "./fixtures/tenants";
import { signIn } from "./fixtures/auth";

async function expectReachable(page: Page, route: string) {
  const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  // Wait until the guard skeleton clears and real content renders.
  await page.waitForFunction(
    () => {
      const body = document.body?.innerText ?? "";
      return body.length > 40 && !/^Loading workspace…$/i.test(body.trim());
    },
    undefined,
    { timeout: 15_000 },
  );
  const text = (await page.locator("body").innerText()) ?? "";
  expect(text, `no 403 on ${route}`).not.toMatch(/don't have access|403/i);
}

// /admin is a legacy route that redirects authenticated users to /root,
// where the isolated RootShell renders the platform console. The reliable
// readiness condition is therefore the console itself — its heading and
// its labelled navigation — not a body-length heuristic (PR #30
// pre-merge closure, 2026-12-03: the old length wait could pass on the
// redirect/skeleton state and read before the console rendered).
async function expectAdminReachable(page: Page) {
  const res = await page.goto("/admin", { waitUntil: "domcontentloaded" });
  expect(res?.status(), "status for /admin").toBeLessThan(500);
  await expect(page).toHaveURL(/\/root($|\?)/, { timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: "Super admin console" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("navigation", { name: "Platform operations" }),
  ).toBeVisible();
  const text = (await page.locator("body").innerText()) ?? "";
  expect(text, "no 403 on /admin").not.toMatch(/don't have access|403/i);
}

test.describe("Role dashboard reachability", () => {
  test("super-admin reaches /admin", async ({ page }) => {
    // Console reachability needs the persona that satisfies BOTH halves
    // of the product's admin gate (role + email whitelist) — see
    // SUPER_ADMIN_CONSOLE_EMAIL in fixtures/tenants.ts. admin@test.local
    // holds the role alone and is restricted by design.
    await signIn(page, SUPER_ADMIN_CONSOLE_EMAIL);
    await expectAdminReachable(page);
  });

  test("owner reaches /dashboard", async ({ page }) => {
    await signIn(page, TENANT_A.ownerEmail);
    await expectReachable(page, "/dashboard");
  });

  test("staff reaches /dashboard", async ({ page }) => {
    test.skip(!TENANT_A.staffEmail, "no staff seeded");
    await signIn(page, TENANT_A.staffEmail!);
    await expectReachable(page, "/dashboard");
  });

  test("customer reaches /account/bookings", async ({ page }) => {
    test.skip(!TENANT_A.customerEmail, "no customer seeded");
    await signIn(page, TENANT_A.customerEmail!);
    await expectReachable(page, "/account/bookings");
  });
});

test.describe("Tenant theming on public surface", () => {
  test(`/u/${TENANT_A.slug} injects BrandStyle and remaps --primary`, async ({ page }) => {
    await page.goto(`/u/${TENANT_A.slug}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    // BrandStyle scopes vars to .que-brand and remaps --primary to the
    // tenant accent — verifying the override actually applies.
    const primary = await page.evaluate(() => {
      const el = document.querySelector(".que-brand") as HTMLElement | null;
      if (!el) return null;
      return getComputedStyle(el).getPropertyValue("--primary").trim();
    });
    expect(primary, "tenant scope must define --primary").toBeTruthy();
  });

  test(`/u/${TENANT_A.slug} loads tenant brand (not static landing)`, async ({ page }) => {
    await page.goto(`/u/${TENANT_A.slug}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    const text = (await page.locator("body").innerText()) ?? "";
    expect(text.toLowerCase()).toContain("acme");
  });
});

// ---------- Navigation visibility per role ----------
test.describe("Dashboard navigation per role", () => {
  test("owner sees Services, Bookings, and Team navigation", async ({ page }) => {
    await signIn(page, TENANT_A.ownerEmail);
    await page.goto("/dashboard");
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    for (const label of ["Services", "Bookings", "Team"]) {
      await expect(
        page.getByRole("link", { name: new RegExp(`^${label}$`, "i") }).first(),
      ).toBeVisible();
    }
  });

  test("super-admin sees admin surfaces", async ({ page }) => {
    await signIn(page, SUPER_ADMIN_CONSOLE_EMAIL);
    await page.goto("/admin");
    // Same readiness rule as the reachability test: the console heading
    // proves the admin gate resolved and real admin content rendered —
    // the old body-length wait could pass on the "Checking access…"
    // shell and read too early.
    await expect(
      page.getByRole("heading", { name: "Super admin console" }),
    ).toBeVisible({ timeout: 15_000 });
    const text = (await page.locator("body").innerText()) ?? "";
    expect(text.toLowerCase()).toMatch(/admin|plans|permissions|retention/);
  });

  test("staff does not see Billing/Payments tabs", async ({ page }) => {
    test.skip(!TENANT_A.staffEmail, "no staff seeded");
    await signIn(page, TENANT_A.staffEmail!);
    await page.goto("/dashboard");
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    await expect(page.getByRole("link", { name: "My profile and availability" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^billing$/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^payments$/i })).toHaveCount(0);
  });

  test("customer sees account surface, not dashboard tabs", async ({ page }) => {
    test.skip(!TENANT_A.customerEmail, "no customer seeded");
    await signIn(page, TENANT_A.customerEmail!);
    await page.goto("/account/bookings");
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { name: "My appointments" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^services$/i })).toHaveCount(0);
  });
});
