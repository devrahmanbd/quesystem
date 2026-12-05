import { expect, test } from "@playwright/test";
import { preAcceptCookies, signIn } from "./fixtures/auth";
import { TENANT_A, TENANT_B } from "./fixtures/tenants";

const token = process.env.QUE_E2E_CUSTOMER_BOOKING_TOKEN;
const rescheduleDay = process.env.QUE_E2E_CUSTOMER_RESCHEDULE_DAY;

test.use({ trace: "off", screenshot: "off", video: "off", timezoneId: "Pacific/Honolulu" });

test("customer changes a disposable booking and sees authoritative status after reload", async ({
  browser,
}) => {
  test.skip(
    !token || !rescheduleDay,
    "Requires a disposable pending booking and an offered reschedule day in staging.",
  );
  const invalid = "00000000-0000-4000-8000-000000000000";

  const visitor = await browser.newPage();
  await preAcceptCookies(visitor);
  await visitor.goto(`/u/${TENANT_A.slug}/booking/${invalid}`);
  await expect(visitor.getByRole("heading", { name: "Booking not found" })).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Confirm booking" })).toHaveCount(0);
  await visitor.goto(`/u/${TENANT_B.slug}/booking/${token}`);
  await expect(visitor.getByRole("heading", { name: "Booking not found" })).toBeVisible();
  await expect(visitor.getByRole("heading", { name: "Your booking", exact: true })).toHaveCount(0);
  await visitor.close();

  const customer = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(customer, TENANT_A.customerEmail!);
  await customer.goto(`/u/${TENANT_A.slug}/booking/${token}`);
  await expect(customer.getByRole("heading", { name: "Your booking", exact: true })).toBeVisible();
  await customer.getByRole("button", { name: "Confirm booking" }).click();
  await expect(customer.getByText("Booking confirmed.", { exact: true })).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("This booking is confirmed.")).toBeVisible();

  await customer.getByLabel("New booking date").fill(rescheduleDay!);
  await customer.getByRole("button", { name: "Find times" }).click();
  const reschedule = customer.locator("section").filter({
    has: customer.getByRole("heading", { name: "Reschedule", exact: true }),
  });
  await reschedule
    .getByRole("button")
    .filter({ hasText: /\d:\d{2}/ })
    .first()
    .click();
  await expect(customer.getByText("Booking rescheduled.", { exact: true })).toBeVisible();

  customer.once("dialog", (dialog) => void dialog.accept());
  await customer.getByRole("button", { name: "Cancel booking" }).click();
  await expect(customer.getByText("Booking cancelled.", { exact: true })).toBeVisible();
  await customer.reload();
  await expect(customer.getByText("cancelled", { exact: true })).toBeVisible();
  await expect(customer.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  await expect(customer.getByRole("heading", { name: "Reschedule" })).toHaveCount(0);
  await customer.close();
});
