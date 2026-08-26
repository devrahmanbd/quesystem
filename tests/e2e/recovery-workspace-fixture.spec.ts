import { expect, test } from "@playwright/test";

const recoveryWorkspace = "/dashboard/recovery?queVisualFixture=populated";

async function openRecoveryWorkspace(page: import("@playwright/test").Page) {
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
  await page.goto(recoveryWorkspace, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Recovery", exact: true })).toBeVisible({
    timeout: 20_000,
  });
  expect(
    runtimeFaults.some((fault) => /React error #520|is not iterable|tree hydrated/i.test(fault)),
    `Recovery workspace emitted a React initialization fault:\n${runtimeFaults.join("\n")}`,
  ).toBe(false);
}

test.describe("recovery workspace populated fixture", () => {
  test("renders the governed queue and its automation boundary", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openRecoveryWorkspace(page);

    await expect(page.getByText("Owner-only · Read only")).toBeVisible();
    await expect(page.getByText("Active queue")).toBeVisible();
    await expect(page.getByText("Follow up on a missed strategy session")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Manual review only" })).toBeVisible();
    await expect(
      page.getByText(/Messaging, booking changes, retries, replay, and task closure/i),
    ).toBeVisible();
    await expect(page.getByText("Keep booked time from quietly slipping away.")).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("recovery-workspace-desktop.png"),
      fullPage: true,
    });
  });

  test("contains the recovery queue at a phone width", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openRecoveryWorkspace(page);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      )
      .toBe(true);
    await expect(page.getByText("Follow up on a missed strategy session")).toBeVisible();
  });
});
