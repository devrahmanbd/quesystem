import { expect, test, type Page } from "@playwright/test";

const populatedWorkspace = "/dashboard?queVisualFixture=populated";

async function openPopulatedWorkspace(page: Page) {
  const runtimeFaults: string[] = [];
  page.on("pageerror", (error) => runtimeFaults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeFaults.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "que_cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
    );
  });
  await page.goto(populatedWorkspace, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#workspace-main")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /atlas preview workspace/i })).toBeVisible();
  expect(
    runtimeFaults.some((fault) => /React error #520|is not iterable|tree hydrated/i.test(fault)),
    `dashboard emitted a React initialization fault:\n${runtimeFaults.join("\n")}`,
  ).toBe(false);
}

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    .toBe(true);
}

async function expectDesktopRouteAtlas(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await openPopulatedWorkspace(page);

  const trigger = page.getByRole("button", { name: "Browse workspace routes" });
  const main = page.locator("#workspace-main");

  await expect(trigger).toBeVisible();
  await expect(page.locator(".workspace-sidebar--desktop")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Move the work forward" })).toBeHidden();
  await expect
    .poll(() => main.evaluate((element) => element.getBoundingClientRect().left))
    .toBeLessThanOrEqual(2);
  await expectNoHorizontalOverflow(page);

  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Move the work forward" });
  const routes = dialog.getByRole("navigation", { name: "Workspace routes" });
  await expect(dialog).toBeVisible();
  await expect(routes.getByRole("link", { name: "Bookings" })).toBeVisible();
  await expect(routes.getByRole("link", { name: "Locations" })).toBeVisible();
  await expect(routes.getByText("Run the day")).toBeVisible();
  await expect(routes.getByText("Build the workspace")).toBeVisible();
  await dialog.getByRole("button", { name: "Close workspace navigator" }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expectNoHorizontalOverflow(page);
}

test.describe("workspace command bridge populated fixture", () => {
  test("keeps the 1280px desktop canvas full-width and opens a grouped route atlas", async ({
    page,
  }) => {
    await expectDesktopRouteAtlas(page, { width: 1280, height: 900 });
  });

  test("keeps the 1536px desktop canvas full-width and opens a grouped route atlas", async ({
    page,
  }) => {
    await expectDesktopRouteAtlas(page, { width: 1536, height: 960 });
  });

  test("uses the route atlas as a focused mobile sheet alongside a touch-safe daily dock", async ({
    page,
  }) => {
    for (const viewport of [
      { name: "mobile", width: 375, height: 812 },
      { name: "tablet", width: 768, height: 1024 },
    ]) {
      await test.step(viewport.name, async () => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await openPopulatedWorkspace(page);

        const dock = page.getByRole("navigation", { name: "Daily workspace navigation" });
        await expect(dock).toBeVisible();
        await expect(dock.getByRole("link")).toHaveCount(5);
        const dockMetrics = await dock.getByRole("link").evaluateAll((links) =>
          links.map((link) => {
            const rect = link.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
          }),
        );
        expect(dockMetrics.every((metric) => metric.width >= 44 && metric.height >= 44)).toBe(true);

        const mobileTrigger = page.getByRole("button", { name: "Browse workspace routes" });
        await mobileTrigger.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name: "Move the work forward" });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole("navigation", { name: "Workspace routes" })).toBeVisible();
        await expect(dialog.getByRole("link", { name: "Locations" })).toBeVisible();
        await dialog.getByRole("button", { name: "Close workspace navigator" }).focus();
        await page.keyboard.press("Enter");
        await expect(dialog).toBeHidden();
        await expectNoHorizontalOverflow(page);
      });
    }
  });

  test("keeps the command bridge calm when a user requests reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await openPopulatedWorkspace(page);

    await page.getByRole("button", { name: "Browse workspace routes" }).click();
    const navigator = page.getByRole("dialog", { name: "Move the work forward" });
    await expect(navigator).toBeVisible();
    await expect
      .poll(() =>
        navigator.evaluate((element) =>
          Number.parseFloat(getComputedStyle(element).transitionDuration),
        ),
      )
      .toBeLessThanOrEqual(0.01);
  });
});
