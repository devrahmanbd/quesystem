import { test, expect } from "@playwright/test";

const PUBLIC_ROUTES = [
  "/",
  "/features",
  "/why-que",
  "/solutions",
  "/pricing",
  "/documentation",
  "/resources",
  "/blog",
  "/contact",
  "/security",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
] as const;

const VIEWPORTS = [
  { name: "mobile", width: 360, height: 800 },
  { name: "tablet", width: 768, height: 900 },
  { name: "desktop", width: 1280, height: 900 },
  { name: "wide", width: 1536, height: 960 },
] as const;

for (const viewport of VIEWPORTS) {
  test.describe(`Phase 12 public quality — ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      reducedMotion: "reduce",
    });

    test(`canonical public routes render without horizontal overflow at ${viewport.width}px`, async ({
      page,
    }) => {
      for (const route of PUBLIC_ROUTES) {
        const response = await page.goto(route, { waitUntil: "domcontentloaded" });
        expect(response?.status(), `${route} HTTP status`).toBeLessThan(500);
        await expect(page.locator("body"), `${route} body`).not.toBeEmpty();
        // The page can transiently overflow while late chunks (e.g. the
        // lazy-loaded toast UI) and webfonts are still arriving after
        // domcontentloaded — the flaky read was a 1.4s attempt that passed
        // on retry at 7.6s. The test asserts the settled render, so wait
        // for scrollWidth to stabilise across consecutive animation
        // frames first, using the suite's waitForFunction settle pattern.
        await page.waitForFunction(
          () =>
            new Promise<boolean>((resolve) => {
              let last = document.documentElement.scrollWidth;
              let stableFrames = 0;
              const tick = () => {
                if (document.documentElement.scrollWidth === last) {
                  stableFrames += 1;
                } else {
                  last = document.documentElement.scrollWidth;
                  stableFrames = 0;
                }
                if (stableFrames >= 3) {
                  resolve(true);
                } else {
                  requestAnimationFrame(tick);
                }
              };
              requestAnimationFrame(tick);
            }),
          undefined,
          { timeout: 15_000 },
        );
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(overflow, `${route} overflows horizontally`).toBe(false);
      }
    });

    test(`public shell exposes landmarks and visible keyboard focus at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.locator("header").first()).toBeVisible();
      await expect(page.locator("main").first()).toBeVisible();
      await expect(page.locator("footer").first()).toBeVisible();
      await page.keyboard.press("Tab");
      const focused = page.locator(":focus");
      await expect(focused).toBeVisible();
      const outline = await focused.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.outlineStyle} ${style.outlineWidth} ${style.boxShadow}`;
      });
      expect(outline).not.toMatch(/none 0px none|transparent/);
    });
  });
}
