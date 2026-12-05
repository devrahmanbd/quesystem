import { expect, test } from "@playwright/test";

const DASHBOARD_FIXTURE_PATH = "/dashboard/pages?queVisualFixture=populated";
const LOCAL_BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

async function openFixture(page: import("@playwright/test").Page) {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") faults.push(message.text());
  });

  await page.addInitScript(() => {
    window.localStorage.setItem("que.cookie-consent", "essential");
  });
  await page.goto(new URL(DASHBOARD_FIXTURE_PATH, LOCAL_BASE_URL).toString());
  await expect(page.getByTestId("governed-pages-fixture")).toBeVisible({ timeout: 10_000 });
  return faults;
}

test.describe("governed page publishing review — local fixture only", () => {
  test("discloses the review and no-delivery boundary on desktop without a mutable command", async ({
    page,
  }) => {
    const faults = await openFixture(page);

    await expect(page.getByRole("heading", { name: "Governed pages" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Service overview" })).toBeVisible();
    await expect(page.getByText("Version 3 is awaiting an authorized publisher.")).toBeVisible();
    await expect(
      page.getByText("No newsletter, provider, webhook, queue, or external delivery is triggered."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Create governed draft" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Return to draft" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Publish reviewed version" })).toBeDisabled();
    expect(faults).toEqual([]);
  });

  test("keeps the review boundary readable and touch-reachable at a mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const faults = await openFixture(page);

    const fixture = page.getByTestId("governed-pages-fixture");
    await expect(fixture).toBeVisible();
    await expect(page.getByRole("list", { name: "Fixture pages" })).toBeVisible();
    await expect(page.getByRole("button", { name: /service overview/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish reviewed version" })).toBeVisible();
    await expect(
      page.getByText("Preview data is read-only; mutations are disabled."),
    ).toBeVisible();
    expect(faults).toEqual([]);
  });
});
