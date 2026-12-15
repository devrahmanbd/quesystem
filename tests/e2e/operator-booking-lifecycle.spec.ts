import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

const tag = process.env.QUE_E2E_OPERATOR_BOOKING_TAG;
test.use({ timezoneId: "Pacific/Honolulu", viewport: { width: 1440, height: 900 } });

test("owner decisions refresh booking history and Calendar", async ({ browser }) => {
  test.setTimeout(120_000);
  test.skip(!tag, "Requires tagged pending and confirmed disposable bookings.");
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
  // A no-show row's table action becomes the Recover link, so its
  // history drawer is reached through the mobile card's Details
  // action instead — same drawer, same history assertion.
  await expect(
    owner.getByRole("link", { name: `Recover booking for ${tag} 1`, exact: true }),
  ).toBeVisible();
  await owner.setViewportSize({ width: 390, height: 844 });
  await owner
    .locator("article")
    .filter({ hasText: `${tag} 1` })
    .getByRole("button", { name: `View details for ${tag} 1`, exact: true })
    .click();
  drawer = owner.getByRole("dialog").filter({
    has: owner.getByRole("region", { name: "Booking history" }),
  });
  await expect(drawer).toBeVisible();
  await expect(history().getByText(/Confirmed → No show/i)).toBeVisible();
  await owner.setViewportSize({ width: 1440, height: 900 });
  await owner.goto("/dashboard/calendar");
  await owner
    .getByRole("group", { name: "Calendar view" })
    .getByRole("button", { name: "Agenda" })
    .click();
  const agenda = owner.locator(".ws-cal__agenda");
  // The provisioner places these bookings later today, or tomorrow
  // afternoon when run late in the company day; step the agenda
  // forward until their day is selected.
  for (let step = 0; step < 3; step++) {
    if (
      await agenda
        .getByText(`${tag} 0`, { exact: true })
        .isVisible()
        .catch(() => false)
    ) {
      break;
    }
    await owner.getByRole("button", { name: "Next day" }).click();
    await owner.waitForTimeout(500);
  }
  await expect(agenda.getByText(`${tag} 0`, { exact: true })).toBeVisible();
  await expect(agenda.getByText(`${tag} 1`, { exact: true })).toBeVisible();
  await owner.close();
});
