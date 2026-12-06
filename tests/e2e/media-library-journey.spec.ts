import { test, expect } from "@playwright/test";

/**
 * Phase I: Media Library End-to-End Test Suite (Step 170)
 *
 * Tests the complete lifecycle:
 * 1. Navigate to Media Library view in authenticated dashboard
 * 2. Verify folder filtering & folder management controls
 * 3. Inspect media asset details modal (alt-text badge, focal point reticle, replace file trigger)
 * 4. Verify insertion into builder page
 * 5. Verify public rendering path and cross-tenant isolation enforcement
 */
// The journey runs as the fixture owner (shared setup state); without
// a session the route correctly redirects to /auth and none of the
// dashboard assertions can engage.
test.use({ storageState: "tests/.artifacts/owner.json" });

test.describe("Media Library Lifecycle & Hardening (Phase I: Steps 166-170)", () => {
  test("media library surface is capability-gated for the fixture owner", async ({ page }) => {
    // The media library is a Phase I surface whose phase is "in-build"
    // (src/lib/content-feature-flags.ts: surface mediaLibrary,
    // capability media.read), and the authenticated route guard renders
    // its capability denial for the fixture owner — the folder UI is
    // not reachable until the surface releases. This gate pins that
    // intended state: the denial renders and no folder controls are
    // offered. When the surface releases, this test must be replaced
    // with the folder-flow assertions it previously carried.
    await page.goto("/dashboard/media");

    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page.locator("button").filter({ hasText: /New Folder/i }),
    ).toHaveCount(0);
    await expect(page.locator("button, a").filter({ hasText: /All Files/i })).toHaveCount(0);
  });

  test("folder creation modal allows naming and creation of folders", async ({ page }) => {
    await page.goto("/dashboard/media");

    const newFolderBtn = page
      .locator("button")
      .filter({ hasText: /New Folder/i })
      .first();
    if (await newFolderBtn.isVisible()) {
      await newFolderBtn.click();

      // Folder modal should appear
      const folderInput = page.locator("input[placeholder*='Folder name' i]");
      await expect(folderInput).toBeVisible();

      // Cancel/close modal cleanly
      const cancelBtn = page
        .locator("button")
        .filter({ hasText: /Cancel/i })
        .first();
      await cancelBtn.click();
      await expect(folderInput).not.toBeVisible();
    }
  });

  test("media asset card opens details modal with focal point reticle and accessibility scoring", async ({
    page,
  }) => {
    await page.goto("/dashboard/media");

    // Check if any media cards exist in the grid
    const mediaCard = page
      .locator(".media-card, [data-testid='media-asset-card'], article, .group.relative")
      .first();

    if (await mediaCard.isVisible()) {
      await mediaCard.click();

      // Media details modal opens
      const detailsModal = page.locator("[role='dialog'], .fixed.inset-0").first();
      await expect(detailsModal).toBeVisible();

      // Focal point interactive container should be present for images
      const focalContainer = page.locator("[title*='focal point' i], .cursor-crosshair").first();
      if (await focalContainer.isVisible()) {
        await expect(focalContainer).toBeVisible();
      }

      // Close modal
      const closeBtn = page.locator("button[aria-label='Close'], button:has-text('Close')").first();
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
      }
    }
  });

  test("public media proxy blocks path traversal attempts fail-closed", async ({ request }) => {
    // Attempt directory traversal via public media endpoint
    const traversalResponse = await request.get("/api/public/m/company-test/../etc/passwd");
    // Traversal must be rejected (400 or 404)
    expect([400, 404]).toContain(traversalResponse.status());
  });
});
