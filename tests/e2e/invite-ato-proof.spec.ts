import { test, expect, type Page } from "@playwright/test";
import { TENANT_A, TENANT_B } from "./fixtures/tenants";
import { preAcceptCookies } from "./fixtures/auth";

/**
 * Phase 13 (TODO-HARDENING.md §13): Invite-ATO Proof.
 *
 * Verifies that existing confirmed accounts cannot be hijacked via the signup
 * or OTP flows.
 *
 * Re-pinned to the current /auth implementation (src/routes/auth.tsx):
 * the page mounts on a chooser ("Create your account" / "Sign in") —
 * ?mode= only presets state, it does not reveal the form. Sign-in
 * failures toast the raw GoTrue error on the first attempt; at 2+
 * failures the password form locks behind a persistent banner
 * ("Password sign-in is temporarily locked…") and the toast becomes
 * the email-code nudge. The email-code flow lives behind "Trouble
 * signing in? Email me a login" → "6-digit code", landing on an
 * "Enter your code" view whose input is labelled "Six-digit
 * verification code". The ATO protections themselves are unchanged.
 */

async function openAuthForm(page: Page, mode: "signup" | "signin") {
  // The cookie-consent bar overlays the bottom of the auth panel and
  // intercepts clicks on the form's lower controls.
  await preAcceptCookies(page);
  await page.goto("/auth");
  await page
    .getByRole("button", { name: mode === "signup" ? /create your account/i : /^sign in$/i })
    .first()
    .click();
  await expect(page.locator('input[type="email"]').first()).toBeVisible();
}

async function fillCredentials(page: Page, email: string, password: string) {
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
}

test.describe("Invite-ATO Proof", () => {
  test("Signup with an existing confirmed email does not overwrite the account", async ({
    page,
  }) => {
    const EXISTING_EMAIL = TENANT_B.ownerEmail;

    await openAuthForm(page, "signup");
    await fillCredentials(page, EXISTING_EMAIL, "Hacker1234!");
    await page
      .getByRole("button", { name: /create account/i })
      .first()
      .click();

    // GoTrue answers an existing-email signup without a session (the
    // app toasts "Check your inbox to confirm your email."); it must
    // NOT log the attacker in or overwrite the account.
    await expect(
      page.getByText(/check your inbox to confirm your email|already registered/i).first(),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page).not.toHaveURL(/\/dashboard/);

    // The attacker's password must not work afterwards: the first
    // failed sign-in surfaces the raw GoTrue error toast.
    await openAuthForm(page, "signin");
    await fillCredentials(page, EXISTING_EMAIL, "Hacker1234!");
    await page
      .getByRole("button", { name: /^sign in$/i })
      .first()
      .click();
    await expect(page.getByText(/invalid login credentials/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page).not.toHaveURL(/\/dashboard/);
  });

  test("Signin with wrong password 2x locks password sign-in and nudges to email code", async ({
    page,
  }) => {
    // Beam's owner is used so this spec's failed attempts draw on a
    // separate auth.signin guard budget (5 / 15 min per email+IP)
    // from the Acme owner's, which the rest of the suite also uses.
    const EMAIL = TENANT_B.ownerEmail;
    await openAuthForm(page, "signin");

    for (let i = 0; i < 2; i++) {
      await fillCredentials(page, EMAIL, "WrongPassword123!");
      await page
        .getByRole("button", { name: /^sign in$/i })
        .first()
        .click();
      // Wait for the attempt to settle before the next one: attempt 1
      // toasts the GoTrue error; attempt 2 trips the lock.
      await expect(
        page.getByText(
          i === 0 ? /invalid login credentials/i : /too many failed attempts/i,
        ).first(),
      ).toBeVisible({ timeout: 10_000 });
    }

    // The persistent security UX: the lock banner, and the password
    // form disabled behind it (auth.tsx: passwordLocked at >= 2).
    await expect(
      page.getByText(/password sign-in is temporarily locked/i).first(),
    ).toBeVisible();
    await expect(page.locator('input[type="password"]').first()).toBeDisabled();
    await expect(page).not.toHaveURL(/\/dashboard/);
  });

  test("OTP path requires inbox access", async ({ page }) => {
    const EMAIL = TENANT_A.ownerEmail;
    // The "Trouble signing in? Email me a login" entry point lives on
    // the sign-in form, not on the chooser.
    await openAuthForm(page, "signin");
    await page
      .getByRole("button", { name: /email me a login/i })
      .first()
      .click();
    await page.locator('input[type="email"]').first().fill(EMAIL);
    await page
      .getByRole("button", { name: /6-digit code/i })
      .first()
      .click();

    // The code is sent to the account's inbox only; the flow lands on
    // the code-entry view. Without the code from the email, the
    // account is safe: no session, no dashboard.
    await expect(page.getByText(/6-digit code sent/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole("heading", { name: /enter your code/i })).toBeVisible();
    await expect(page.getByLabel(/six-digit verification code/i)).toBeVisible();
    await expect(page).not.toHaveURL(/\/dashboard/);
  });
});
