/**
 * Public booking page smoke (FS-6).
 *
 * The sixth smoke surface: the seed tenant's public booking page must
 * load and render a real booking surface (services / availability),
 * not an error page. Until this spec existed the public book page had
 * no current browser evidence at all (Phase 6 gap G6).
 *
 * Run via scripts/run-e2e-verification.sh against a staging-config
 * preview; verdicts and skip accounting are the runner's job.
 */
import { test, expect } from "@playwright/test";
import { TENANT_A } from "./fixtures/tenants";

async function preAcceptCookies(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    } catch {
      /* Storage may be unavailable (private mode / quota); the consent seed is best-effort. */
    }
  });
}

test.describe("Public booking page smoke", () => {
  test("the seed tenant's book page renders a booking surface", async ({ page }) => {
    await preAcceptCookies(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    await page.goto(`/u/${TENANT_A.slug}/book`, { waitUntil: "domcontentloaded" });

    // The booking surface: service choices and/or time slots, and
    // positively not a not-found / error surface.
    const body = page.locator("body");
    await expect(body).not.toContainText(/404|page not found|tenant not found/i, {
      timeout: 15_000,
    });
    await expect(body).toContainText(/book|service|select a time|available/i, {
      timeout: 15_000,
    });
    // At least one interactive booking element (a service, a day, or a
    // time slot) must be present — text alone could be a landing page.
    const interactive = page.locator(
      "button, a[href], [role='button'], input[type='radio'], input[type='checkbox']",
    );
    expect(await interactive.count()).toBeGreaterThan(0);

    await page.screenshot({ path: test.info().outputPath("public-booking.png") });
    expect(pageErrors, `uncaught page errors: ${pageErrors.join(" | ")}`).toEqual([]);
  });
});
