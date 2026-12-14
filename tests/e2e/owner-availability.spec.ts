import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

const staffId = process.env.QUE_E2E_AVAILABILITY_STAFF_ID;
test.use({ timezoneId: "Pacific/Honolulu", viewport: { width: 390, height: 844 } });

test("owner can add, change and remove staff time off in the company time zone", async ({
  page,
}) => {
  test.skip(
    !staffId,
    "Requires a disposable staging team member or the designated staging staff fixture.",
  );
  await signIn(page, TENANT_A.ownerEmail);
  await page.goto("/dashboard/staff-overrides");
  await expect(page).toHaveURL(/\/dashboard\/availability$/);
  await expect(page.getByRole("heading", { name: "Availability", exact: true })).toBeVisible();
  const chooseStaff = page
    .getByRole("region", { name: "Choose a staff member" })
    .getByRole("combobox");
  await chooseStaff.selectOption(staffId!);
  const panel = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Time off", exact: true }) });
  await expect(panel.getByText(/use the company time zone/)).toBeVisible();
  await expect(panel.getByText(/use the company time zone/)).not.toContainText("Pacific/Honolulu");
  const marker = `QA time off ${Date.now()}`;
  await panel.getByRole("button", { name: "Add entry" }).click();
  await panel.getByLabel("Starts").fill("2027-01-15T07:13");
  await panel.getByLabel("Ends").fill("2027-01-15T08:14");
  await panel.getByLabel("Reason").fill(marker);
  await panel.getByRole("button", { name: "Save entry" }).click();
  const row = panel.getByRole("listitem").filter({ hasText: marker });
  await expect(row).toContainText("2027-01-15 07:13");
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(panel.getByLabel("Starts")).toHaveValue("2027-01-15T07:13");
  await panel.getByLabel("Ends").fill("2027-01-15T08:29");
  await panel.getByRole("button", { name: "Save entry" }).click();
  await expect(row).toContainText("2027-01-15 08:29");

  await page.reload();
  await chooseStaff.selectOption(staffId!);
  await expect(row).toContainText("2027-01-15 07:13");
  await expect(row).toContainText("2027-01-15 08:29");
  await row.getByRole("button", { name: "Remove", exact: true }).click();
  await row.getByRole("button", { name: "Confirm removal" }).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await chooseStaff.selectOption(staffId!);
  await expect(panel.getByRole("button", { name: "Add entry" })).toBeVisible();
  await expect(row).toHaveCount(0);
});
