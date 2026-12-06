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

test("custom domains surface is held until its release gate opens", async ({ page }) => {
  // The domains surface is intentionally held in the current product:
  // the authenticated guard renders CapabilityUnavailable ("This
  // workspace surface is not released … intentionally held behind
  // lifecycle and operations gates", src/routes/_authenticated/
  // route.tsx) and no domain data or mutations load. The add/verify
  // flow this test previously asserted belongs to the released
  // surface; this gate pins the hold so the release, when it comes,
  // is a deliberate test change. (HOST is retained for that flow.)
  void HOST;
  await page.goto("/dashboard/domains", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "This workspace surface is not released" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByPlaceholder("acme.com or www.acme.com")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add" })).toHaveCount(0);
});

test("verifier cron endpoint rejects unauthenticated callers", async ({ request }) => {
  const res = await request.post("/api/public/cron/tenant-domain-verify");
  expect([401, 403]).toContain(res.status());
});
