/**
 * Locations containment — browser-behavior regression coverage (F-1).
 *
 * History: tests/unit/dashboard-shell-containment-contract.test.ts
 * pinned the Locations table's source text (aria-label="Locations
 * table", a min-width table inside an overflow-x-auto scroller). The
 * visual source-of-truth reconciliation (afb7fb82) rewrote the route
 * as a responsive directory, so the pin failed on wording while
 * saying nothing about behavior (finding F-1, docs/regressions.md
 * 2026-11-27). Codex verified the rendered behavior from populated
 * captures at five viewports (long unbroken address stayed within
 * the row and the page width; the directory reflows instead of
 * scrolling horizontally) and asked for the stale assertion to be
 * replaced with a browser assertion covering long content, with the
 * viewport, row and keyboard-reachable editor usable at 375px and
 * 390px as well as desktop.
 *
 * This spec is that replacement. It creates a location whose name
 * and address are long unbroken strings, then asserts at the same
 * five viewports Codex captured:
 *   - the row renders with the long content present;
 *   - the row's box stays inside the viewport width;
 *   - the page itself never overflows horizontally;
 *   - the row is keyboard-focusable and Enter opens the editor.
 * The temporary location is removed at the end (the same
 * create/remove flow Codex exercised manually on staging).
 */
import { test, expect, type Page } from "@playwright/test";

// Session comes from the setup project's owner state: this spec's
// subject is the locations directory, not sign-in, and every UI
// sign-in draws on the auth guard's 5-per-15-min budget for that
// email+IP, which the full suite exhausted in CI (run 47639297748).
test.use({ storageState: "tests/.artifacts/owner.json" });

test.setTimeout(180_000);

const LONG_NAME = `${"A".repeat(108)} Location`;
const LONG_ADDRESS = "B".repeat(180);
const NAME_PROBE = LONG_NAME.slice(0, 32);

const VIEWPORTS = [
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "390x844", width: 390, height: 844 },
  { name: "375x812", width: 375, height: 812 },
] as const;

async function expectNoPageOverflow(page: Page) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    m.scrollWidth,
    `page scrolls horizontally: scrollWidth=${m.scrollWidth} innerWidth=${m.innerWidth}`,
  ).toBeLessThanOrEqual(m.innerWidth + 1);
}

test.describe("locations containment (F-1)", () => {
  test("long unbroken content stays contained and the editor is keyboard-reachable at five viewports", async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard/locations");
    await expect(page.getByRole("heading", { name: /^locations$/i })).toBeVisible();
    // Directory or empty state — either proves the read settled.
    await page.waitForSelector(".business-location-directory, .business-module-empty", {
      timeout: 30_000,
    });

    // Create the probe location with long unbroken name + address.
    await page.getByRole("button", { name: "Add location" }).first().click();
    await page.getByLabel(/location name/i).fill(LONG_NAME);
    await page.getByLabel(/^street address/i).fill(LONG_ADDRESS);
    const timezone = page.getByLabel("Time zone");
    const save = page.getByRole("button", { name: "Save location" });
    await timezone.fill("Invalid/TimeZone");
    await expect(timezone).toHaveAttribute("aria-invalid", "true");
    await expect(save).toBeDisabled();
    await timezone.fill("Asia/Dhaka");
    await save.click();

    const row = page.locator(".business-location-row", { hasText: NAME_PROBE }).first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText(LONG_ADDRESS.slice(0, 32));

    // Containment at every captured viewport.
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await expect(row, `row visible at ${vp.name}`).toBeVisible();
      const box = await row.boundingBox();
      expect(box, `row has a box at ${vp.name}`).not.toBeNull();
      expect(box!.x, `row left edge at ${vp.name}`).toBeGreaterThanOrEqual(0);
      expect(
        box!.x + box!.width,
        `row right edge within viewport at ${vp.name}`,
      ).toBeLessThanOrEqual(vp.width + 1);
      await expectNoPageOverflow(page);
      if (vp.width === 1440 || vp.width === 390) {
        await page.screenshot({ path: testInfo.outputPath(`locations-${vp.width}.png`) });
      }
    }

    // Keyboard reachability at the narrowest viewport: the row is a
    // real button — focus lands on it and Enter opens the editor.
    await page.setViewportSize({ width: 375, height: 812 });
    await row.focus();
    await expect(row).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Edit location" })).toBeFocused({
      timeout: 15_000,
    });
    await page.getByLabel("Active location").uncheck();
    await save.click();
    await expect(row).toContainText("Inactive", { timeout: 15_000 });
    await page.reload();
    await expect(row).toContainText("Inactive", { timeout: 15_000 });
    await page.getByLabel("Location status").selectOption("inactive");
    await row.click();
    await page.getByLabel("Active location").check();
    await save.click();
    await expect(row).toHaveCount(0, { timeout: 15_000 });
    await page.getByLabel("Location status").selectOption("active");
    await expect(row).toContainText("Active", { timeout: 15_000 });

    // Delete the test location in another tab, then try the stale editor.
    await row.click();
    const otherTab = await page.context().newPage();
    try {
      await otherTab.goto("/dashboard/locations");
      await otherTab.locator(".business-location-row", { hasText: NAME_PROBE }).first().click();
      await otherTab.getByRole("button", { name: "Remove location" }).click();
      await otherTab.getByRole("button", { name: "Confirm removal" }).click();
      await expect(otherTab.locator(".business-location-row", { hasText: NAME_PROBE })).toHaveCount(
        0,
        { timeout: 30_000 },
      );

      await save.click();
      await expect(
        page.getByRole("region", { name: "Edit location" }).getByRole("alert"),
      ).toContainText("This location was removed");
      await expect(row).toHaveCount(0);
    } finally {
      await otherTab.close();
    }
  });
});

test("owner can reach Business Settings and discard an unsaved profile edit", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard/locations");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings$/);
  const businessName = page.getByLabel("Business name", { exact: true });
  await expect(businessName).not.toHaveValue("");
  const storedName = await businessName.inputValue();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await businessName.fill("Unsaved business profile test");
  await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(businessName).toHaveValue(storedName);
  await expect(page.getByRole("heading", { name: "Business hours" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("owner-business-settings-1440.png") });
});

test("owner filters booking reports and downloads the selected range", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard/reports");
  await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
  await page.getByLabel("Date range").selectOption("7");
  await expect(
    page.getByRole("region", { name: "Booking volume over time" }).getByRole("meter"),
  ).toHaveCount(7);
  await expect(
    page.getByRole("region", { name: "Status distribution and attendance" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  await expect((await download).suggestedFilename()).toMatch(
    /^que-bookings-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  await page.screenshot({ path: testInfo.outputPath("owner-reports-1440.png") });
});
