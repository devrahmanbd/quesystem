import { expect, test } from "@playwright/test";

const DASHBOARD_FIXTURE_PATH = "/dashboard/reliability?queVisualFixture=populated";
const LOCAL_BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL ?? process.env.BASE_URL ?? "http://localhost:3000";

async function openFixture(page: import("@playwright/test").Page) {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") faults.push(message.text());
  });
  await page.addInitScript(() => window.localStorage.setItem("que.cookie-consent", "essential"));
  await page.goto(new URL(DASHBOARD_FIXTURE_PATH, LOCAL_BASE_URL).toString());
  await expect(page.getByTestId("governed-dr-health-fixture")).toBeVisible({ timeout: 10_000 });
  return faults;
}

test.describe("governed disaster-recovery health console — local fixture only", () => {
  test("discloses unknown evidence and read-only boundaries on desktop", async ({ page }) => {
    const faults = await openFixture(page);

    await expect(
      page.getByRole("heading", { name: "Recovery health, without control" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Unknown recovery evidence" })).toBeVisible();
    await expect(
      page.getByText(/aggregate, redacted evidence and no operational identifiers or controls/i),
    ).toBeVisible();
    await expect(
      page.getByText(/cannot start a backup, restore, drill, WAL update, or alert/i),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Evidence by service tier" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recent recorded drills" })).toBeVisible();
    await expect(page.getByTestId("governed-dr-health-fixture").getByRole("button")).toHaveCount(0);
    expect(faults).toEqual([]);
  });

  test("keeps redacted reliability evidence readable without horizontal overflow at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const faults = await openFixture(page);

    const fixture = page.getByTestId("governed-dr-health-fixture");
    await expect(fixture).toBeVisible();
    await expect(
      page.getByText(
        /Preview values are aggregate only and deliberately include unknown and stale states/i,
      ),
    ).toBeVisible();
    await expect(
      page.getByText(/No drill can be started, repeated, or modified from this fixture/i),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(faults).toEqual([]);
  });
});
