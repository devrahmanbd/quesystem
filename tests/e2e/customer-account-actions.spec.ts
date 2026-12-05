import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";

const email = process.env.CUSTOMER_ACTIONS_TEST_EMAIL;
const password = process.env.CUSTOMER_ACTIONS_TEST_PASSWORD;
const slug = process.env.CUSTOMER_ACTIONS_TEST_SLUG;
const service = process.env.CUSTOMER_ACTIONS_TEST_SERVICE;
const offeredDate = process.env.CUSTOMER_ACTIONS_TEST_LOCAL_DATE;

test.use({ deviceScaleFactor: 2, timezoneId: "Pacific/Honolulu" });

test("a linked customer manages a disposable booking from the account page", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(
    !email || !password || !slug || !service || !offeredDate,
    "Requires a disposable, linked pending booking with offered times",
  );
  const host = new URL(baseURL!).hostname;
  if (!/^(localhost|127\.0\.0\.1|staging\.qubickle\.com)$/.test(host)) {
    throw new Error("Customer account mutations require a local or staging fixture");
  }

  const historyResponses: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", async (response) => {
    if (response.url().endsWith("/rest/v1/rpc/list_customer_account_bookings") && response.ok()) {
      historyResponses.push(await response.text());
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, email!, password!);
  await page.goto(`/u/${slug}/account`);
  const row = page.getByRole("listitem").filter({ hasText: service! });
  await expect(row.getByText("Pending confirmation")).toBeVisible();
  await expect(row.getByText("Confirm by", { exact: false })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("account-desktop.png"), fullPage: true });

  await row.getByRole("button", { name: "Confirm booking" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Confirm your appointment", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Go back" }).click();
  await expect(row.getByText("Pending confirmation")).toBeVisible();
  await row.getByRole("button", { name: "Confirm booking" }).click();
  await dialog.getByRole("button", { name: "Confirm booking" }).click();
  await expect(row.getByText("Confirmed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(row.getByText("Confirmed", { exact: true })).toBeVisible();

  // Serve one older snapshot while keeping the real mutation and refresh path.
  await page.route(
    "**/rpc/list_customer_account_bookings",
    async (route) => {
      const response = await route.fetch();
      const bookings = await response.json();
      await route.fulfill({
        response,
        json: bookings.map((booking) =>
          booking.serviceName === service ? { ...booking, version: booking.version - 1 } : booking,
        ),
      });
    },
    { times: 1 },
  );
  await page.reload();
  await expect(row.getByText("Confirmed", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Cancel booking" }).click();
  await dialog.getByLabel("Cancellation reason").fill("Stale snapshot check");
  await dialog.getByRole("button", { name: "Cancel booking" }).click();
  const conflict = page.getByText("This booking or its availability changed.", { exact: false });
  await expect(conflict).toBeVisible();
  await expect(row.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(conflict).toBeHidden({ timeout: 10_000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("account-mobile.png"), fullPage: true });
  await row.getByRole("button", { name: "Reschedule" }).click();
  await dialog.getByLabel("New appointment date").fill(offeredDate!);
  const offered = dialog.getByRole("radio").first();
  await expect(offered).toBeVisible();
  const expectedTime = await offered.getAttribute("value");
  await offered.check();
  await page.screenshot({ path: testInfo.outputPath("account-reschedule-mobile.png") });
  await dialog.getByRole("button", { name: "Save new time" }).click();
  await expect(row.getByText("Pending confirmation")).toBeVisible();
  await page.reload();
  await expect(row.getByText("Pending confirmation")).toBeVisible();
  expect(Date.parse((await row.locator("time").first().getAttribute("datetime"))!)).toBe(
    Date.parse(expectedTime!),
  );

  await row.getByRole("button", { name: "Cancel booking" }).click();
  await expect(dialog.getByRole("button", { name: "Cancel booking" })).toBeDisabled();
  await dialog.getByLabel("Cancellation reason").fill("My schedule changed");
  await dialog.getByRole("button", { name: "Cancel booking" }).click();
  await expect(row.getByText("Cancelled", { exact: true })).toBeVisible();
  await page.reload();
  await expect(row.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(row.getByRole("button")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("account-cancelled-mobile.png"),
    fullPage: true,
  });

  expect(new URL(page.url()).pathname).toBe(`/u/${slug}/account`);
  expect(historyResponses.length).toBeGreaterThan(0);
  expect(historyResponses.join("\n")).not.toMatch(
    /management_token|customer_email|customer_phone|customer_name/i,
  );
  expect(errors).toEqual([]);
});
