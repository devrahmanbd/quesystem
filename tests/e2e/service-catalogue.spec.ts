import { expect, test } from "@playwright/test";
import { preAcceptCookies, signIn } from "./fixtures/auth";
import { TENANT_A } from "./fixtures/tenants";

test("owner service visibility and price changes reach public booking", async ({ browser }) => {
  test.skip(process.env.QUE_E2E_MUTABLE_SERVICE_CATALOGUE !== "1", "Requires an approved mutable staging catalogue.");
  test.setTimeout(60_000);
  const owner = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await preAcceptCookies(visitor);
  await signIn(owner, TENANT_A.ownerEmail);
  await owner.goto("/dashboard/services");
  const marker = `QA service ${Date.now()}`;
  const card = owner.locator("article").filter({ hasText: marker });
  const edit = owner.getByRole("dialog", { name: "Edit service" });
  const booking = `/u/${TENANT_A.slug}/book`;
  const publicService = visitor.getByRole("heading", { name: marker, exact: true });

  async function openEditor() {
    await card.locator(".workspace-service-card__summary").click();
    await expect(edit).toBeVisible();
  }

  async function closeEditor() {
    if (await edit.isVisible()) {
      await owner.keyboard.press("Escape");
      await expect(edit).toBeHidden();
    }
  }

  try {
    await owner.getByRole("button", { name: "New service" }).click();
    const create = owner.getByRole("dialog", { name: "New service" });
    await create.getByLabel("Name", { exact: true }).fill(marker);
    await create.getByLabel("Duration (min)").fill("35");
    await create.getByLabel("Price (cents)").fill("2400");
    await create.getByRole("button", { name: "Create service" }).click();
    await expect(card).toContainText("35 min");
    await visitor.goto(booking);
    await expect(publicService).toBeVisible();

    await openEditor();
    await edit.getByLabel("Duration (min)").fill("45");
    await edit.getByLabel("Price (cents)").fill("3200");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(card).toContainText("45 min");
    await closeEditor();

    await openEditor();
    await edit.getByRole("checkbox", { name: "Active", exact: true }).uncheck();
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(card).toContainText("Inactive");
    await closeEditor();
    await visitor.reload();
    await expect(publicService).toHaveCount(0);

    await owner.reload();
    await openEditor();
    await expect(edit.getByLabel("Duration (min)")).toHaveValue("45");
    await expect(edit.getByLabel("Price (cents)")).toHaveValue("3200");
    await edit.getByRole("checkbox", { name: "Active", exact: true }).check();
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(card.getByText("Active", { exact: true })).toBeVisible();
    await closeEditor();
    await visitor.reload();
    await expect(publicService).toBeVisible();
  } finally {
    if (await card.count()) {
      await closeEditor();
      await openEditor();
      await edit.getByRole("button", { name: "Delete", exact: true }).click();
      await edit.getByRole("button", { name: "Delete service" }).click();
      await expect(card).toHaveCount(0);
    }
    await owner.close();
    await visitor.close();
  }
});
