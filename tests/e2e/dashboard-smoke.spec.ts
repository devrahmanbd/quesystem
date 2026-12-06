import { test, expect } from "@playwright/test";
import { signIn } from "./fixtures/auth";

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
    // Shared chooser-aware flow (fixtures/auth.ts): the previous inline
    // getByLabel fills targeted the /auth chooser's hidden, unlabeled
    // fields and timed out, skipping all 28 serial route tests below.
    // The setup project already produced owner.json; this test still
    // verifies the UI sign-in itself and refreshes the state the route
    // tests consume.
    await signIn(page, CREDS.email, CREDS.password);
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
