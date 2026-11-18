import { test, expect, type BrowserContext, type Page } from "@playwright/test";

const PASSWORD = "Test1234!";
const ARTIFACT_DIR = "tests/.artifacts";

const PERSONAS = {
  superAdmin: { email: "super@test.lovable.dev", state: `${ARTIFACT_DIR}/release-super.json` },
  owner: { email: "owner-a@test.lovable.dev", state: `${ARTIFACT_DIR}/release-owner.json` },
  staff: { email: "staff-a@test.lovable.dev", state: `${ARTIFACT_DIR}/release-staff.json` },
  customer: {
    email: "customer-a@test.lovable.dev",
    state: `${ARTIFACT_DIR}/release-customer.json`,
  },
} as const;

const DASHBOARD_ROUTES = [
  "/dashboard",
  "/dashboard/analytics",
  "/dashboard/billing",
  "/dashboard/bookings",
  "/dashboard/branding",
  "/dashboard/calendar",
  "/dashboard/calendar-integrations",
  "/dashboard/cms",
  "/dashboard/coupons",
  "/dashboard/domain",
  "/dashboard/domains",
  "/dashboard/embed",
  "/dashboard/forms",
  "/dashboard/gallery",
  "/dashboard/inbox",
  "/dashboard/integrations",
  "/dashboard/integrations/status",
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
  "/dashboard/builder",
];

const ADMIN_ROUTES = [
  "/admin",
  "/admin/db-health",
  "/admin/experiments",
  "/admin/experiments-config",
  "/admin/permissions",
  "/admin/retention",
  "/admin/sso",
  "/admin/system",
];

const STAFF_ROUTES = ["/staff"];
const CUSTOMER_ROUTES = ["/account/bookings", "/account/reviews"];
const TENANTS = [
  { slug: "acme-studio", accent: "#af3003" },
  { slug: "beam-co", accent: "#1d4ed8" },
] as const;

function dismissConsent(page: Page) {
  return page.addInitScript(() => {
    try {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    } catch {
      // Storage can be unavailable in hardened browser contexts; the app must still be testable.
    }
  });
}

async function signIn(page: Page, email: string) {
  await dismissConsent(page);
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  // The /auth page opens on a landing chooser; the email form lives in
  // the "main" view behind the "Sign in" choice. Wait for either state,
  // then click through when the chooser is showing.
  const signInChoice = page.getByRole("button", { name: "Sign in", exact: true });
  const emailInput = page.locator('input[type="email"]').first();
  await Promise.race([
    signInChoice.waitFor({ state: "visible", timeout: 15_000 }),
    emailInput.waitFor({ state: "visible", timeout: 15_000 }),
  ]);
  if (await signInChoice.isVisible().catch(() => false)) {
    await signInChoice.click();
  }
  await emailInput.waitFor({ timeout: 15_000 });
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page
    .getByRole("button", { name: /^sign in$/i })
    .first()
    .click();
  await page.waitForURL((url) => !/\/auth(?:\?|$)/.test(url.pathname), { timeout: 30_000 });
}

async function assertHealthyPage(page: Page, route: string, expectedRedirect?: RegExp) {
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  const response = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(response?.status(), `HTTP status for ${route}`).toBeLessThan(500);

  if (expectedRedirect) {
    await page.waitForURL(expectedRedirect, { timeout: 15_000 });
    expect(new URL(page.url()).pathname, `redirect for ${route}`).toMatch(expectedRedirect);
  }

  await page.waitForFunction(() => (document.body?.innerText?.trim().length ?? 0) > 20, undefined, {
    timeout: 20_000,
  });
  const body = await page.locator("body").innerText();
  expect(body.trim().length, `non-empty content for ${route}`).toBeGreaterThan(20);
  expect(errors, `uncaught page errors for ${route}`).toEqual([]);
  expect(consoleErrors, `console errors for ${route}`).toEqual([]);
}

async function assertRouteSet(context: BrowserContext, routes: readonly string[]) {
  for (const route of routes) {
    const page = await context.newPage();
    try {
      await assertHealthyPage(page, route);
    } finally {
      await page.close();
    }
  }
}

// Keep tests ordered for readable release logs, but do not skip later gates when one surface fails.
// Each authenticated test consumes the warm-up state written by the first test.
test.describe.configure({ mode: "default" });

test.describe("QUE release-gate E2E smoke", () => {
  test("warms all seeded authenticated personas", async ({ browser }) => {
    for (const [name, persona] of Object.entries(PERSONAS)) {
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await signIn(page, persona.email);
        await context.storageState({ path: persona.state });
        expect(new URL(page.url()).pathname, `${name} must leave /auth`).not.toBe("/auth");
      } finally {
        await context.close();
      }
    }
  });

  test("public sitemap routes are all reachable and render HTML metadata", async ({ request }) => {
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    const routes = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
      const url = new URL(match[1]);
      return `${url.pathname}${url.search}`;
    });
    expect(routes.length, "sitemap must contain public routes").toBeGreaterThan(0);

    const failures: string[] = [];
    for (const route of routes) {
      const response = await request.get(route);
      const html = await response.text();
      // Non-HTML sitemap entries (e.g. /sitemap.xml itself) carry no
      // <title>; they must still respond without a server error.
      if (route.endsWith(".xml")) {
        if (response.status() >= 500) {
          failures.push(`${route}: status=${response.status()}`);
        }
        continue;
      }
      if (response.status() >= 500 || !/<title>[^<]+<\/title>/i.test(html)) {
        failures.push(
          `${route}: status=${response.status()} title=${/<title>[^<]+<\/title>/i.test(html)}`,
        );
      }
    }
    expect(failures, "public sitemap route failures").toEqual([]);
  });

  test("public marketing and utility routes render without browser errors", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await dismissConsent(page);
    try {
      await assertRouteSet(context, [
        "/",
        "/features",
        "/why-que",
        "/solutions",
        "/pricing",
        "/documentation",
        "/resources",
        "/contact",
        "/security",
        "/legal/privacy",
        "/legal/terms",
        "/refund-policy",
        "/blog",
        "/docs",
        "/sitemap.xml",
        "/rss.xml",
        "/auth",
        "/reset-password",
        "/solutions/clinics-medspas",
        "/solutions/enterprise",
        "/solutions/studios-salons",
        "/platform/analytics",
        "/platform/booking-engine",
        "/platform/headless-cms",
        "/platform/integrations",
        "/platform/payments",
      ]);
    } finally {
      await context.close();
    }
  });

  test("owner traverses every dashboard route", async ({ browser }) => {
    const context = await browser.newContext({ storageState: PERSONAS.owner.state });
    try {
      await assertRouteSet(context, DASHBOARD_ROUTES);
    } finally {
      await context.close();
    }
  });

  test("super-admin traverses every admin route and dashboard route", async ({ browser }) => {
    const context = await browser.newContext({ storageState: PERSONAS.superAdmin.state });
    try {
      await assertRouteSet(context, ADMIN_ROUTES);
      await assertRouteSet(context, DASHBOARD_ROUTES);
    } finally {
      await context.close();
    }
  });

  test("staff traverses staff and permitted workspace routes", async ({ browser }) => {
    const context = await browser.newContext({ storageState: PERSONAS.staff.state });
    try {
      await assertRouteSet(context, [
        ...STAFF_ROUTES,
        "/dashboard",
        "/dashboard/bookings",
        "/dashboard/services",
        "/dashboard/calendar",
      ]);
    } finally {
      await context.close();
    }
  });

  test("customer traverses the complete account surface", async ({ browser }) => {
    const context = await browser.newContext({ storageState: PERSONAS.customer.state });
    try {
      await assertRouteSet(context, CUSTOMER_ROUTES);
    } finally {
      await context.close();
    }
  });

  test("role boundaries block admin-only routes for non-admin users", async ({ browser }) => {
    for (const [name, state, redirect] of [
      ["owner", PERSONAS.owner.state, /\/(dashboard|unauthorized|auth|$)/],
      ["staff", PERSONAS.staff.state, /\/(staff|dashboard|unauthorized|auth|$)/],
      ["customer", PERSONAS.customer.state, /\/(account|unauthorized|auth|$)/],
    ] as const) {
      const context = await browser.newContext({ storageState: state });
      const page = await context.newPage();
      try {
        await assertHealthyPage(page, "/admin", redirect);
        expect(new URL(page.url()).pathname).not.toBe("/admin");
      } finally {
        await context.close();
      }
      expect(name).toBeTruthy();
    }
  });

  test("anonymous users are redirected from protected surfaces", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      for (const route of ["/admin", "/dashboard", "/staff", "/account/bookings"]) {
        await assertHealthyPage(page, route, /\/(auth|login|u\/.+\/login)/);
      }
    } finally {
      await context.close();
    }
  });

  test("all seeded brands render isolated styles across tenant child routes", async ({
    browser,
  }) => {
    for (const tenant of TENANTS) {
      const context = await browser.newContext();
      try {
        for (const route of [
          `/u/${tenant.slug}`,
          `/u/${tenant.slug}/book`,
          `/u/${tenant.slug}/account`,
          `/u/${tenant.slug}/login`,
          `/u/${tenant.slug}/booking/preview-nonexistent-token`,
        ]) {
          const page = await context.newPage();
          try {
            await dismissConsent(page);
            await assertHealthyPage(page, route);
            const brand = page.locator(".que-brand").first();
            await expect(brand, `brand shell for ${route}`).toBeVisible();
            const accent = await brand.evaluate((element) =>
              getComputedStyle(element).getPropertyValue("--brand-accent").trim().toLowerCase(),
            );
            expect(accent, `accent for ${route}`).toBe(tenant.accent);
          } finally {
            await page.close();
          }
        }
      } finally {
        await context.close();
      }
    }
  });
});
