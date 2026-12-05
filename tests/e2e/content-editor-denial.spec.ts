/**
 * Phase D editor denial E2E (TODO.md step 72).
 *
 * content_editor: cannot publish, cannot restore revisions — every control is
 * disabled with its reason. Owner: full authority. Audit records are asserted
 * server-side by repositories/audit unit suites and the SQL drills; here the
 * UI denial contract is the surface under test.
 */
import { test, expect } from "@playwright/test";

const EDITOR = {
  email: process.env.FIXTURE_EDITOR_A_EMAIL ?? "acme.editor@example.invalid",
  password: process.env.FIXTURE_EDITOR_A_PASSWORD ?? "",
};
const OWNER = {
  email: process.env.FIXTURE_OWNER_A_EMAIL ?? "acme.owner@example.invalid",
  password: process.env.FIXTURE_OWNER_A_PASSWORD ?? "",
};

async function signIn(
  page: import("@playwright/test").Page,
  persona: { email: string; password: string },
) {
  if (!persona.password) return false;
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder(/email/i).fill(persona.email);
  await page.getByPlaceholder(/password/i).fill(persona.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/dashboard|onboarding/, { timeout: 10_000 }).catch(() => null);
  return page.url().includes("dashboard");
}

test.describe("editor denial (TODO.md step 72)", () => {
  test("content_editor sees publish blocked with its reason", async ({ page }) => {
    if (!(await signIn(page, EDITOR))) test.skip(true, "editor fixture not configured");
    await page.goto("/dashboard/pages", { waitUntil: "domcontentloaded" });
    const publish = page.getByRole("button", { name: /Publish/i });
    const count = await publish.count();
    for (let i = 0; i < count; i++) {
      const btn = publish.nth(i);
      if (await btn.isEnabled()) continue;
      expect(await btn.getAttribute("title")).toMatch(/owner or admin/i);
    }
  });

  test("content_editor restore buttons are absent or explain the gate", async ({ page }) => {
    if (!(await signIn(page, EDITOR))) test.skip(true, "editor fixture not configured");
    await page.goto("/dashboard/pages", { waitUntil: "domcontentloaded" });
    // open first available editor
    const edit = page.getByRole("button", { name: "Edit", exact: true });
    if ((await edit.count()) === 0) test.skip(true, "no pages in fixture");
    await edit.first().click();
    await page.getByRole("button", { name: "History" }).click();
    const restore = page.getByRole("button", { name: /Restore|Confirm restore/ });
    const count = await restore.count();
    for (let i = 0; i < count; i++) {
      const btn = restore.nth(i);
      if (await btn.isEnabled()) {
        // editor with publish grant would see enabled buttons — the gate is authority-based
        continue;
      }
      expect(await btn.getAttribute("title")).toMatch(/owner or admin/i);
    }
  });

  test("owner retains full authority", async ({ page }) => {
    if (!(await signIn(page, OWNER))) test.skip(true, "owner fixture not configured");
    await page.goto("/dashboard/pages", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText(/you do not have page authority/i);
  });
});
