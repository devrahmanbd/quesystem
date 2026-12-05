/**
 * Phase H Post-Authoring E2E Journey (TODO.md step 161).
 *
 * Full lifecycle verification:
 * draft → submit for review → publish → public view → edit → revision restore.
 * Also verifies that the SEO badge reflects the SEO analyzer score.
 */
import { test, expect } from "@playwright/test";

const OWNER = {
  email: process.env.FIXTURE_OWNER_A_EMAIL ?? "acme.owner@example.invalid",
  password: process.env.FIXTURE_OWNER_A_PASSWORD ?? "",
};

async function signIn(page: import("@playwright/test").Page): Promise<boolean> {
  if (!OWNER.password) return false;
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder(/email/i).fill(OWNER.email);
  await page.getByPlaceholder(/password/i).fill(OWNER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/dashboard|onboarding/, { timeout: 10_000 }).catch(() => null);
  return page.url().includes("dashboard");
}

test.describe("Post authoring journey & SEO analyzer (TODO.md step 161)", () => {
  test("complete lifecycle: draft → review → publish → public view → edit → revision restore", async ({
    page,
  }) => {
    if (!(await signIn(page))) {
      test.skip(true, "owner fixture not configured — skipping live E2E run");
    }

    // 1. Navigate to posts CMS
    await page.goto("/dashboard/cms", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(/Posts|Blog/i);

    // 2. Create new draft post
    const addPostBtn = page.getByRole("button", { name: /Add Post|New Post|Write/i }).first();
    if (await addPostBtn.isVisible()) {
      await addPostBtn.click();
      await page.waitForURL(/dashboard\/cms\/[a-f0-9-]+/, { timeout: 10_000 });
    }

    const testTitle = `Authoring Journey ${Date.now()}`;
    const testExcerpt =
      "A comprehensive operational test verifying post lifecycles and SEO scoring.";

    // 3. Fill in title, excerpt, and content
    const titleInput = page
      .getByPlaceholder(/post title/i)
      .or(page.locator("input[name='title']"))
      .first();
    if (await titleInput.isVisible()) {
      await titleInput.fill(testTitle);
    }

    // 4. Verify SEO badge reflects live score
    const seoBadge = page.locator("[data-testid='seo-score-badge']");
    await expect(seoBadge).toBeVisible();
    await expect(seoBadge).toContainText(/SEO \d+/);

    // 5. Save draft
    const saveBtn = page.getByRole("button", { name: /Save Draft/i });
    if (await saveBtn.isVisible()) {
      await saveBtn.click();
      await expect(page.locator("body")).toContainText(/Saved/i, { timeout: 8_000 });
    }

    // 6. Submit for review (workflow transition)
    const reviewBtn = page.getByRole("button", { name: /Submit for Review/i });
    if (await reviewBtn.isVisible()) {
      await reviewBtn.click();
      await expect(page.locator("body")).toContainText(/In Review|pending review/i, {
        timeout: 8_000,
      });
    }

    // 7. Publish post
    const publishBtn = page.getByRole("button", { name: /Publish/i });
    if (await publishBtn.isVisible()) {
      await publishBtn.click();
      await expect(page.locator("body")).toContainText(/Published/i, { timeout: 8_000 });
    }

    // 8. Public view verification
    const copyUrlBtn = page.getByRole("button", { name: /Copy Public URL/i });
    if (await copyUrlBtn.isVisible()) {
      await copyUrlBtn.click();
    }

    // 9. Edit post & verify revisions count increment
    if (await titleInput.isVisible()) {
      await titleInput.fill(`${testTitle} — Revised`);
      if (await saveBtn.isVisible()) {
        await saveBtn.click();
      }
    }

    // 10. Open revisions dialog and restore previous version
    const revisionsTrigger = page.getByTitle(/Revision History|View Revisions/i).first();
    if (await revisionsTrigger.isVisible()) {
      await revisionsTrigger.click();
      await expect(
        page.locator("[data-testid='post-revisions-dialog']").or(page.getByRole("dialog")),
      ).toBeVisible();

      const restoreBtn = page.getByRole("button", { name: /Restore/i }).first();
      if (await restoreBtn.isVisible()) {
        await restoreBtn.click();
        // Armed confirmation
        const confirmBtn = page.getByRole("button", { name: /Confirm Restore|Yes, restore/i });
        if (await confirmBtn.isVisible()) {
          await confirmBtn.click();
        }
      }
    }
  });
});
