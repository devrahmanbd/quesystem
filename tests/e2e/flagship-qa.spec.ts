import { test, expect } from "@playwright/test";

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
    await expect(page.locator("main#flagship-main")).toBeVisible();
    await expect(page.locator("h1")).toContainText("Make the day");
    await expect(page.locator(".que-flagship__hero-product")).toBeVisible();
    await expect(page.locator("#system")).toBeAttached();
    await expect(page.locator("#roles")).toBeAttached();
    await expect(page.locator("#proof")).toBeAttached();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: testInfo.outputPath(`flagship-${viewport.name}.png`),
      fullPage: true,
      animations: "disabled",
      caret: "hide",
    });
  });
}

test("flagship navigation, skip link, chapter and role controls work", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/", { waitUntil: "networkidle" });

  const skipLink = page.locator(".que-flagship__skip");
  await expect(skipLink).toHaveAttribute("href", "#flagship-main");
  await skipLink.press("Enter");
  await expect(page).toHaveURL(/#flagship-main$/);

  const chapterButtons = page.locator("[aria-label='QUE operating system chapters'] button");
  await expect(chapterButtons).toHaveCount(3);
  await chapterButtons.nth(1).click();
  await expect(chapterButtons.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".que-flagship__chapter-detail")).toContainText(
    "Turn loose ends into owned decisions",
  );

  const roleTabs = page.locator("[role='tablist'][aria-label='Role views'] button");
  await expect(roleTabs).toHaveCount(3);
  await roleTabs.nth(2).click();
  await expect(roleTabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#roles .que-product-surface__heading strong")).toContainText(
    "Appointment space",
  );
});

test("mobile menu opens, closes, and preserves anchor navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  const menu = page.locator(".que-flagship__menu-button");
  await expect(menu).toBeVisible();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.locator("#que-flagship-mobile a[href='#roles']").click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/#roles$/);
});

test("reduced motion disables animation contracts without hiding content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator("[data-que-reveal]").first()).toHaveCSS("opacity", "1");
  await expect(page.locator("section[aria-labelledby='workflow-title']")).toBeAttached();
  await expect(page.locator(".que-flagship__workflow-list li")).toHaveCount(5);
});

test("hero actions expose valid destinations", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("a.que-flagship__primary-button").first()).toHaveAttribute(
    "href",
    "/auth",
  );
  await expect(page.locator("a.que-flagship__secondary-button").first()).toHaveAttribute(
    "href",
    "#system",
  );
  await expect(page.locator("a.que-flagship__brand")).toHaveAttribute("aria-label", "QUE home");
});

export {};

test.describe.configure({ mode: "parallel" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() } });
  });
});
