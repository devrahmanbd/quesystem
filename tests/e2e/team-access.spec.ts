import { expect, test } from "@playwright/test";
import { signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

const email = process.env.QUE_E2E_DISPOSABLE_STAFF_EMAIL;
const password = process.env.QUE_E2E_DISPOSABLE_STAFF_PASSWORD;
test.use({ trace: "off", screenshot: "off", video: "off" });

test("owner links a persisted profile and unlink removes staff portal access", async ({
  browser,
}) => {
  test.skip(
    !email || !password,
    "Requires a disposable verified account without existing team access.",
  );
  test.setTimeout(120_000);
  const owner = await browser.newPage();
  const staff = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(owner, TENANT_A.ownerEmail);
  await owner.goto("/dashboard/staff");
  const tag = `QA team access ${Date.now()}`;
  const card = owner.locator("tr[data-team-row]").filter({ hasText: tag });
  const editor = owner.getByRole("dialog", { name: "Edit team member" });
  try {
    await owner.getByRole("button", { name: "Invite member" }).click();
    const create = owner.getByRole("dialog", { name: "Add team member" });
    await create.getByLabel("Display name").fill(tag);
    await create.getByRole("button", { name: "Create profile" }).click();
    await expect(card.getByText("Not linked", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: /^Edit / }).click();
    await editor.getByLabel("Title", { exact: true }).fill("QA edited role title");
    await editor.getByRole("button", { name: "Save changes" }).click();
    await expect(card).toContainText("QA edited role title");
    await editor.getByLabel("Existing QUE account email").fill(email!);
    await editor.getByRole("button", { name: "Link user", exact: true }).click();
    await expect(owner.getByText("Portal access linked", { exact: true })).toBeVisible();

    await signIn(staff, email!, password!);
    await staff.goto("/staff");
    await expect(staff.getByRole("heading", { name: "My Day", exact: true })).toBeVisible();
    await expect(staff.getByText(tag)).toBeVisible();
    await staff.goto("/staff/profile");
    await expect(staff.getByLabel("Title", { exact: true })).toHaveValue("QA edited role title");
    await owner.reload();
    await expect(card.getByText("Portal linked", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: /^Edit / }).click();
    await editor.getByRole("button", { name: "Unlink user" }).click();
    await expect(owner.getByText("Portal access unlinked", { exact: true })).toBeVisible();
    await staff.goto("/staff");
    await expect(staff.getByText("You're not linked to a team yet")).toBeVisible();
    await expect(staff.getByText(tag)).toHaveCount(0);
  } finally {
    if (await card.count()) {
      if (!(await editor.isVisible())) await card.getByRole("button", { name: /^Edit / }).click();
      await editor.getByRole("button", { name: "Remove", exact: true }).click();
      await editor.getByRole("button", { name: "Remove profile" }).click();
      await expect(card).toHaveCount(0);
    }
    await owner.close();
    await staff.close();
  }
});

test("owner uses their existing account for a professional profile", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, TENANT_A.ownerEmail);
  await page.goto("/dashboard/staff");
  const tag = `QA owner booking profile ${Date.now()}`;
  const card = page.locator("tr[data-team-row]").filter({ hasText: tag });
  const editor = page.getByRole("dialog", { name: "Edit team member" });

  try {
    await page.getByRole("button", { name: "Invite member" }).click();
    const create = page.getByRole("dialog", { name: "Add team member" });
    await create.getByLabel("Display name").fill(tag);
    await create.getByRole("button", { name: "Create profile" }).click();
    await expect(card.getByText("Not linked", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: /^Edit / }).click();
    await editor.getByRole("button", { name: "Use as my owner booking profile" }).click();

    await expect(editor.getByText("Linked to your owner account")).toBeVisible();
    await page.reload();
    await expect(card.getByText(/Owner profile/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Invite member" })).toBeVisible();

    await card.getByRole("button", { name: /^Edit / }).click();
    await editor.getByRole("button", { name: "Unlink user" }).click();
    await expect(card.getByText("Not linked", { exact: true })).toBeVisible();
    await editor.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("button", { name: "Invite member" })).toBeVisible();
  } finally {
    if (await card.count()) {
      if (!(await editor.isVisible())) await card.getByRole("button", { name: /^Edit / }).click();
      await editor.getByRole("button", { name: "Remove", exact: true }).click();
      await editor.getByRole("button", { name: "Remove profile" }).click();
      await expect(card).toHaveCount(0);
    }
  }
});
