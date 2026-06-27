import { test, expect } from "@playwright/test";

/**
 * Responsive visual regression for the super admin console.
 * Snapshots the dashboard at mobile, tablet, and desktop breakpoints so
 * future edits cannot silently break the sticky tab header, pill bar, or
 * paginated tables.
 *
 * Run `npx playwright test admin-responsive --update-snapshots` to refresh
 * baselines after intentional layout changes.
 */

const BREAKPOINTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

test.use({ storageState: "tests/.artifacts/super.json" });

for (const bp of BREAKPOINTS) {
  test(`admin console @ ${bp.name} (${bp.width}x${bp.height})`, async ({ page }) => {
    await page.setViewportSize({ width: bp.width, height: bp.height });
    await page.goto("/admin", { waitUntil: "domcontentloaded" });

    // Wait for the main heading to confirm the console hydrated.
    await expect(page.getByRole("heading", { name: /super admin console/i })).toBeVisible();

    // Reduce motion / hide volatile elements (timestamps) to keep snapshots stable.
    await page.addStyleTag({
      content: `
        *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
        [data-volatile], time { visibility: hidden !important; }
      `,
    });

    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot(
      `admin-${bp.name}.png`,
      { maxDiffPixelRatio: 0.02 },
    );
  });
}

test("sticky tab header stays pinned while scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin", { waitUntil: "domcontentloaded" });
  const select = page.getByLabel("Section");
  await expect(select).toBeVisible();
  const initialBox = await select.boundingBox();
  await page.mouse.wheel(0, 600);
  const afterBox = await select.boundingBox();
  // The select should remain within the top viewport region (<= 120px from top).
  expect(afterBox?.y ?? 999).toBeLessThanOrEqual(120);
  expect(initialBox && afterBox).toBeTruthy();
});
