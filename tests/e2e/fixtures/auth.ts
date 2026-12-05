/**
 * Shared browser sign-in for dashboard specs (TM-1).
 *
 * /auth is an entry chooser ("Create your account" / "Sign in") behind a
 * cookie-consent banner — the sign-in form is NOT present on initial load.
 * Specs that fill input[type="email"] immediately after goto("/auth")
 * time out before any assertion runs (the Phase 9 FS-6 failure mode:
 * cross-tenant-booking's dashboard tests never executed).
 *
 * This helper is the chooser-aware flow proven in
 * design-contract-computed.spec.ts and the dashboard harness:
 *   1. pre-accept cookies via an init script (the banner never renders,
 *      so it cannot intercept clicks);
 *   2. open /auth and click the chooser's "Sign in" button;
 *   3. fill the revealed form (fields carry no <label>; type selectors
 *      are the robust choice);
 *   4. submit via the form's submit button and wait until the URL leaves
 *      /auth.
 *
 * Sign-in failure is LOUD: the final wait throws on timeout instead of
 * being swallowed, so a broken sign-in can never masquerade as a passing
 * or skipped assertion downstream.
 */
import type { Page } from "@playwright/test";
import { PASSWORD } from "./tenants";

export async function preAcceptCookies(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    } catch {
      // Storage can be unavailable in hardened contexts; the app must still be testable.
    }
  });
}

export async function signIn(
  page: Page,
  email: string,
  password: string = PASSWORD,
): Promise<void> {
  await preAcceptCookies(page);
  await page.goto("/auth");
  // The chooser's "Sign in" button reveals the form.
  await page
    .getByRole("button", { name: /^sign in$/i })
    .first()
    .click();
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('form button[type="submit"]').first().click();
  await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 30_000 });
}

export async function signOut(page: Page): Promise<void> {
  await page.goto("/dashboard");
  const out = page.getByRole("button", { name: /sign out|log out/i }).first();
  if (await out.count()) await out.click().catch(() => {});
  await page.context().clearCookies();
  await page.context().clearPermissions();
}
