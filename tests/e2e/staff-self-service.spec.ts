import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

test.use({ deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu" });

test("staff can reach their scheduling controls and read their queue in company time", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, TENANT_A.staffEmail!);
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/staff$/);
    await expect(page.getByRole("heading", { name: "My Day", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "My appointments today" })).toBeVisible();
    await page.getByRole("link", { name: "My Availability", exact: true }).last().click();
    await expect(page).toHaveURL(/\/staff\/availability$/);
    await expect(page.getByRole("heading", { name: "Weekly availability" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "My time off" })).toBeVisible();
    const timeOffTimezone = await page
      .getByText(/Enter dates and times in the company time zone/)
      .innerText();
    const timezone = timeOffTimezone.match(/\(([^)]+)\)/)?.[1];
    expect(timezone).toBeTruthy();
    expect(timezone).not.toBe("Pacific/Honolulu");
    await page.screenshot({
      path: testInfo.outputPath(`staff-availability-${width}.png`),
      mask: [page.getByRole("listitem"), page.locator("input")],
    });
    await page.goto("/dashboard/bookings");
    await expect(page).toHaveURL(/\/staff\/bookings$/);
    await expect(page.getByRole("heading", { name: "My Bookings", exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(0);
    const search = page.getByRole("searchbox", { name: "Search bookings" });
    await search.fill("no matching appointment 091453");
    await expect(page.getByText("No bookings match these filters.")).toBeVisible();
    await search.clear();
    await expect(page.getByText(`Times shown in ${timezone}`, { exact: true })).toBeVisible();
    const queue = page.locator("section").filter({
      has: page.getByRole("heading", { name: "My queue", exact: true }),
    });
    const appointment = queue.locator("time[datetime]").first();
    await expect(appointment).toBeVisible();
    const { apparentTime, expectedTime } = await appointment.evaluate(
      (element, businessTimezone) => {
        const scheduledAt = new Date(element.getAttribute("datetime")!);
        const formatter = new Intl.DateTimeFormat(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
          timeZone: businessTimezone,
        });
        return { apparentTime: element.textContent, expectedTime: formatter.format(scheduledAt) };
      },
      timezone,
    );
    expect(apparentTime).toContain(expectedTime);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const evidence = await page.screenshot({
      path: testInfo.outputPath(`staff-self-service-${width}.png`),
      mask: [queue.locator("[data-booking-private]")],
      maskColor: "#e5e7eb",
    });
    await testInfo.attach(`staff-bookings-${width}`, { body: evidence, contentType: "image/png" });
    await page.goto("/staff/services");
    await expect(page.getByRole("heading", { name: "My Services" })).toBeVisible();
    await expect(page.getByText(/\d+ services? for /)).toBeVisible();
    await expect(page.getByText("Your assigned services could not be loaded.")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: testInfo.outputPath(`staff-services-${width}.png`),
      mask: [page.getByText(/\d+ services? for /), page.getByRole("listitem")],
    });
    if (width === 1440) {
      await page.goto("/staff/calendar");
      await expect(page.getByRole("heading", { name: "My Calendar", exact: true })).toBeVisible();
      const dayHeadings = page.locator('h2[id^="staff-calendar-"]');
      await expect(dayHeadings).toHaveCount(1);
      await page.getByRole("button", { name: "Week", exact: true }).click();
      await expect(dayHeadings).toHaveCount(7);
      const startDate = await page.getByLabel("Start date").inputValue();
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByLabel("Start date")).not.toHaveValue(startDate);
      await page.getByRole("button", { name: "Today", exact: true }).click();
      await expect(page.getByLabel("Start date")).toHaveValue(startDate);
      await page.goto("/dashboard/customers");
      await expect(page).toHaveURL(/\/staff\/customers$/);
      await expect(page.getByRole("heading", { name: "Customers", exact: true })).toBeVisible();
      await page
        .getByRole("searchbox", { name: "Search customers" })
        .fill("no matching customer 091453");
      await expect(page.getByText("No customers match this search.")).toBeVisible();
      await page.goto("/staff/profile");
      await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
      await expect(page.getByLabel("Full name", { exact: true })).not.toHaveValue("");
      await expect(page.getByLabel("Work email", { exact: true })).toHaveValue(
        TENANT_A.staffEmail!,
      );
      await expect(page.getByRole("button", { name: "Save profile" })).toBeDisabled();
      await page.screenshot({
        path: testInfo.outputPath("staff-profile-1440.png"),
        mask: [
          page.locator("input"),
          page.locator("textarea"),
          page.getByRole("heading", { level: 2 }),
        ],
      });
    }
  }
});

test("assigned staff sees saved terminal statuses and can manage their own time off", async ({
  page,
}) => {
  const tag = process.env.QUE_E2E_OPERATOR_BOOKING_TAG;
  test.skip(!tag, "Requires the disposable owner lifecycle fixtures after their transitions.");
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, TENANT_A.staffEmail!);
  await page.goto("/staff/bookings");
  const queue = page.locator("section").filter({
    has: page.getByRole("heading", { name: "My queue", exact: true }),
  });
  const completed = queue.getByRole("listitem").filter({ hasText: `${tag} 0` });
  const noShow = queue.getByRole("listitem").filter({ hasText: `${tag} 1` });
  await expect(completed.getByText("completed", { exact: true })).toBeVisible();
  await expect(noShow.getByText("no show", { exact: true })).toBeVisible();
  await expect(completed.getByRole("button")).toHaveCount(0);
  await expect(noShow.getByRole("button")).toHaveCount(0);

  await page.goto("/staff/availability");
  const panel = page.locator("section").filter({
    has: page.getByRole("heading", { name: "My time off", exact: true }),
  });
  const marker = `QA self time off ${Date.now()}`;
  await panel.getByRole("button", { name: "Add entry" }).click();
  await panel.getByLabel("Starts").fill("2027-01-15T14:02");
  await panel.getByLabel("Ends").fill("2027-01-15T14:24");
  await panel.getByLabel("Reason").fill(marker);
  await panel.getByRole("button", { name: "Save entry" }).click();
  const record = panel.getByRole("listitem").filter({ hasText: marker });
  await expect(record).toContainText("2027-01-15 14:02");
  await page.reload();
  await expect(record).toContainText("2027-01-15 14:24");
  await record.getByRole("button", { name: "Remove", exact: true }).click();
  await record.getByRole("button", { name: "Confirm removal" }).click();
  await expect(record).toHaveCount(0);
  await page.reload();
  await expect(panel.getByRole("button", { name: "Add entry" })).toBeVisible();
  await expect(record).toHaveCount(0);
});

test("assigned staff confirms a booking and reads the persisted status", async ({ page }) => {
  const marker = process.env.QUE_E2E_STAFF_PENDING_BOOKING;
  test.skip(
    !marker,
    "Requires an assigned pending disposable fixture and the test staff's booking edit grant.",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, TENANT_A.staffEmail!);
  await page.goto("/staff/bookings");
  const row = page.getByRole("listitem").filter({ hasText: marker });
  await row.getByRole("button", { name: "Confirm appointment", exact: true }).click();
  await expect(row.getByRole("status")).toHaveText("Appointment updated.");
  await page.reload();
  await expect(row.getByText("confirmed", { exact: true })).toBeVisible();
  await expect(row.getByRole("button", { name: "Confirm appointment", exact: true })).toHaveCount(
    0,
  );
});
