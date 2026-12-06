import { expect, test, type Page } from "@playwright/test";

/**
 * Browser Release Gate — production-candidate QA.
 *
 * This suite deliberately exercises rendered browser behavior, not just HTTP
 * reachability. It must run against an isolated production candidate or an
 * approved staging environment; never point state-changing tests at production.
 */

const PUBLIC_ROUTES = [
  "/",
  "/features",
  "/why-que",
  "/pricing",
  "/solutions",
  "/solutions/clinics-medspas",
  "/solutions/studios-salons",
  "/solutions/multi-location-teams",
  "/platform/booking-engine",
  "/platform/payments",
  "/platform/integrations",
  "/platform/analytics",
  "/resources",
  "/security",
  "/contact",
  "/blog",
  "/docs",
  "/documentation",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
] as const;

const VIEWPORTS = [
  { name: "mobile-375", width: 375, height: 812 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1024", width: 1024, height: 768 },
  { name: "desktop-1440", width: 1440, height: 900 },
] as const;

function dismissConsent(page: Page) {
  return page.addInitScript(() => {
    localStorage.setItem(
      "que_cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
    );
  });
}

async function waitForPublicNavigation(page: Page) {
  // The shipped public shell is .mkt-nav; it carries no
  // data-navigation-ready attribute (that belonged to the retired
  // que-site-nav shell). Readiness = the nav itself is rendered.
  await expect(page.locator(".mkt-nav").first(), "public navigation").toBeVisible();
}

function collectBrowserFailures(page: Page) {
  const failures: string[] = [];
  const origin = new URL(process.env.BASE_URL ?? "http://localhost:4321").origin;

  page.on("pageerror", (error) => failures.push(`uncaught: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith(origin)) {
      failures.push(
        `request failed: ${request.method()} ${request.url()} — ${request.failure()?.errorText}`,
      );
    }
  });
  page.on("response", (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) {
      failures.push(
        `failed response: ${response.status()} ${response.request().method()} ${response.url()}`,
      );
    }
  });

  return failures;
}

async function assertNoHorizontalOverflow(page: Page, route: string) {
  const offenders = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    return Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className: element.className,
          left: rect.left,
          right: rect.right,
        };
      })
      .filter((item) => item.right > viewport + 2 || item.left < -2)
      .slice(0, 8);
  });
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  expect(
    scrollWidth,
    `${route} has horizontal overflow at ${viewportWidth}px; offenders: ${JSON.stringify(offenders)}`,
  ).toBeLessThanOrEqual(viewportWidth + 2);
}

async function assertAccessibleBasics(page: Page, route: string) {
  const violations = await page.evaluate(() => {
    const problems: string[] = [];
    const ids = new Set(Array.from(document.querySelectorAll("[id]")).map((element) => element.id));

    for (const control of Array.from(
      document.querySelectorAll<HTMLElement>("button, input, select, textarea"),
    )) {
      const ariaLabel = control.getAttribute("aria-label")?.trim();
      const labelledBy = control.getAttribute("aria-labelledby")?.trim();
      const hasLabel =
        control.id && document.querySelector(`label[for="${CSS.escape(control.id)}"]`);
      const text = control.innerText?.trim();
      if (!ariaLabel && !labelledBy && !hasLabel && !text)
        problems.push(`unnamed control: ${control.outerHTML.slice(0, 180)}`);
    }

    for (const image of Array.from(document.querySelectorAll("img"))) {
      if (!image.hasAttribute("alt"))
        problems.push(`image missing alt: ${image.getAttribute("src") ?? "unknown source"}`);
    }

    for (const element of Array.from(document.querySelectorAll<HTMLElement>("[aria-controls]"))) {
      const target = element.getAttribute("aria-controls");
      if (target && !ids.has(target)) problems.push(`aria-controls target missing: ${target}`);
    }

    return problems;
  });
  expect(violations, `${route} basic accessibility violations`).toEqual([]);
}

for (const viewport of VIEWPORTS) {
  test.describe(`Browser release gate — ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce",
    });

    test("every public route renders as an interactive, overflow-free page with no browser failures", async ({
      browser,
    }) => {
      // This test exercises every public route at a single breakpoint; retain
      // a firm bound while allowing the full browser sweep to complete.
      test.setTimeout(180_000);
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      await context.addInitScript(() => {
        localStorage.setItem(
          "que_cookie_consent_v1",
          JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
        );
      });

      const routeFailures: string[] = [];
      try {
        for (const route of PUBLIC_ROUTES) {
          const page = await context.newPage();
          const browserFailures = collectBrowserFailures(page);
          try {
            const response = await page.goto(route, { waitUntil: "domcontentloaded" });
            expect(response?.status(), `${route} document status`).toBeLessThan(400);
            await expect(page.locator("main").first(), `${route} main landmark`).toBeVisible();
            await expect(page.locator("header").first(), `${route} header`).toBeVisible();
            await expect(page.locator("footer").first(), `${route} footer`).toBeVisible();
            await page.waitForTimeout(250);
            await assertNoHorizontalOverflow(page, route);
            await assertAccessibleBasics(page, route);
          } catch (error) {
            routeFailures.push(
              `${route}: ${error instanceof Error ? error.message : String(error)}`,
            );
          } finally {
            if (browserFailures.length)
              routeFailures.push(`${route}: ${browserFailures.join(" | ")}`);
            await page.close();
          }
        }
      } finally {
        await context.close();
      }
      expect(routeFailures, `browser release failures at ${viewport.name}`).toEqual([]);
    });
  });
}

test.describe("Browser release gate — real navigation interactions", () => {
  test("desktop mega navigation opens, exposes links, and closes cleanly", async ({ page }) => {
    await dismissConsent(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    const failures = collectBrowserFailures(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForPublicNavigation(page);

    // The mkt shell's desktop dropdown is the "Products" button +
    // .mkt-nav__dropdown (the que-site-nav mega menu it replaces had
    // a region-labelled panel; the behaviour contract is the same:
    // opens, exposes real links, closes cleanly).
    const trigger = page.getByRole("button", { name: "Products" });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const menu = page.locator(".mkt-nav__dropdown").first();
    await expect(menu).toBeVisible();
    await expect(menu.locator("a").first()).toHaveAttribute("href", /^\//);
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();
    expect(failures, "desktop navigation browser failures").toEqual([]);
  });

  test("mobile navigation opens, reaches a real route, and closes after navigation", async ({
    page,
  }) => {
    await dismissConsent(page);
    await page.setViewportSize({ width: 375, height: 812 });
    const failures = collectBrowserFailures(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForPublicNavigation(page);

    // The mkt mobile menu is the "Toggle mobile menu" button +
    // .mkt-nav__panel (not a role=dialog drawer as in the retired
    // shell); it must close after navigation.
    const trigger = page.getByRole("button", { name: "Toggle mobile menu" });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const drawer = page.locator(".mkt-nav__panel");
    await expect(drawer).toBeVisible();
    const destination = drawer
      .locator("a")
      .filter({ hasText: /Pricing/i })
      .first();
    await destination.click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(page.getByRole("button", { name: "Toggle mobile menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(failures, "mobile navigation browser failures").toEqual([]);
  });

  test("public auth call-to-action routes to signup without console or network failures", async ({
    page,
  }) => {
    await dismissConsent(page);
    const failures = collectBrowserFailures(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page
      .getByRole("link", { name: /Create your workspace/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/auth\?mode=signup/);
    await expect(page.locator("main").first()).toBeVisible();
    expect(failures, "signup CTA browser failures").toEqual([]);
  });

  test("protected dashboard redirects an anonymous mobile visitor to a usable auth surface", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const failures = collectBrowserFailures(page);
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/auth/);
    await expect(page.locator("main").first()).toBeVisible();
    await assertNoHorizontalOverflow(page, "/dashboard anonymous redirect");
    expect(failures, "anonymous dashboard redirect browser failures").toEqual([]);
  });
});
