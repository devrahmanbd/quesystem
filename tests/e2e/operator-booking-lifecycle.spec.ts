import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

const tag = process.env.QUE_E2E_OPERATOR_BOOKING_TAG;
test.use({ timezoneId: "Pacific/Honolulu", viewport: { width: 1440, height: 900 } });

test("owner decisions refresh booking history and Calendar", async ({ browser }) => {
  test.skip(!tag, "Requires tagged pending and confirmed disposable staging bookings.");
  const owner = await browser.newPage();
  await signIn(owner, TENANT_A.ownerEmail);
  await owner.goto("/dashboard/bookings");

  const openBooking = async (index: number) => {
    const detail = owner.locator(".workspace-booking-table").getByRole("button", {
      name: `View details for ${tag} ${index}`,
      exact: true,
    });
    await detail.click();
    const drawer = owner.getByRole("dialog").filter({
      has: owner.getByRole("region", { name: "Booking history" }),
    });
    await expect(drawer).toBeVisible();
    return drawer;
  };
  let drawer = await openBooking(0);
  const history = () => drawer.getByRole("region", { name: "Booking history" });
  await expect(history().getByText("No recorded history for this booking yet.")).toBeVisible();
  await drawer.getByRole("button", { name: "Confirm booking" }).click();
  await expect(drawer).toBeHidden();
  drawer = await openBooking(0);
  await expect(history().getByText(/Needs confirmation → Confirmed/)).toBeVisible();
  await drawer.getByRole("button", { name: "Mark completed" }).click();
  await expect(drawer).toBeHidden();
  drawer = await openBooking(0);
  await expect(history().getByText(/Confirmed → Completed/)).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).last().click();

  drawer = await openBooking(1);
  await drawer.getByRole("button", { name: "Mark no show" }).click();
  await expect(drawer).toBeHidden();
  drawer = await openBooking(1);
  await expect(history().getByText(/Confirmed → No show/i)).toBeVisible();
  await owner.goto("/dashboard/calendar");
  await owner
    .getByRole("group", { name: "Calendar view" })
    .getByRole("button", { name: "Agenda" })
    .click();
  const agenda = owner.locator(".ws-cal__agenda");
  await expect(agenda.getByText(`${tag} 0`, { exact: true })).toBeVisible();
  await expect(agenda.getByText(`${tag} 1`, { exact: true })).toBeVisible();
  await owner.close();
});
