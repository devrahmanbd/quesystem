import { expect, test } from "@playwright/test";

const OWNER = { email: "owner-a@test.lovable.dev", password: "Test1234!" };
const ownerStatePath = "tests/.artifacts/dashboard-responsive-owner.json";

const viewports = [
  { name: "mobile", width: 375, height: 812, mobile: true },
  { name: "tablet", width: 768, height: 1024, mobile: true },
  { name: "desktop", width: 1280, height: 900, mobile: false },
  { name: "wide desktop", width: 1536, height: 960, mobile: false },
] as const;

test.describe.serial("dashboard responsive workspace", () => {
  test("signs in with the isolated owner fixture", async ({ page, context }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    });
    await page.goto("/auth");
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await page.getByLabel(/email/i).first().fill(OWNER.email);
    await page.getByLabel(/password/i).first().fill(OWNER.password);
    await page.getByRole("button", { name: /^sign in$/i }).first().click();
    await page.waitForURL(/\/(dashboard|admin)/, { timeout: 30_000 });
    await context.storageState({ path: ownerStatePath });
  });

  for (const viewport of viewports) {
    test(`${viewport.name} preserves a usable daily workspace`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.mobile,
        storageState: ownerStatePath,
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(String(error)));

      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page).not.toHaveURL(/\/auth(\?|$)/);
      await expect(page.locator("#workspace-main")).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByText(
          /choose the work that moves today|workspace access could not be verified|your account has not been linked to a workspace yet/i,
        ),
      ).toBeVisible({ timeout: 20_000 });

      const recoveryState = page.getByRole("button", { name: /try again/i });
      const dailyAction = page.getByRole("link", { name: /plan availability/i });
      const unlinkedState = page.getByText(/your account has not been linked to a workspace yet/i);
      await expect(recoveryState.or(dailyAction).or(unlinkedState)).toBeVisible();
      await expect(page.getByText(/workspace access pending/i)).toHaveCount(0);

      if (viewport.name === "mobile") {
        await expect(page.locator(".workspace-mobile-dock")).toBeVisible();
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(overflow, `${viewport.name} viewport must not horizontally overflow`).toBe(true);

      if (viewport.mobile) {
        const dock = page.getByRole("navigation", { name: /daily workspace navigation/i });
        await expect(dock).toBeVisible();
        await expect(dock.getByRole("link", { name: "Bookings" })).toBeVisible();
        await dock.getByRole("link", { name: "Bookings" }).click();
        await expect(page).toHaveURL(/\/dashboard\/bookings/);
      } else {
        await expect(page.locator(".workspace-rail").first()).toBeVisible();
        await expect(page.getByRole("navigation", { name: /daily workspace navigation/i })).toBeHidden();
      }

      expect(pageErrors, `${viewport.name} dashboard browser errors`).toEqual([]);
      await context.close();
    });
  }
});
