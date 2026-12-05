import { expect, test } from "@playwright/test";

const DASHBOARD_FIXTURE_PATH = "/dashboard/communications?queVisualFixture=populated";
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
  await expect(page.getByTestId("governed-communications-fixture")).toBeVisible({
    timeout: 10_000,
  });
  return faults;
}

test.describe("governed communication-intent console — local fixture only", () => {
  test("states that delivery is disabled and exposes no communication mutation on desktop", async ({
    page,
  }) => {
    const faults = await openFixture(page);

    await expect(
      page.getByRole("heading", { name: "Lifecycle intent, not delivery" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Delivery remains disabled" })).toBeVisible();
    await expect(
      page.getByText(
        /no identity, no customer data, no mutable identifiers, and no delivery action/i,
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        /No provider, credential, message, recipient, action token, queue, call, webhook, or retry is present/i,
      ),
    ).toBeVisible();
    await expect(page.getByText("Booking created")).toBeVisible();
    await expect(page.getByText("Booking rescheduled")).toBeVisible();
    await expect(
      page.getByTestId("governed-communications-fixture").getByRole("button"),
    ).toHaveCount(0);
    expect(faults).toEqual([]);
  });

  test("keeps redacted intent state readable without horizontal overflow at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const faults = await openFixture(page);

    const fixture = page.getByTestId("governed-communications-fixture");
    await expect(fixture).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recent intent state" })).toBeVisible();
    await expect(page.getByText("delivery disabled", { exact: true }).first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(faults).toEqual([]);
  });
});
