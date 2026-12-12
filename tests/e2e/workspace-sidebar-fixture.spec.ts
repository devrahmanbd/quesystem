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
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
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

async function expectContainedDesktopSidebar(
  page: Page,
  viewport: { width: number; height: number },
) {
  await page.setViewportSize(viewport);
  await openPopulatedWorkspace(page);

  const sidebar = page.locator(".workspace-sidebar-v2");
  const main = page.locator("#workspace-main");

  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Bookings" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Recovery" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Locations" })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Reports" })).toHaveCount(0);
  await expect(page.locator(".workspace-sidebar-v2__sheet")).toHaveCount(0);
  await expect
    .poll(() =>
      main.evaluate((element) => {
        const sidebarElement = document.querySelector(".workspace-sidebar-v2");
        const workspaceHeading = element.querySelector("h1");
        if (!sidebarElement || !workspaceHeading) return false;
        const sidebarRect = sidebarElement.getBoundingClientRect();
        const headingRect = workspaceHeading.getBoundingClientRect();
        return headingRect.left >= sidebarRect.right - 1;
      }),
    )
    .toBe(true);
  await expectNoHorizontalOverflow(page);
}

test.describe("contained workspace sidebar populated fixture", () => {
  test("keeps the 1280px desktop sidebar outside the workspace content canvas", async ({
    page,
  }) => {
    await expectContainedDesktopSidebar(page, { width: 1280, height: 900 });
  });

  test("keeps the 1536px desktop sidebar outside the workspace content canvas", async ({
    page,
  }) => {
    await expectContainedDesktopSidebar(page, { width: 1536, height: 960 });
  });

  test("uses a focused mobile sidebar sheet alongside a touch-safe daily dock", async ({
    browser,
  }) => {
    for (const viewport of [
      { name: "mobile", width: 375, height: 812 },
      { name: "tablet", width: 768, height: 1024 },
    ]) {
      await test.step(viewport.name, async () => {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          isMobile: true,
        });
        const page = await context.newPage();
        try {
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
          expect(dockMetrics.every((metric) => metric.width >= 44 && metric.height >= 44)).toBe(
            true,
          );

          await expect(page.locator(".workspace-sidebar-v2")).toBeHidden();
          const mobileTrigger = page.getByRole("button", { name: "Open workspace navigation" });
          await mobileTrigger.focus();
          await page.keyboard.press("Enter");
          const dialog = page.locator(".workspace-sidebar-v2__sheet");
          await expect(dialog).toBeVisible();
          await expect(
            dialog.getByRole("navigation", { name: "Workspace navigation" }),
          ).toBeVisible();
          await expect(dialog.getByRole("link", { name: "Recovery" })).toBeVisible();
          await dialog.getByRole("button", { name: "Close" }).focus();
          await page.keyboard.press("Enter");
          await expect(dialog).toBeHidden();
          await expectNoHorizontalOverflow(page);
        } finally {
          await context.close();
        }
      });
    }
  });

  test("keeps the corrective sidebar calm when a user requests reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 812 });
    await openPopulatedWorkspace(page);

    await page.getByRole("button", { name: "Open workspace navigation" }).click();
    const navigator = page.locator(".workspace-sidebar-v2__sheet");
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
