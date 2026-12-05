import { test, expect } from "@playwright/test";

const CREDS = { email: "owner-a@test.lovable.dev", password: "Test1234!" };

const DASHBOARD_ROUTES = [
  "/dashboard",
  "/dashboard/analytics",
  "/dashboard/billing",
  "/dashboard/bookings",
  "/dashboard/branding",
  "/dashboard/calendar",
  "/dashboard/cms",
  "/dashboard/coupons",
  "/dashboard/embed",
  "/dashboard/forms",
  "/dashboard/gallery",
  "/dashboard/inbox",
  "/dashboard/leads",
  "/dashboard/locations",
  "/dashboard/meetings",
  "/dashboard/newsletter",
  "/dashboard/notifications",
  "/dashboard/onboarding",
  "/dashboard/pages",
  "/dashboard/payments",
  "/dashboard/profile",
  "/dashboard/reviews",
  "/dashboard/security",
  "/dashboard/services",
  "/dashboard/staff",
  "/dashboard/staff-overrides",
  "/dashboard/support",
  "/dashboard/tickets",
  "/dashboard/wallet",
];

test.describe.serial("dashboard smoke (authenticated)", () => {
  test.beforeAll(async ({ browser }) => {
    // Warm cache: nothing required.
    void browser;
  });

  test("sign in", async ({ page, context }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "que_cookie_consent_v1",
          JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
        );
      } catch {
        /* Storage may be unavailable (private mode / quota); the consent seed is best-effort. */
      }
    });
    await page.goto("/auth");
    await page.getByLabel(/email/i).first().fill(CREDS.email);
    await page
      .getByLabel(/password/i)
      .first()
      .fill(CREDS.password);
    await page
      .getByRole("button", { name: /^sign in$/i })
      .first()
      .click();
    await page.waitForURL(/\/(dashboard|admin)/, { timeout: 30_000 });
    // Persist storage to reuse below.
    await context.storageState({ path: "tests/.artifacts/owner.json" });
  });

  for (const route of DASHBOARD_ROUTES) {
    test(`renders ${route}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `status for ${route}`).toBeLessThan(500);
      await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 20, undefined, {
        timeout: 15_000,
      });
      expect(page.url(), `not redirected to /auth from ${route}`).not.toMatch(/\/auth(\?|$)/);
      const bodyText =
        (await page
          .locator("body")
          .innerText()
          .catch(() => "")) ?? "";
      expect(bodyText.length, `content on ${route}`).toBeGreaterThan(20);
      expect(errors, `page errors on ${route}`).toEqual([]);
      await ctx.close();
    });
  }
});
