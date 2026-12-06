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
  await expect.poll(async () => (await select.boundingBox())?.y ?? 0).toBeGreaterThan(120);
  await page.mouse.move(195, 200);
  await page.mouse.wheel(0, 600);
  // Chromium can dispatch a wheel event before the compositor applies its
  // scroll, and under load the scroll can take well past expect.poll's
  // default 5s timeout to land (the flaky read was y=208, the pre-scroll
  // position). Wait for the scroll position itself to settle — scrollY
  // unchanged across consecutive animation frames — before asserting,
  // using the suite's waitForFunction settle pattern with its 15s timeout.
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        let last = window.scrollY;
        let stableFrames = 0;
        const tick = () => {
          if (window.scrollY === last) {
            stableFrames += 1;
          } else {
            last = window.scrollY;
            stableFrames = 0;
          }
          if (window.scrollY > 0 && stableFrames >= 3) {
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
  await expect
    .poll(async () => (await select.boundingBox())?.y ?? 999, { timeout: 15_000 })
    .toBeLessThanOrEqual(120);
});
