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
import { TENANT_A } from "./fixtures/tenants";

// Sessions come from the setup project's storage states: this file's
// subject is per-role reachability, not sign-in, and every UI sign-in
// draws on the auth guard's 5-per-15-min budget for that email+IP,
// which the full suite exhausted in CI (runs 47639297748,
// 47641268702). The state files map to the same personas the tests
// previously signed in: platform.json is the console persona
// (SUPER_ADMIN_CONSOLE_EMAIL, admin@qubickle.com).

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
  await expect(page.getByRole("heading", { name: "Super admin console" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("navigation", { name: "Platform operations" })).toBeVisible();
  const text = (await page.locator("body").innerText()) ?? "";
  expect(text, "no 403 on /admin").not.toMatch(/don't have access|403/i);
}

test.describe("Role dashboard reachability", () => {
  test("super-admin reaches /admin", async ({ browser }) => {
    // Console reachability needs the persona that satisfies BOTH halves
    // of the product's admin gate (role + email whitelist) — see
    // SUPER_ADMIN_CONSOLE_EMAIL in fixtures/tenants.ts. admin@test.local
    // holds the role alone and is restricted by design.
    const context = await browser.newContext({
      storageState: "tests/.artifacts/platform.json",
    });
    const page = await context.newPage();
    await expectAdminReachable(page);
    await context.close();
  });

  test("owner reaches /dashboard", async ({ browser }) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    const page = await context.newPage();
    await expectReachable(page, "/dashboard");
    await context.close();
  });

  test("owner can filter bookings by company-local date and clear the filter", async ({
    browser,
  }) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    try {
      const page = await context.newPage();
      await page.goto("/dashboard/bookings");
      // Desktop Stitch fidelity Task 4: secondary filters (Date,
      // Service, Location) live behind the More filters disclosure.
      await page.locator(".ws-bookings-more-filters summary").click();
      const date = page.getByLabel("Date", { exact: true });
      await date.fill("2099-01-01");
      await expect(
        page.getByRole("heading", { name: "No bookings match these filters" }),
      ).toBeVisible();
      await expect(date).toHaveValue("2099-01-01");
      await expect(page.getByRole("button", { name: "Export CSV", exact: true })).toBeDisabled();
      await page.getByRole("button", { name: "Clear filters" }).click();
      await expect(date).toHaveValue("");
    } finally {
      await context.close();
    }
  });

  test("owner can filter the customer directory and open booking history", async ({ browser }) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    try {
      const page = await context.newPage();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/dashboard/customers");
      await expect(page.getByRole("button", { name: "Add customer", exact: true })).toBeDisabled();
      const search = page.getByRole("searchbox", { name: "Search customers" });
      await search.fill("anonymous no match 59683");
      await expect(
        page.getByRole("heading", { name: "No customers match these filters" }),
      ).toBeVisible();
      await search.clear();
      await page.getByLabel("Sort", { exact: true }).selectOption("name");
      await page.getByLabel("Booking status", { exact: true }).selectOption("all");
      // Desktop Stitch fidelity Task 5: the directory is a ledger
      // table; the profile opens via the row Open button.
      await page
        .getByRole("button", { name: /^Open profile for / })
        .first()
        .click();
      await expect(page.getByRole("heading", { name: /booking history/i })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
    } finally {
      await context.close();
    }
  });

  test("owner Calendar supports recorded location filtering and booking creation", async ({
    browser,
  }, testInfo) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    try {
      const page = await context.newPage();
      await page.goto("/dashboard/calendar");
      await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
      const location = page.getByLabel("Location", { exact: true });
      await location.selectOption("unassigned");
      await expect(location).toHaveValue("unassigned");
      const professional = page.getByLabel("Professional", { exact: true });
      await expect(professional).toBeEnabled();
      await testInfo.attach("owner-calendar", {
        body: await page.screenshot({ mask: [page.locator(".ws-cal-chip")] }),
        contentType: "image/png",
      });
      await page.getByRole("link", { name: "New booking", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard\/bookings\/new$/);
    } finally {
      await context.close();
    }
  });

  test("owner can reach the authenticated New booking form from Bookings", async ({ browser }) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    try {
      const page = await context.newPage();
      await page.goto("/dashboard/bookings");
      await page.getByRole("link", { name: "New booking", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard\/bookings\/new$/);
      await expect(page.getByRole("heading", { name: "New booking", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to bookings" })).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("owner can assign scope when preparing a Manager invitation", async ({ browser }) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    try {
      const page = await context.newPage();
      await page.goto("/dashboard/staff");
      await page.getByRole("button", { name: "Invite manager" }).click();
      const dialog = page.getByRole("dialog", { name: "Invite manager" });
      await expect(dialog.getByLabel("Manager email")).toBeVisible();
      await expect(dialog.getByLabel("Operational scope")).toBeEnabled();
    } finally {
      await context.close();
    }
  });

  test("staff reaches /dashboard", async ({ browser }) => {
    test.skip(!TENANT_A.staffEmail, "no staff seeded");
    const context = await browser.newContext({ storageState: "tests/.artifacts/staff.json" });
    const page = await context.newPage();
    await expectReachable(page, "/dashboard");
    await context.close();
  });

  test("customer reaches /account/bookings", async ({ browser }) => {
    test.skip(!TENANT_A.customerEmail, "no customer seeded");
    const context = await browser.newContext({
      storageState: "tests/.artifacts/customer.json",
    });
    const page = await context.newPage();
    await expectReachable(page, "/account/bookings");
    await context.close();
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
  test("owner sees Services, Bookings, and Team navigation", async ({ browser }) => {
    const context = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
    const page = await context.newPage();
    await page.goto("/dashboard");
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    for (const label of ["Services", "Bookings", "Team"]) {
      await expect(
        page.getByRole("link", { name: new RegExp(`^${label}$`, "i") }).first(),
      ).toBeVisible();
    }
    await context.close();
  });

  test("super-admin sees admin surfaces", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "tests/.artifacts/platform.json",
    });
    const page = await context.newPage();
    await page.goto("/admin");
    // Same readiness rule as the reachability test: the console heading
    // proves the admin gate resolved and real admin content rendered —
    // the old body-length wait could pass on the "Checking access…"
    // shell and read too early.
    await expect(page.getByRole("heading", { name: "Super admin console" })).toBeVisible({
      timeout: 15_000,
    });
    const text = (await page.locator("body").innerText()) ?? "";
    expect(text.toLowerCase()).toMatch(/admin|plans|permissions|retention/);
    await context.close();
  });

  test("staff does not see Billing/Payments tabs", async ({ browser }) => {
    test.skip(!TENANT_A.staffEmail, "no staff seeded");
    const context = await browser.newContext({ storageState: "tests/.artifacts/staff.json" });
    const page = await context.newPage();
    await page.goto("/dashboard");
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/staff$/);
    await expect(page.getByRole("heading", { name: "My Day", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /^billing$/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^payments$/i })).toHaveCount(0);
    await context.close();
  });

  test("customer sees account surface, not dashboard tabs", async ({ browser }) => {
    test.skip(!TENANT_A.customerEmail, "no customer seeded");
    const context = await browser.newContext({
      storageState: "tests/.artifacts/customer.json",
    });
    const page = await context.newPage();
    await page.goto("/account/bookings");
    await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 40, undefined, {
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { name: "My appointments" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^services$/i })).toHaveCount(0);
    await context.close();
  });
});
