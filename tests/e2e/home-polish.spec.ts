import { expect, test } from "@playwright/test";

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
  { name: "wide desktop", width: 1536, height: 960 },
] as const;

test.describe("Signal Atlas public home polish", () => {
  for (const viewport of viewports) {
    test(`${viewport.name} keeps the hero readable and within the viewport`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(String(error)));

      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { name: /run the work behind every booking/i }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: /get started/i }).first()).toBeVisible();
      await expect(page.getByText(/real operating surface/i).first()).toBeVisible();

      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveText(/skip to content/i);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(overflow, `${viewport.name} home page must not horizontally overflow`).toBe(true);
      expect(pageErrors, `${viewport.name} home browser errors`).toEqual([]);
    });
  }
});
