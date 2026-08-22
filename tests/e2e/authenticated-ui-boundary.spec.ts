import { expect, test } from "@playwright/test";

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
  { name: "wide desktop", width: 1536, height: 960 },
] as const;

test.describe("authenticated Signal Atlas shell boundary", () => {
  for (const viewport of viewports) {
    test(`${viewport.name} keeps workspace navigation behind authentication`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(350);
      await expect(
        page.getByRole("navigation", { name: /daily workspace navigation/i }),
      ).toHaveCount(0);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(overflow, `${viewport.name} auth boundary must not horizontally overflow`).toBe(true);
    });
  }
});
