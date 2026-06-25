# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> owner can sign in and reach dashboard
- Location: tests/e2e/auth.spec.ts:11:1

# Error details

```
TimeoutError: page.waitForURL: Timeout 15000ms exceeded.
=========================== logs ===========================
waiting for navigation until "load"
  navigated to "http://localhost:8080/~oauth/initiate?provider=google&redirect_uri=http%3A%2F%2Flocalhost%3A8080%2Fdashboard&state=9fb05147e9a1a1e949848db745a8e3d3"
============================================================
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - paragraph [ref=e4]: "404"
    - heading "Page not found" [level=1] [ref=e5]
    - paragraph [ref=e6]: The page you're looking for doesn't exist or has been moved.
    - link "Back home" [ref=e7] [cursor=pointer]:
      - /url: /
  - dialog "Cookie preferences" [ref=e8]:
    - generic [ref=e9]:
      - paragraph [ref=e10]: Cookies & your privacy
      - paragraph [ref=e11]:
        - text: We use essential cookies to run the site, and optional cookies for analytics and marketing. You can change this any time. See our
        - link "cookie policy" [ref=e12] [cursor=pointer]:
          - /url: /legal/cookies
        - text: .
      - generic [ref=e13]:
        - button "Accept all" [ref=e14]
        - button "Reject non-essential" [ref=e15]
        - button "Customize" [ref=e16]
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | const CREDS = { email: "owner-a@test.lovable.dev", password: "Test1234!" };
  4  | 
  5  | test("redirects to /auth when accessing /dashboard signed out", async ({ page }) => {
  6  |   await page.goto("/dashboard");
  7  |   await page.waitForURL(/\/auth/, { timeout: 10_000 });
  8  |   expect(page.url()).toContain("/auth");
  9  | });
  10 | 
  11 | test("owner can sign in and reach dashboard", async ({ page }) => {
  12 |   await page.goto("/auth");
  13 |   await page.getByLabel(/email/i).first().fill(CREDS.email);
  14 |   await page.getByLabel(/password/i).first().fill(CREDS.password);
  15 |   await page.getByRole("button", { name: /sign in|log in|continue/i }).first().click();
> 16 |   await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
     |              ^ TimeoutError: page.waitForURL: Timeout 15000ms exceeded.
  17 |   expect(page.url()).toMatch(/\/dashboard/);
  18 | });
  19 | 
```