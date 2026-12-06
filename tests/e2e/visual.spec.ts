/**
 * Visual regression coverage for the public visitor surface across tenants.
 *
 * Baselines live next to the test file as `visual.spec.ts-snapshots/`.
 * Update locally with `bunx playwright test visual --update-snapshots`.
 *
 * If seed.json (from tests/scripts/seed-test-data.ts) is absent we fall
 * back to a hard-coded list so the suite still exercises shared theme code.
 */
import { test, expect } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";

type Tenant = { slug: string };

function loadTenants(): Tenant[] {
  const path = "tests/.artifacts/seed.json";
  if (existsSync(path)) {
    try {
      const parsed = JSON.parse(readFileSync(path, "utf8")) as { tenants?: Tenant[] };
      if (parsed.tenants?.length) return parsed.tenants;
    } catch {
      /* fall through */
    }
  }
  return [{ slug: "qa-coaching" }, { slug: "qa-roofing" }, { slug: "qa-clinic" }];
}

const ROUTES = ["/", "/pricing", "/about"];

test.describe("Visual: marketing surface", () => {
  for (const route of ROUTES) {
    test(`marketing ${route} matches baseline`, async ({ page }) => {
      await page.goto(route, { waitUntil: "networkidle" });
      // Wait for webfonts: without this the screenshot can be taken
      // with fallback-font metrics while the baseline was captured
      // with Sora/Manrope loaded (or vice versa), drifting every
      // text element on the page (CI runs 47639297748 vs 47641268702
      // differed exactly this way).
      await page.evaluate(() => document.fonts.ready);
      await page.addStyleTag({
        content: `*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`,
      });
      await expect(page).toHaveScreenshot(`marketing${route.replace(/\//g, "_") || "_root"}.png`, {
        fullPage: false,
        mask: [
          page.locator("[data-testid='live-clock'], time, .uptime"),
          // The home hero figure is an illustration with sample data
          // (its own aria-label says so): its counts and times are
          // computed from the current time, so it can never match a
          // fixed baseline. The rest of the page — nav, hero copy,
          // CTAs, layout — stays under full pixel contract.
          ...(route === "/" ? [page.locator(".mkt-hero__figure")] : []),
        ],
      });
    });
  }
});

test.describe("Visual: tenant public pages", () => {
  for (const tenant of loadTenants()) {
    test(`tenant /u/${tenant.slug} matches baseline`, async ({ page }) => {
      const resp = await page.goto(`/u/${tenant.slug}`, { waitUntil: "networkidle" });
      // Skip cleanly if seed data isn't available in this environment.
      test.skip(!resp || resp.status() >= 400, `tenant ${tenant.slug} not seeded`);
      await page.addStyleTag({
        content: `*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`,
      });
      await expect(page).toHaveScreenshot(`tenant_${tenant.slug}.png`, {
        fullPage: false,
        mask: [page.locator("time, [data-dynamic]")],
      });
    });

    test(`tenant /u/${tenant.slug}/book matches baseline`, async ({ page }) => {
      const resp = await page.goto(`/u/${tenant.slug}/book`, { waitUntil: "networkidle" });
      test.skip(!resp || resp.status() >= 400, `tenant ${tenant.slug} booker not seeded`);
      await page.addStyleTag({
        content: `*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`,
      });
      await expect(page).toHaveScreenshot(`tenant_${tenant.slug}_book.png`, {
        fullPage: false,
        mask: [page.locator("time, [data-dynamic], .calendar-day--today")],
      });
    });
  }
});
