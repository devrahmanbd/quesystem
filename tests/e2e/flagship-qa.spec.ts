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
    await expect(page.locator("main#que-main-content")).toBeVisible();
    await expect(page.locator("h1")).toContainText("Run the work");
    await expect(page.locator(".que-flagship__hero-product")).toBeVisible();
    await expect(page.locator("#system")).toBeAttached();
    await expect(page.locator("#impact")).toBeAttached();
    await expect(page.locator(".que-flagship__proof-scene")).toBeAttached();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: testInfo.outputPath(`flagship-${viewport.name}.png`),
      fullPage: false,
      animations: "disabled",
      caret: "hide",
    });
  });
}

test("flagship navigation, skip link, chapter and role controls work", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator(".que-site-nav")).toHaveAttribute("data-navigation-ready", "true");
  await expect(
    page.locator("[aria-label='QUE operating system chapters'] button").first(),
  ).toHaveAttribute("aria-selected", "true");

  const skipLink = page.locator("a[href='#que-main-content']").first();
  await expect(skipLink).toHaveAttribute("href", "#que-main-content");
  await skipLink.press("Enter");
  await expect(page).toHaveURL(/#que-main-content$/);

  const chapterButtons = page.locator("[aria-label='QUE operating system chapters'] button");
  await expect(chapterButtons).toHaveCount(5);
  await chapterButtons.nth(1).focus();
  await chapterButtons.nth(1).press("Enter");
  await expect(chapterButtons.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".que-flagship__chapter-detail h3")).toBeVisible();

  const momentTabs = page.locator(
    "[role='tablist'][aria-label='Moments of the working day'] button",
  );
  await expect(momentTabs).toHaveCount(3);
  await momentTabs.nth(2).click();
  await expect(momentTabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#impact .que-flagship__moment-detail h3")).toBeVisible();
  await expect(page.locator("#impact .que-flagship__moment-evidence img")).toBeVisible();
});

test("mobile menu opens, closes, and preserves anchor navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator(".que-site-nav")).toHaveAttribute("data-navigation-ready", "true");
  const menu = page.locator(".que-site-nav__mobile-trigger");
  await expect(menu).toBeVisible();
  await menu.focus();
  await menu.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.locator("#que-site-nav-mobile a[href='/features']").click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/\/features$/);
});

test("reduced motion disables animation contracts without hiding content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator("[data-que-reveal]").first()).toHaveCSS("opacity", "1");
  await expect(page.locator("#system")).toBeAttached();
  await expect(page.locator("[aria-label='QUE operating system chapters'] button")).toHaveCount(5);
});

test("hero actions expose valid destinations", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator("a.que-flagship__primary-button").first()).toHaveAttribute(
    "href",
    "/auth?mode=signup",
  );
  await expect(page.locator("a.que-flagship__secondary-button").first()).toHaveAttribute(
    "href",
    "#system",
  );
  await expect(page.locator("a.que-site-nav__brand")).toHaveAttribute("aria-label", "QUE home");
});

export {};

test.describe.configure({ mode: "parallel" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() } });
  });
});
