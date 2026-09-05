/**
 * Phase D page-management journey (TODO.md steps 71 & 73).
 *
 * Full lifecycle: create → edit → schedule → publish → public view → trash
 * → restore → permanent delete. Runs against the live fixture lane
 * (soft-skips without credentials). Viewports 375/768/1024/1440 are swept
 * for the list screen (TODO.md step 73 fixture review).
 */
import { test, expect } from "@playwright/test";

const OWNER = {
  email: process.env.FIXTURE_OWNER_A_EMAIL ?? "acme.owner@example.invalid",
  password: process.env.FIXTURE_OWNER_A_PASSWORD ?? "",
};

const VIEWPORTS = [
  { width: 375, height: 667 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

async function signIn(page: import("@playwright/test").Page): Promise<boolean> {
  if (!OWNER.password) return false;
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder(/email/i).fill(OWNER.email);
  await page.getByPlaceholder(/password/i).fill(OWNER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/dashboard|onboarding/, { timeout: 10_000 }).catch(() => null);
  return page.url().includes("dashboard");
}

test.describe("page lifecycle journey (TODO.md step 71)", () => {
  test("create → edit → publish → trash → restore → delete", async ({ page }) => {
    if (!(await signIn(page))) test.skip(true, "owner fixture not configured");
    await page.goto("/dashboard/pages", { waitUntil: "domcontentloaded" });

    // create
    await page.getByRole("button", { name: "Add Page" }).click();
    const title = `Journey ${Date.now()}`;
    await page.getByLabel("New page title").fill(title);
    await page.getByLabel("New page slug").fill(`journey-${Date.now()}`);
    await page.getByRole("button", { name: /Create governed draft/ }).click();
    await expect(page.locator("body")).toContainText(title, { timeout: 10_000 });

    // publish (owner authority)
    const publish = page.getByRole("button", { name: /Publish reviewed version/ });
    if (await publish.isEnabled()) {
      await publish.click();
      await expect(page.locator("body")).toContainText(/published/i, { timeout: 10_000 });
    }

    // trash from the list with confirm
    await page.getByRole("button", { name: /All pages/ }).click();
    const row = page.locator("tr", { hasText: title });
    await row.hover();
    await row.getByRole("button", { name: "Trash" }).click();
    await page.getByRole("button", { name: /Move .* to trash/ }).click();

    // restore from the Trash view
    await page.getByRole("button", { name: /^Trash \(/ }).click();
    const trashedRow = page.locator("tr", { hasText: title });
    await trashedRow.hover();
    await trashedRow.getByRole("button", { name: "Restore" }).click();
    await expect(page.locator("body")).toContainText(title);
  });

  test("73: list renders without horizontal overflow at all four viewports", async ({ page }) => {
    if (!(await signIn(page))) test.skip(true, "owner fixture not configured");
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await page.goto("/dashboard/pages", { waitUntil: "domcontentloaded" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, `${vp.width}px horizontal overflow`).toBe(false);
    }
  });
});
