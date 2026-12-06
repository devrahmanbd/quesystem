import { expect, test } from "@playwright/test";
import { TENANT_A } from "./fixtures/tenants";
import { signIn } from "./fixtures/auth";

test.use({ deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu" });

test("a signed-in customer can load and reload the tenant account without hydration errors", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page, TENANT_A.customerEmail!);

  const portal = `/u/${TENANT_A.slug}/account`;
  let historyRequests = 0;
  const bookingsEndpoint = /\/rest\/v1\/rpc\/list_customer_account_bookings$/;
  await page.route(bookingsEndpoint, async (route) => {
    historyRequests++;
    if (historyRequests === 1)
      return route.fulfill({ status: 400, json: { message: "Unavailable" } });
    return route.continue();
  });
  await page.goto(portal);
  await expect(page.getByRole("region", { name: "Booking account" })).toBeVisible();
  await expect(page.getByText("Booking history is unavailable.")).toBeVisible();
  await page.getByRole("button", { name: "Retry booking history" }).click();
  await expect.poll(() => historyRequests).toBeGreaterThan(1);
  await expect(page.getByText("Booking history is unavailable.")).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("customer-portal-1440.png"),
    mask: [page.locator("header p"), page.locator("input"), page.locator("li")],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your bookings" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("customer-portal-390.png"),
    mask: [page.locator("header p"), page.locator("input"), page.locator("li")],
  });
  await page.getByRole("region", { name: "Booking account" }).screenshot({
    path: testInfo.outputPath("customer-portal-binding-390.png"),
  });
  // Pagination is exercised with a bounded fixture so the shared staging tenant
  // does not need 21 new bookings or a permanent change to its history.
  await page.unroute(bookingsEndpoint);
  const requestedOffsets: number[] = [];
  await page.route(bookingsEndpoint, async (route) => {
    const { _offset: offset } = route.request().postDataJSON();
    requestedOffsets.push(offset);
    const size = offset === 0 ? 21 : 1;
    return route.fulfill({
      status: 200,
      json: Array.from({ length: size }, (_, index) => ({
        id: `12345678-0000-4000-8000-${String(offset + index + 1).padStart(12, "0")}`,
        scheduledAt: "2026-11-29T12:00:00.000Z",
        status: "completed",
        serviceName: `Fixture booking ${offset + index + 1}`,
        staffNames: [],
        version: 1,
        confirmDeadline: null,
        timezone: "UTC",
        actions: [],
        lateCancellation: false,
      })),
    });
  });
  await page.reload();
  const pagination = page.getByRole("navigation", { name: "Booking history pages" });
  await expect(page.getByText("Fixture booking 20", { exact: true })).toBeVisible();
  await expect(page.getByText("Fixture booking 21", { exact: true })).toHaveCount(0);
  await pagination.getByRole("button", { name: "Next bookings" }).click();
  await expect(page.getByText("Fixture booking 21", { exact: true })).toBeVisible();
  await expect(pagination.getByRole("button", { name: "Next bookings" })).toBeDisabled();
  await pagination.getByRole("button", { name: "Previous bookings" }).click();
  await expect(page.getByText("Fixture booking 20", { exact: true })).toBeVisible();
  expect(requestedOffsets).toContain(20);
  expect(errors).toEqual([]);
});
