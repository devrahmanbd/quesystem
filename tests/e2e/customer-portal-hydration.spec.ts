import { expect, test } from "@playwright/test";
import { TENANT_A } from "./fixtures/tenants";
import { signIn } from "./fixtures/auth";

test.use({ deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu" });

test("a signed-in customer can load and reload the tenant account without hydration errors", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await signIn(page, TENANT_A.customerEmail!);

  const portal = `/u/${TENANT_A.slug}/account`;
  let historyRequests = 0;
  const bookingsEndpoint = /\/rest\/v1\/bookings\?/;
  await page.route(bookingsEndpoint, async route => {
    if (!new URL(route.request().url()).searchParams.has("customer_account_id")) {
      return route.continue();
    }
    historyRequests++;
    if (historyRequests === 1) return route.fulfill({ status: 400, json: { message: "Unavailable" } });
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
  await page.route(bookingsEndpoint, async route => {
    const params = new URL(route.request().url()).searchParams;
    if (!params.has("customer_account_id")) return route.continue();
    const offset = Number(params.get("offset") ?? 0);
    requestedOffsets.push(offset);
    const size = offset === 0 ? 20 : 1;
    return route.fulfill({
      status: 200,
      headers: { "access-control-expose-headers": "content-range", "content-range": `${offset}-${offset + size - 1}/21` },
      json: Array.from({ length: size }, (_, index) => ({
        id: `fixture-${offset + index + 1}`,
        scheduled_at: "2026-11-29T12:00:00.000Z",
        status: "confirmed",
        services: { name: `Fixture booking ${offset + index + 1}` },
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
