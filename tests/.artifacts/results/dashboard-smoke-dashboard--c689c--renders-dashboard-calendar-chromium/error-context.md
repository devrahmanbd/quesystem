# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dashboard-smoke.spec.ts >> dashboard smoke (authenticated) >> renders /dashboard/calendar
- Location: tests/e2e/dashboard-smoke.spec.ts:54:5

# Error details

```
Error: content on /dashboard/calendar

expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0
```

# Page snapshot

```yaml
- generic [active]:
  - dialog "Cookie preferences" [ref=e1]:
    - generic [ref=e2]:
      - paragraph [ref=e3]: Cookies & your privacy
      - paragraph [ref=e4]:
        - text: We use essential cookies to run the site, and optional cookies for analytics and marketing. You can change this any time. See our
        - link "cookie policy" [ref=e5] [cursor=pointer]:
          - /url: /legal/cookies
        - text: .
      - generic [ref=e6]:
        - button "Accept all" [ref=e7]
        - button "Reject non-essential" [ref=e8]
        - button "Customize" [ref=e9]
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
  44 |     await page.goto("/auth");
  45 |     await page.getByLabel(/email/i).first().fill(CREDS.email);
  46 |     await page.getByLabel(/password/i).first().fill(CREDS.password);
  47 |     await page.locator('button[type="submit"]').first().click();
  48 |     await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
  49 |     // Persist storage to reuse below.
  50 |     await context.storageState({ path: "tests/.artifacts/owner.json" });
  51 |   });
  52 | 
  53 |   for (const route of DASHBOARD_ROUTES) {
  54 |     test(`renders ${route}`, async ({ browser }) => {
  55 |       const ctx = await browser.newContext({ storageState: "tests/.artifacts/owner.json" });
  56 |       const page = await ctx.newPage();
  57 |       const errors: string[] = [];
  58 |       page.on("pageerror", (e) => errors.push(String(e)));
  59 |       const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  60 |       expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  61 |       // Should not be bounced to /auth.
  62 |       await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  63 |       expect(page.url(), `not redirected to /auth from ${route}`).not.toMatch(/\/auth(\?|$)/);
  64 |       // Some content rendered (header, h1, or main).
  65 |       const hasMain = await page.locator("main, [role=main], h1, h2").first().count();
> 66 |       expect(hasMain, `content on ${route}`).toBeGreaterThan(0);
     |                                              ^ Error: content on /dashboard/calendar
  67 |       expect(errors, `page errors on ${route}`).toEqual([]);
  68 |       await ctx.close();
  69 |     });
  70 |   }
  71 | });
  72 | 
```