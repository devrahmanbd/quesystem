import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

test.use({ deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu" });

test("staff can reach their scheduling controls and read their queue in company time", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, TENANT_A.staffEmail!);
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "My profile and availability" }).click();
    await expect(page).toHaveURL(/\/staff$/);
    await expect(page.getByRole("heading", { name: "My queue", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Weekly availability" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "My time off" })).toBeVisible();
    const timeOffTimezone = await page.getByText(/Enter dates and times in the company time zone/).innerText();
    const timezone = timeOffTimezone.match(/\(([^)]+)\)/)?.[1];
    expect(timezone).toBeTruthy();
    expect(timezone).not.toBe("Pacific/Honolulu");
    await expect(page.getByText(`Times shown in ${timezone}`, { exact: true })).toBeVisible();
    const queue = page.locator("section").filter({
      has: page.getByRole("heading", { name: "My queue", exact: true }),
    });
    const appointment = queue.locator("time[datetime]").first();
    await expect(appointment).toBeVisible();
    const { apparentTime, expectedTime } = await appointment.evaluate((element, businessTimezone) => {
      const scheduledAt = new Date(element.getAttribute("datetime")!);
      const formatter = new Intl.DateTimeFormat(undefined, {
        hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: businessTimezone,
      });
      return { apparentTime: element.textContent, expectedTime: formatter.format(scheduledAt) };
    }, timezone);
    expect(apparentTime).toContain(expectedTime);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`staff-self-service-${width}.png`),
      mask: [page.getByRole("heading", { level: 1 }), page.locator("li"), page.locator("input")],
    });
  }
});
