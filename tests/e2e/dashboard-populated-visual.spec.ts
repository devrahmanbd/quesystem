import { expect, test } from "@playwright/test";

const fixtureQuery = "queVisualFixture=populated";
const visualArtifactsRoot = process.env.PLAYWRIGHT_ARTIFACTS_DIR ?? "tests/.artifacts";
const viewports = [
  { name: "mobile", width: 375, height: 812, mobile: true },
  { name: "tablet", width: 768, height: 1024, mobile: true },
  { name: "desktop", width: 1280, height: 900, mobile: false },
  { name: "wide", width: 1536, height: 960, mobile: false },
] as const;

test.describe("local populated dashboard visual fixture", () => {
  for (const viewport of viewports) {
    test(`${viewport.name} renders the populated deck and bookings table without mutations`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.mobile,
      });
      await context.addInitScript(() => {
        window.localStorage.setItem(
          "que_cookie_consent_v1",
          JSON.stringify({
            necessary: true,
            analytics: false,
            marketing: false,
            ts: Date.now(),
          }),
        );
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(String(error)));

      await page.goto(`/dashboard?${fixtureQuery}`, { waitUntil: "domcontentloaded" });
      await expect(page).not.toHaveURL(/\/auth(\?|$)/);
      await expect(page.locator("#workspace-main")).toBeVisible({ timeout: 20_000 });
      const workspaceHeading = page.getByRole("heading", { name: "Home", exact: true });
      await expect(workspaceHeading).toHaveCount(1);
      await expect(
        page.getByRole("heading", { name: "Today’s schedule", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Team on shift" })).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Atlas Preview Workspace", exact: true }),
      ).toHaveCount(0);
      await expect(page.getByText("Strategy session")).toBeVisible();

      const accountMenu = page.getByRole("button", { name: "Open account menu" });
      await accountMenu.click();
      const compactDensity = page.getByRole("radio", { name: "Compact" });
      await expect(compactDensity).toHaveAttribute("aria-checked", "false");
      await compactDensity.click();
      await expect(compactDensity).toHaveAttribute("aria-checked", "true");
      await expect(page.locator(".que-workspace")).toHaveAttribute("data-density", "compact");
      await accountMenu.click();
      await page.screenshot({
        path: `${visualArtifactsRoot}/visual-regression/populated-${viewport.name}-decision-deck.png`,
        fullPage: false,
      });

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(overflow, `${viewport.name} populated dashboard must not overflow`).toBe(true);

      if (viewport.mobile) {
        const menuTrigger = page.getByRole("button", { name: "Open workspace navigation" });
        const menuBox = await menuTrigger.boundingBox();
        expect(
          Math.min(menuBox?.width ?? 0, menuBox?.height ?? 0),
          `${viewport.name} navigation trigger must be at least 44 px in each dimension`,
        ).toBeGreaterThanOrEqual(44);
        const dock = page.getByRole("navigation", { name: /daily workspace navigation/i });
        await expect(dock).toBeVisible();
        const bookingsLink = dock.getByRole("link", { name: "Bookings" });
        const dockBox = await bookingsLink.boundingBox();
        expect(
          dockBox?.height,
          `${viewport.name} dock target must be at least 48 px high`,
        ).toBeGreaterThanOrEqual(48);
        await expect(bookingsLink).toHaveAttribute("href", "/dashboard/bookings");
      } else {
        const sidebar = page.locator(".workspace-sidebar-v2").first();
        await expect(sidebar).toBeVisible();
        const bookingsLink = sidebar.getByRole("link", { name: "Bookings" });
        const sidebarBox = await bookingsLink.boundingBox();
        expect(
          sidebarBox?.height,
          `${viewport.name} sidebar destination must be at least 44 px high`,
        ).toBeGreaterThanOrEqual(44);
        await expect(bookingsLink).toHaveAttribute("href", "/dashboard/bookings");
      }

      await page.goto(`/dashboard/bookings?${fixtureQuery}`, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".workspace-bookings-header h1")).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Booking operations", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Reminder delivery", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Refresh booking operations summary" }),
      ).toBeVisible();
      if (viewport.mobile) {
        const mobileBookings = page.locator(".workspace-booking-mobile-list");
        await expect(mobileBookings.locator(".workspace-booking-mobile-card")).toHaveCount(3);
        await expect(
          mobileBookings.getByLabel(/preview status for preview customer a/i),
        ).toBeDisabled();
        await expect(mobileBookings.getByText("Preview customer A", { exact: true })).toBeVisible();
      } else {
        const bookingTable = page.locator(".workspace-booking-table");
        await expect(bookingTable.locator("tbody tr")).toHaveCount(3);
        await expect(
          bookingTable.getByLabel(/preview status for preview customer a/i),
        ).toBeDisabled();
        await expect(bookingTable.getByText("Preview customer A", { exact: true })).toBeVisible();
      }
      await page.screenshot({
        path: `${visualArtifactsRoot}/visual-regression/populated-${viewport.name}.png`,
        fullPage: false,
      });

      expect(pageErrors, `${viewport.name} populated dashboard browser errors`).toEqual([]);
      await context.close();
    });
  }
});
