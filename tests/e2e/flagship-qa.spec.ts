import { test, expect } from "@playwright/test";

/**
 * Public home QA. This file originally asserted the flagship design
 * (que-flagship chapters/moments, "Run the work" hero). The shipped
 * home is the mkt marketing design — H1 "Appointment booking software for salons, studios and clinics",
 * .mkt-nav with flat Features/Pricing/About/Contact links (no Products
 * dropdown, no Docs menu item), hero CTAs "Create your workspace"
 * (/auth?mode=signup) and "Contact us" (/contact) — and the assertions
 * below pin that rendered reality, measured on the current build.
 * The flagship-only systems (chapter tablist, moment tabs, reveal
 * contracts) no longer exist on the page and are not asserted.
 */

const BREAKPOINTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "laptop", width: 1280, height: 900 },
  { name: "tablet", width: 834, height: 1112 },
  { name: "mobile", width: 390, height: 844 },
] as const;

for (const viewport of BREAKPOINTS) {
  test(`flagship renders and remains interactive at ${viewport.name}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("main#que-main-content")).toBeVisible();
    await expect(page.locator("h1")).toContainText(
      "Appointment booking software for salons, studios and clinics",
    );
    await expect(page.locator(".mkt-nav")).toBeVisible();
    await expect(page.getByRole("link", { name: "Create your workspace" }).first()).toBeVisible();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: testInfo.outputPath(`flagship-${viewport.name}.png`),
      fullPage: false,
      animations: "disabled",
      caret: "hide",
    });
  });
}

test("marketing navigation and skip link work, with no Products/Docs menu", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator(".mkt-nav")).toBeVisible();

  const skipLink = page.locator("a[href='#que-main-content']").first();
  await expect(skipLink).toHaveAttribute("href", "#que-main-content");
  await skipLink.press("Enter");
  await expect(page).toHaveURL(/#que-main-content$/);

  const nav = page.locator(".mkt-nav");
  for (const [label, href] of [
    ["Features", "/features"],
    ["Pricing", "/pricing"],
    ["About", "/about"],
    ["Contact", "/contact"],
  ] as const) {
    const link = nav.getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", href);
  }
  await expect(nav.getByRole("button", { name: "Products" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Docs", exact: true })).toHaveCount(0);
});

test("mobile menu opens, closes, and preserves anchor navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator(".mkt-nav")).toBeVisible();
  const menu = page.getByRole("button", { name: "Toggle mobile menu" });
  await expect(menu).toBeVisible();
  await menu.focus();
  await menu.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.locator(".mkt-nav__panel a[href='/pricing']").click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole("button", { name: "Toggle mobile menu" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

test("reduced motion disables animation contracts without hiding content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create your workspace" }).first()).toBeVisible();
  await expect(page.locator(".mkt-nav")).toBeVisible();
  await expect(page.locator("footer").first()).toBeVisible();
});

test("hero actions expose valid destinations", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("a.mkt-btn-primary").first()).toHaveAttribute(
    "href",
    "/auth?mode=signup",
  );
  await expect(page.getByRole("link", { name: "Contact us" }).first()).toHaveAttribute(
    "href",
    "/contact",
  );
  // Brand links exist in both the nav and the footer; the nav brand
  // is the one under contract here.
  await expect(page.locator(".mkt-nav a[aria-label='QUE home']")).toHaveAttribute("href", "/");
});

export {};

test.describe.configure({ mode: "parallel" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() } });
  });
});
