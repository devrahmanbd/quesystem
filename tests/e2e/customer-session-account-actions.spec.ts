import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

const scheduledAt = process.env.QUE_E2E_SESSION_BOOKING_AT;
const offeredDate = process.env.QUE_E2E_SESSION_OFFERED_DATE;

test.use({ timezoneId: "Pacific/Honolulu" });

test("the linked customer can manage a disposable booking from the account", async ({ page }) => {
  test.skip(!scheduledAt || !offeredDate, "Requires a linked pending staging booking and a date with offered times");

  // The scenario consumes its fixture by cancelling it. Block auth and
  // mutations to any backend other than the staging environment.
  const stageHost = "staging-supabase.qubickle.com";
  await page.route(/\/auth\/v1\/|\/rest\/v1\/rpc\//, async route => {
    if (new URL(route.request().url()).hostname !== stageHost) {
      await route.abort();
      return;
    }
    await route.continue();
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, TENANT_A.customerEmail!);
  const accountPath = `/u/${TENANT_A.slug}/account`;
  await page.goto(accountPath);
  const at = (stamp: string) => page.getByRole("listitem").filter({
    has: page.locator(`time[datetime="${stamp}"]`),
  });
  const booking = at(scheduledAt!);
  const dialog = page.getByRole("dialog");
  await expect(booking.getByText("Pending confirmation", { exact: true })).toBeVisible();
  await booking.getByRole("button", { name: "Confirm booking" }).click();
  await dialog.getByRole("button", { name: "Confirm booking" }).click();
  await expect(booking.getByText("Confirmed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(booking.getByText("Confirmed", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await booking.getByRole("button", { name: "Reschedule" }).click();
  await dialog.getByLabel("New appointment date").fill(offeredDate!);
  const offered = dialog.getByRole("radio").first();
  await expect(offered).toBeVisible();
  const newTime = (await offered.getAttribute("value"))!;
  await offered.check();
  await dialog.getByRole("button", { name: "Save new time" }).click();
  const movedBooking = at(newTime);
  await expect(movedBooking.getByText("Pending confirmation", { exact: true })).toBeVisible();
  await page.reload();
  await expect(movedBooking.getByText("Pending confirmation", { exact: true })).toBeVisible();

  await movedBooking.getByRole("button", { name: "Cancel booking" }).click();
  const cancel = dialog.getByRole("button", { name: "Cancel booking" });
  await expect(cancel).toBeDisabled();
  await dialog.getByLabel("Cancellation reason").fill("Phase 01 disposable frontend fixture");
  await cancel.click();
  await expect(movedBooking.getByText("Cancelled", { exact: true })).toBeVisible();
  await page.reload();
  await expect(movedBooking.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(movedBooking.getByRole("button")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(new URL(page.url()).pathname).toBe(accountPath);
});
