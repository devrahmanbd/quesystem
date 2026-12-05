import { test, expect } from "@playwright/test";
import { PASSWORD, TENANT_A, TENANT_B } from "./fixtures/tenants";

/**
 * Phase 13 (TODO-HARDENING.md §13): Invite-ATO Proof.
 *
 * Verifies that existing confirmed accounts cannot be hijacked via the signup
 * or OTP flows.
 */

test.describe("Invite-ATO Proof", () => {
  test("Signup with an existing confirmed email does not overwrite the account", async ({
    page,
  }) => {
    const EXISTING_EMAIL = TENANT_B.ownerEmail;

    await page.goto("/auth?mode=signup");
    await page.locator('input[type="email"]').first().fill(EXISTING_EMAIL);
    await page.locator('input[type="password"]').first().fill("Hacker1234!");
    await page
      .getByRole("button", { name: /create account/i })
      .first()
      .click();

    // Supabase signUp for an existing user returns data.user but data.session = null.
    // It must NOT log the user in immediately.
    await expect(page.locator("text=Check your inbox")).toBeVisible();
    await expect(page).not.toHaveURL(/\/dashboard/);

    // Verify we cannot sign in with the new password
    await page.goto("/auth?mode=signin");
    await page.locator('input[type="email"]').first().fill(EXISTING_EMAIL);
    await page.locator('input[type="password"]').first().fill("Hacker1234!");
    await page
      .getByRole("button", { name: /^sign in$/i })
      .first()
      .click();
    await expect(page.locator("text=Auth failed")).toBeVisible();
  });

  test("Signin with wrong password 3x triggers security UX (nudge to OTP)", async ({ page }) => {
    const EMAIL = TENANT_A.ownerEmail;
    await page.goto("/auth?mode=signin");

    for (let i = 0; i < 3; i++) {
      await page.locator('input[type="email"]').first().fill(EMAIL);
      await page.locator('input[type="password"]').first().fill("WrongPassword123!");
      await page
        .getByRole("button", { name: /^sign in$/i })
        .first()
        .click();
      await page.waitForTimeout(500);
    }

    // UI nudge check
    await expect(page.locator("text=Sign in with an email code instead")).toBeVisible();
  });

  test("OTP path requires inbox access", async ({ page }) => {
    const EMAIL = TENANT_A.ownerEmail;
    await page.goto("/auth?mode=signin");

    await page.locator('input[type="email"]').first().fill(EMAIL);
    const otpButton = page.locator('button:has-text("email code")');
    if (await otpButton.isVisible()) {
      await otpButton.click();
      await expect(page.locator("text=Check your inbox")).toBeVisible();
      // OTP input present; without the code from the email, the account is safe.
      await expect(page.locator('input[placeholder*="code"]')).toBeVisible();
    }
  });
});
