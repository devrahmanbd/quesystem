# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dashboard-smoke.spec.ts >> dashboard smoke (authenticated) >> sign in
- Location: tests/e2e/dashboard-smoke.spec.ts:43:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.waitForURL: Test timeout of 30000ms exceeded.
=========================== logs ===========================
waiting for navigation until "load"
============================================================
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - link "QUE" [ref=e4] [cursor=pointer]:
      - /url: /
    - generic [ref=e5]:
      - heading "Welcome back" [level=1] [ref=e6]
      - paragraph [ref=e7]: Sign in to your dashboard.
      - button "Continue with Google" [ref=e8]
      - generic [ref=e9]: or
      - generic [ref=e12]:
        - button "Password" [ref=e13]
        - button "Magic link" [ref=e14]
        - button "Email code" [ref=e15]
        - button "Forgot" [ref=e16]
      - textbox "Email" [ref=e17]: owner-a@test.lovable.dev
      - generic [ref=e18]:
        - textbox "Password" [ref=e19]:
          - /placeholder: Password (8+ chars)
          - text: Test1234!
        - button "Sign in" [ref=e20]
        - button "New here? Create an account" [ref=e21]
      - paragraph [ref=e22]:
        - text: Locked out?
        - link "Contact account recovery" [ref=e23] [cursor=pointer]:
          - /url: /help
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | const CREDS = { email: "owner-a@test.lovable.dev", password: "Test1234!" };
  4  | 
  5  | const DASHBOARD_ROUTES = [
  6  |   "/dashboard",
  7  |   "/dashboard/analytics",
  8  |   "/dashboard/billing",
  9  |   "/dashboard/bookings",
  10 |   "/dashboard/branding",
  11 |   "/dashboard/calendar",
  12 |   "/dashboard/cms",
  13 |   "/dashboard/coupons",
  14 |   "/dashboard/embed",
  15 |   "/dashboard/forms",
  16 |   "/dashboard/gallery",
  17 |   "/dashboard/inbox",
  18 |   "/dashboard/leads",
  19 |   "/dashboard/locations",
  20 |   "/dashboard/meetings",
  21 |   "/dashboard/newsletter",
  22 |   "/dashboard/notifications",
  23 |   "/dashboard/onboarding",
  24 |   "/dashboard/pages",
  25 |   "/dashboard/payments",
  26 |   "/dashboard/profile",
  27 |   "/dashboard/reviews",
  28 |   "/dashboard/security",
  29 |   "/dashboard/services",
  30 |   "/dashboard/staff",
  31 |   "/dashboard/staff-overrides",
  32 |   "/dashboard/support",
  33 |   "/dashboard/tickets",
  34 |   "/dashboard/wallet",
  35 | ];
  36 | 
  37 | test.describe.serial("dashboard smoke (authenticated)", () => {
  38 |   test.beforeAll(async ({ browser }) => {
  39 |     // Warm cache: nothing required.
  40 |     void browser;
  41 |   });
  42 | 
  43 |   test("sign in", async ({ page, context }) => {
  44 |     await page.addInitScript(() => {
  45 |       try {
  46 |         localStorage.setItem(
  47 |           "que_cookie_consent_v1",
  48 |           JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
  49 |         );
  50 |       } catch {}
  51 |     });
  52 |     await page.goto("/auth");
  53 |     await page.getByLabel(/email/i).first().fill(CREDS.email);
  54 |     await page.getByLabel(/password/i).first().fill(CREDS.password);
  55 |     await page.getByRole("button", { name: /^sign in$/i }).first().click();
> 56 |     await page.waitForURL(/\/(dashboard|admin)/, { timeout: 30_000 });
     |                ^ Error: page.waitForURL: Test timeout of 30000ms exceeded.
  57 |     // Persist storage to reuse below.
  58 |     await context.storageState({ path: "tests/.artifacts/owner.json" });
  59 |   });
  60 | 
  61 |   for (const route of DASHBOARD_ROUTES) {
  62 |     test(`renders ${route}`, async ({ browser }) => {
  63 |       const ctx = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
  64 |       const page = await ctx.newPage();
  65 |       const errors: string[] = [];
  66 |       page.on("pageerror", (e) => errors.push(String(e)));
  67 |       const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  68 |       expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  69 |       await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  70 |       expect(page.url(), `not redirected to /auth from ${route}`).not.toMatch(/\/auth(\?|$)/);
  71 |       const bodyText = (await page.locator("body").innerText().catch(() => "")) ?? "";
  72 |       expect(bodyText.length, `content on ${route}`).toBeGreaterThan(20);
  73 |       expect(errors, `page errors on ${route}`).toEqual([]);
  74 |       await ctx.close();
  75 |     });
  76 |   }
  77 | });
  78 | 
```