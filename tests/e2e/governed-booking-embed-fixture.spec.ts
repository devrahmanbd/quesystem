import { expect, test } from "@playwright/test";

const DASHBOARD_FIXTURE_PATH = "/dashboard/embed?queVisualFixture=populated";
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
  await expect(page.getByTestId("governed-booking-embed-fixture")).toBeVisible({ timeout: 10_000 });
  return faults;
}

test.describe("governed booking embed console — local fixture only", () => {
  test("keeps publication disclosure and all mutation controls inert on desktop", async ({
    page,
  }) => {
    const faults = await openFixture(page);

    await expect(
      page.getByRole("heading", { name: "Publish an approved booking frame" }),
    ).toBeVisible();
    await expect(
      page.getByText("Preview data is read-only; mutations are disabled."),
    ).toBeVisible();
    await expect(
      page.getByText(
        /No analytics, provider, webhook, queue, DNS, form, or outbound request is triggered/,
      ),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Create governed embed" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Copy iframe snippet" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Revoke publication" })).toBeDisabled();
    expect(faults).toEqual([]);
  });

  test("keeps the governed publication summary readable without horizontal overflow at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const faults = await openFixture(page);

    const fixture = page.getByTestId("governed-booking-embed-fixture");
    await expect(fixture).toBeVisible();
    await expect(page.getByRole("heading", { name: "Publications" })).toBeVisible();
    await expect(page.getByText("https://book.atlas.example")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy iframe snippet" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(faults).toEqual([]);
  });
});
