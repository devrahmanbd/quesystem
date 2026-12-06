import { test, expect, type BrowserContext, type Page } from "@playwright/test";

import { SUPER_EMAIL } from "./fixtures/tenants";
const ARTIFACT_DIR = "tests/.artifacts";

// Sessions come from the setup project (tests/e2e/auth.setup.ts),
// which performs the real UI sign-ins and writes these state files.
// This file previously re-signed-in every persona to mint its own
// release-*.json copies, but the auth guard allows only 5 password
// sign-ins per email+IP per 15 minutes — the full suite exhausted
// owner-a's budget and the warm-up timed out in CI (run 47641268702),
// cascading ENOENT failures into every consumer below.
const PERSONAS = {
  // Canonical super_admin fixture (fixtures/tenants.ts): admin@test.local
  // holds the role row; super@test.lovable.dev can never hold it.
  superAdmin: { email: SUPER_EMAIL, state: `${ARTIFACT_DIR}/super.json`, home: "/admin" },
  owner: {
    email: "owner-a@test.lovable.dev",
    state: `${ARTIFACT_DIR}/owner.json`,
    home: "/dashboard",
  },
  staff: { email: "staff-a@test.lovable.dev", state: `${ARTIFACT_DIR}/staff.json`, home: "/staff" },
  customer: {
    email: "customer-a@test.lovable.dev",
    state: `${ARTIFACT_DIR}/customer.json`,
    home: "/account/bookings",
  },
} as const;

const DASHBOARD_ROUTES = [
  "/dashboard",
  "/dashboard/analytics",
  "/dashboard/billing",
  "/dashboard/bookings",
  "/dashboard/branding",
  "/dashboard/calendar",
  // No "/dashboard/calendar-integrations" entry: no such route exists and
  // calendar integrations are not a Core capability. The similarly named
  // -dashboard.calendar-integrations.tsx is a lazy panel inside the calendar
  // page, not a route.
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
// Each authenticated test consumes the setup-produced state verified by the first test.
test.describe.configure({ mode: "default" });

test.describe("QUE release-gate E2E smoke", () => {
  test("warms all seeded authenticated personas", async ({ browser }) => {
    // Verifies each setup-produced session actually authenticates its
    // persona's home surface (the credential sign-ins themselves are
    // the setup project's job, and they gate this whole suite).
    for (const [name, persona] of Object.entries(PERSONAS)) {
      const context = await browser.newContext({ storageState: persona.state });
      const page = await context.newPage();
      try {
        await page.goto(persona.home, { waitUntil: "domcontentloaded" });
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
      // Utility endpoints (the sitemap itself, the RSS feed) are XML, not
      // HTML pages. They are registered public routes by contract:
      // src/lib/public-seo.ts pins /sitemap.xml in the public-route
      // registry and validateSitemap enforces its presence in this
      // sitemap (the route 500s rather than ship a sitemap missing it).
      // Reachability is the applicable assertion for them; the <title>
      // (HTML metadata) requirement applies to page routes only.
      const isUtilityXml = route.split("?")[0].endsWith(".xml");
      const hasTitle = /<title>[^<]+<\/title>/i.test(html);
      if (response.status() >= 500 || (!isUtilityXml && !hasTitle)) {
        failures.push(`${route}: status=${response.status()} title=${hasTitle}`);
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
        // "/platform/headless-cms" deliberately absent: the page is not
        // rendered on any public route under the claims freeze recorded in
        // docs/marketing-content/platform-headless-cms.md, and no
        // product-side route or link to it exists.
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
    // Denied users are bounced to the product's access-denied landing,
    // /root ("403 — You don't have access … admin.manage permission"),
    // which is a first-class denial surface alongside the older ones.
    for (const [name, state, redirect] of [
      ["owner", PERSONAS.owner.state, /\/(dashboard|unauthorized|auth|root|$)/],
      ["staff", PERSONAS.staff.state, /\/(staff|dashboard|unauthorized|auth|root|$)/],
      ["customer", PERSONAS.customer.state, /\/(account|unauthorized|auth|root|$)/],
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
