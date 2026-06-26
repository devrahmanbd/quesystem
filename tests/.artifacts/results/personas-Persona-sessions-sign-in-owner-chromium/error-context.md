# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: personas.spec.ts >> Persona sessions >> sign in: owner
- Location: tests/e2e/personas.spec.ts:87:5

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
  1   | /**
  2   |  * Persona E2E coverage.
  3   |  *
  4   |  * Exercises every persona × every protected surface to lock down RBAC and
  5   |  * navigation rules from the user perspective. Pairs with rbac.spec.ts which
  6   |  * covers DB-level RLS.
  7   |  *
  8   |  *   Personas: super_admin, owner, staff, customer, visitor (anon), tracker (anon POST)
  9   |  *
  10  |  * Each persona signs in via the /auth UI, persists storage to
  11  |  * tests/.artifacts/<persona>.json, and then asserts:
  12  |  *   - allowed routes render real content (>20 chars, no pageerror)
  13  |  *   - forbidden routes either redirect to /auth (visitor) or to /dashboard or
  14  |  *     /unauthorized (wrong-role authenticated user) — never crash / 500
  15  |  */
  16  | import { test, expect, type Page, type BrowserContext } from "@playwright/test";
  17  | 
  18  | const PASSWORD = "Test1234!";
  19  | const PERSONAS = {
  20  |   superAdmin: { email: "super@test.lovable.dev", file: "tests/.artifacts/super.json" },
  21  |   owner:      { email: "owner-a@test.lovable.dev", file: "tests/.artifacts/owner.json" },
  22  |   staff:      { email: "staff-a@test.lovable.dev", file: "tests/.artifacts/staff.json" },
  23  |   customer:   { email: "customer-a@test.lovable.dev", file: "tests/.artifacts/customer.json" },
  24  | } as const;
  25  | 
  26  | // Surfaces grouped by who *should* see real content (HTTP <500 + no redirect to /auth).
  27  | const ROUTES = {
  28  |   superAdminOnly: ["/admin", "/admin/permissions"],
  29  |   ownerArea:     ["/dashboard", "/dashboard/services", "/dashboard/bookings", "/dashboard/billing"],
  30  |   staffArea:     ["/staff"],
  31  |   customerArea:  ["/account/bookings", "/account/reviews"],
  32  |   publicOnly:    ["/", "/pricing", "/about", "/contact", "/blog"],
  33  | } as const;
  34  | 
  35  | async function signIn(page: Page, email: string) {
  36  |   // Pre-dismiss cookie banner so it doesn't intercept the submit click.
  37  |   await page.addInitScript(() => {
  38  |     try {
  39  |       localStorage.setItem(
  40  |         "que_cookie_consent_v1",
  41  |         JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
  42  |       );
  43  |     } catch {}
  44  |   });
  45  |   await page.goto("/auth");
  46  |   await page.locator('input[type="email"]').first().waitFor({ timeout: 15_000 });
  47  |   await page.locator('input[type="email"]').first().fill(email);
  48  |   await page.locator('input[type="password"]').first().fill(PASSWORD);
  49  |   await page.getByRole("button", { name: /^sign in$/i }).first().click();
> 50  |   await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 30_000 });
      |              ^ Error: page.waitForURL: Test timeout of 30000ms exceeded.
  51  | }
  52  | 
  53  | async function expectRenders(ctx: BrowserContext, route: string) {
  54  |   const page = await ctx.newPage();
  55  |   const errors: string[] = [];
  56  |   page.on("pageerror", (e) => errors.push(String(e)));
  57  |   const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  58  |   expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  59  |   await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  60  |   const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
  61  |   expect(text.length, `non-empty body on ${route}`).toBeGreaterThan(20);
  62  |   expect(errors, `no pageerror on ${route}`).toEqual([]);
  63  |   await page.close();
  64  | }
  65  | 
  66  | async function expectBlocked(ctx: BrowserContext, route: string, allowedRedirects: RegExp[]) {
  67  |   const page = await ctx.newPage();
  68  |   const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  69  |   expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  70  |   await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  71  |   const final = new URL(page.url()).pathname;
  72  |   // Must have either redirected to an allowed location OR rendered a clear
  73  |   // "no access" placeholder rather than the protected page itself.
  74  |   const redirected = allowedRedirects.some((rx) => rx.test(final));
  75  |   if (!redirected) {
  76  |     const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
  77  |     expect(text, `blocked surface ${route} should not expose protected UI`).toMatch(
  78  |       /unauthor|forbidden|sign in|log in|not allowed|access|claim your profile|welcome to que|onboarding|not linked to a team/i,
  79  |     );
  80  |   }
  81  |   await page.close();
  82  | }
  83  | 
  84  | // ---------- session warm-up ----------
  85  | test.describe.serial("Persona sessions", () => {
  86  |   for (const [name, cfg] of Object.entries(PERSONAS)) {
  87  |     test(`sign in: ${name}`, async ({ page, context }) => {
  88  |       await signIn(page, cfg.email);
  89  |       await context.storageState({ path: cfg.file });
  90  |     });
  91  |   }
  92  | });
  93  | 
  94  | // ---------- super_admin ----------
  95  | test.describe("Persona: super_admin", () => {
  96  |   for (const r of [...ROUTES.superAdminOnly, ...ROUTES.ownerArea]) {
  97  |     test(`super admin sees ${r}`, async ({ browser }) => {
  98  |       const ctx = await browser.newContext({ storageState: PERSONAS.superAdmin.file });
  99  |       await expectRenders(ctx, r);
  100 |       await ctx.close();
  101 |     });
  102 |   }
  103 | });
  104 | 
  105 | // ---------- owner (tenant admin) ----------
  106 | test.describe("Persona: owner", () => {
  107 |   for (const r of ROUTES.ownerArea) {
  108 |     test(`owner sees ${r}`, async ({ browser }) => {
  109 |       const ctx = await browser.newContext({ storageState: PERSONAS.owner.file });
  110 |       await expectRenders(ctx, r);
  111 |       await ctx.close();
  112 |     });
  113 |   }
  114 |   for (const r of ROUTES.superAdminOnly) {
  115 |     test(`owner blocked from ${r}`, async ({ browser }) => {
  116 |       const ctx = await browser.newContext({ storageState: PERSONAS.owner.file });
  117 |       await expectBlocked(ctx, r, [/^\/dashboard/, /^\/unauthorized/, /^\/$/]);
  118 |       await ctx.close();
  119 |     });
  120 |   }
  121 | });
  122 | 
  123 | // ---------- staff ----------
  124 | test.describe("Persona: staff", () => {
  125 |   for (const r of ROUTES.staffArea) {
  126 |     test(`staff sees ${r}`, async ({ browser }) => {
  127 |       const ctx = await browser.newContext({ storageState: PERSONAS.staff.file });
  128 |       await expectRenders(ctx, r);
  129 |       await ctx.close();
  130 |     });
  131 |   }
  132 |   for (const r of [...ROUTES.superAdminOnly, "/dashboard/billing", "/dashboard/payments"]) {
  133 |     test(`staff blocked from ${r}`, async ({ browser }) => {
  134 |       const ctx = await browser.newContext({ storageState: PERSONAS.staff.file });
  135 |       await expectBlocked(ctx, r, [/^\/staff/, /^\/dashboard$/, /^\/unauthorized/, /^\/auth/, /^\/$/]);
  136 |       await ctx.close();
  137 |     });
  138 |   }
  139 | });
  140 | 
  141 | // ---------- customer ----------
  142 | test.describe("Persona: customer", () => {
  143 |   for (const r of ROUTES.customerArea) {
  144 |     test(`customer sees ${r}`, async ({ browser }) => {
  145 |       const ctx = await browser.newContext({ storageState: PERSONAS.customer.file });
  146 |       await expectRenders(ctx, r);
  147 |       await ctx.close();
  148 |     });
  149 |   }
  150 |   for (const r of [...ROUTES.superAdminOnly, ...ROUTES.ownerArea, ...ROUTES.staffArea]) {
```