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

// The console's content gate is has_role(super_admin) AND the code-level
// admin email whitelist (checkIsAdmin, src/lib/admin.functions.ts). The
// super.json persona (admin@test.local) holds the role but is not
// whitelisted, so it only ever sees the Restricted-area page; the
// platform.json persona (admin@qubickle.com) satisfies both checks.
test.use({ storageState: "tests/.artifacts/platform.json" });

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

    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot(`admin-${bp.name}.png`, {
      maxDiffPixelRatio: 0.02,
    });
  });
}

test("sticky tab header stays pinned while scrolling", async ({ page }) => {
  // The seeded console content is ~601px tall, so at 844px the page never
  // scrolls and the sticky bar (top-0 container) can never engage. A 400px
  // viewport gives ~200px of real scroll — past the bar's natural offset —
  // and the pinned select settles at the viewport top (measured y≈8).
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("/admin", { waitUntil: "domcontentloaded" });
  // exact: the substring match also resolves to the "Admin sections"
  // tablist; the sticky element under test is the Section <select>.
  const select = page.getByLabel("Section", { exact: true });
  await expect(select).toBeVisible();
  const initialBox = await select.boundingBox();
  await page.mouse.move(195, 200);
  await page.mouse.wheel(0, 600);
  const afterBox = await select.boundingBox();
  // The select should remain within the top viewport region (<= 120px from top).
  expect(afterBox?.y ?? 999).toBeLessThanOrEqual(120);
  expect(initialBox && afterBox).toBeTruthy();
});
