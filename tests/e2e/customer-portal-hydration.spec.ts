import { expect, test } from "@playwright/test";
import { PASSWORD, TENANT_A } from "./fixtures/tenants";

test.use({ deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu" });

test("a signed-in customer can load and reload the tenant account without hydration errors", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/auth");
  const email = page.locator('input[type="email"]').first();
  if (!(await email.isVisible())) {
    await page.getByRole("button", { name: /^Sign in$/i }).first().click();
  }
  await email.fill(TENANT_A.customerEmail!);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL(/\/dashboard/);

  const portal = `/u/${TENANT_A.slug}/account`;
  await page.goto(portal);
  await expect(page.getByRole("region", { name: "Booking account" })).toBeVisible();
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
  expect(errors).toEqual([]);
});
