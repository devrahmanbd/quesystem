import { test, expect } from "@playwright/test";

const CREDS = { email: "owner-a@test.lovable.dev", password: "Test1234!" };

test("redirects to /auth when accessing /dashboard signed out", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForURL(/\/auth/, { timeout: 10_000 });
  expect(page.url()).toContain("/auth");
});

test("owner can sign in and reach dashboard", async ({ browser }) => {
  // Fresh context so a prior test's session can't redirect us past /auth.
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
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
  await page.goto("/auth");
  await page.getByLabel(/email/i).first().fill(CREDS.email);
  await page
    .getByLabel(/password/i)
    .first()
    .fill(CREDS.password);
  await page
    .getByRole("button", { name: /^sign in$/i })
    .first()
    .click();
  await page.waitForURL(/\/(dashboard|admin)/, { timeout: 30_000 });
  expect(page.url()).toMatch(/\/(dashboard|admin)/);
  await ctx.close();
});
