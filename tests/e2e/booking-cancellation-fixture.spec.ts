import { expect, test } from "@playwright/test";

const DASHBOARD_FIXTURE_PATH = "/dashboard/bookings?queVisualFixture=populated";
// No hardcoded origin: relative navigation resolves against the config
// baseURL (use.baseURL), like every other spec. The previous
// PLAYWRIGHT_BASE_URL ?? http://localhost:3000 default pointed at a port
// nothing serves in CI and failed with ERR_CONNECTION_REFUSED.

async function openFixture(page: import("@playwright/test").Page) {
  const faults: string[] = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") faults.push(message.text());
  });

  await page.addInitScript(() => {
    window.localStorage.setItem("que.cookie-consent", "essential");
  });
  await page.goto(DASHBOARD_FIXTURE_PATH);
  await expect(page.getByRole("heading", { name: "Bookings" })).toBeVisible({
    timeout: 10_000,
  });
  return faults;
}

test.describe("manager booking cancellation confirmation — local fixture only", () => {
  test("discloses the destructive boundary without a mutable request on desktop", async ({
    page,
  }) => {
    const faults = await openFixture(page);

    const mobileList = page.locator(".workspace-booking-mobile-list");
    const table = page.locator(".workspace-booking-table");
    await expect(mobileList).toBeHidden();
    await expect(table).toBeVisible();
    const cancel = table.getByLabel("Cancel Preview customer A");
    await expect(cancel).toBeEnabled();
    await cancel.click();

    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cancel this appointment?" })).toBeVisible();
    await expect(
      page.getByText(
        "It does not notify the customer, change a calendar, or trigger a provider action.",
      ),
    ).toBeVisible();

    const reason = page.getByLabel("Reason for cancellation");
    await reason.fill("Customer requested a later appointment.");
    await expect(page.getByRole("button", { name: "Cancel appointment" })).toBeDisabled();
    await page.getByRole("button", { name: "Keep booking" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    expect(faults).toEqual([]);
  });

  test("keeps the confirmed cancellation boundary reachable at a mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const faults = await openFixture(page);

    const mobileList = page.locator(".workspace-booking-mobile-list");
    const table = page.locator(".workspace-booking-table");
    await expect(mobileList).toBeVisible();
    await expect(table).toBeHidden();
    await mobileList.getByRole("button", { name: /cancel preview customer a/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Reason for cancellation")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Keep booking" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel appointment" })).toBeDisabled();
    expect(faults).toEqual([]);
  });
});
