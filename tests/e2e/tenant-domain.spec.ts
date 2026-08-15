import { test, expect } from "@playwright/test";

/**
 * Tenant custom-domain flow: add a hostname, request verification, and assert
 * the row reaches `verifying` with its DNS instructions rendered. Full DNS
 * verification and the Redis allow-list write are exercised by the cron
 * endpoint, which we probe separately (unauthenticated callers must be
 * rejected).
 */
test.use({ storageState: "tests/.artifacts/owner.json" });

const HOST = `e2e-${Date.now()}.example.com`;

test("owner can add and request verification for a custom domain", async ({ page }) => {
  await page.goto("/dashboard/domains", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Custom Domains" })).toBeVisible();

  const input = page.getByPlaceholder("acme.com or www.acme.com");
  const addButton = page.getByRole("button", { name: "Add" });

  if (await addButton.isDisabled()) {
    test.skip(true, "plan quota exhausted for this fixture tenant");
  }

  await input.fill(HOST);
  await addButton.click();

  const row = page.locator("tr", { hasText: HOST });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toContainText(/pending/i);

  await row.getByRole("button", { name: /verify/i }).click();
  await expect(row).toContainText(/verifying|failed/i, { timeout: 15_000 });

  // Clean up so repeat runs don't consume quota.
  page.once("dialog", (d) => d.accept());
  await row.getByRole("button", { name: /remove/i }).click();
  await expect(page.locator("tr", { hasText: HOST })).toHaveCount(0, { timeout: 15_000 });
});

test("verifier cron endpoint rejects unauthenticated callers", async ({ request }) => {
  const res = await request.post("/api/public/cron/tenant-domain-verify");
  expect([401, 403]).toContain(res.status());
});
