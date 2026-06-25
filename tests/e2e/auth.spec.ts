import { test, expect } from "@playwright/test";

const CREDS = { email: "owner-a@test.lovable.dev", password: "Test1234!" };

test("redirects to /auth when accessing /dashboard signed out", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForURL(/\/auth/, { timeout: 10_000 });
  expect(page.url()).toContain("/auth");
});

test("owner can sign in and reach dashboard", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel(/email/i).first().fill(CREDS.email);
  await page.getByLabel(/password/i).first().fill(CREDS.password);
  await page.getByRole("button", { name: /sign in|log in|continue/i }).first().click();
  await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
  expect(page.url()).toMatch(/\/dashboard/);
});
