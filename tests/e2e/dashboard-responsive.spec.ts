import { expect, test } from "@playwright/test";

const OWNER = {
  email: process.env.E2E_OWNER_EMAIL ?? "owner-a@test.lovable.dev",
  password: process.env.E2E_OWNER_PASSWORD ?? "Test1234!",
};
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
    await page
      .getByLabel(/password/i)
      .first()
      .fill(OWNER.password);
    await page
      .getByRole("button", { name: /^sign in$/i })
      .first()
      .click();
    await page.waitForURL(/\/(dashboard|admin)/, { timeout: 30_000 });
    await context.storageState({ path: ownerStatePath });
  });

  for (const viewport of viewports) {
    test(`${viewport.name} keeps workspace navigation truthful during setup`, async ({
      browser,
    }) => {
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
      const decisionDeck = page.getByText(/choose the work that moves today/i);
      const runway = page.getByRole("heading", { name: /build the workspace that runs your day/i });
      const unlinked = page.getByRole("heading", { name: /your workspace is not ready yet/i });
      const recoveryState = page.getByRole("button", { name: /try again/i });
      // The current Today composition for a verified workspace is the
      // Home surface (H1 "Home", renamed from "Business overview" in
      // the Stitch polish); it is the verified-workspace state the
      // branches below key on, alongside the older DecisionDeck marker.
      const overview = page.getByRole("heading", { name: /^(business overview|home)$/i });
      const renderedState = decisionDeck.or(runway).or(unlinked).or(recoveryState).or(overview);
      await expect(renderedState).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText(/workspace access pending/i)).toHaveCount(0);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(overflow, `${viewport.name} viewport must not horizontally overflow`).toBe(true);

      const isFirstRun = await runway.isVisible();
      const isUnlinked = await unlinked.isVisible();
      const hasVerifiedWorkspace = !isFirstRun && !isUnlinked && !(await recoveryState.isVisible());

      if (isFirstRun) {
        const workspaceName = page.getByLabel(/workspace name/i);
        await expect(workspaceName).toBeVisible();
        await expect(page.getByLabel(/your booking address/i)).toBeVisible();
        await workspaceName.fill("Northstar Studio");
        await expect(page.getByLabel(/your booking address/i)).toHaveValue(/northstar-studio/);
        await page.getByText("A small team", { exact: true }).click();
        await expect(page.getByRole("radio", { name: /a small team/i })).toBeChecked();
        await expect(page.getByRole("button", { name: /create my workspace/i })).toBeVisible();
      }

      if (viewport.mobile && hasVerifiedWorkspace) {
        const dock = page.getByRole("navigation", { name: /daily workspace navigation/i });
        await expect(dock).toBeVisible();
        await expect(dock.getByRole("link", { name: "Bookings" })).toBeVisible();
        await dock.getByRole("link", { name: "Bookings" }).click();
        await expect(page).toHaveURL(/\/dashboard\/bookings/);
      } else if (viewport.mobile) {
        await expect(
          page.getByRole("navigation", { name: /daily workspace navigation/i }),
        ).toHaveCount(0);
      } else if (hasVerifiedWorkspace) {
        await expect(page.locator(".workspace-sidebar-v2").first()).toBeVisible();
        await expect(
          page.getByRole("navigation", { name: /daily workspace navigation/i }),
        ).toBeHidden();
      } else {
        await expect(page.locator(".workspace-sidebar-v2")).toHaveCount(0);
        await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toHaveCount(0);
        await expect(
          page.getByRole("navigation", { name: /daily workspace navigation/i }),
        ).toHaveCount(0);
      }

      expect(pageErrors, `${viewport.name} dashboard browser errors`).toEqual([]);
      await context.close();
    });
  }
});
