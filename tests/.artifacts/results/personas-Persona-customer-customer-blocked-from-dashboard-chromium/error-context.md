# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: personas.spec.ts >> Persona: customer >> customer blocked from /dashboard
- Location: tests/e2e/personas.spec.ts:142:5

# Error details

```
Error: blocked surface /dashboard should not expose protected UI

expect(received).toMatch(expected)

Expected pattern: /unauthor|forbidden|sign in|log in|not allowed|access/i
Received string:  "QUE
Sign out
Overview
Profile
Pages
Services
Staff
Time off
Gallery
Bookings
Forms
Leads
Inbox·
WELCOME TO QUE·
Claim your profile·
Pick a name and a slug. You can edit everything else later.·
BUSINESS NAME
PUBLIC SLUG
/u/
TAGLINE (OPTIONAL)
Create profile·
Cookies & your privacy·
We use essential cookies to run the site, and optional cookies for analytics and marketing. You can change this any time. See our cookie policy.·
Accept all
Reject non-essential
Customize"
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - generic [ref=e4]:
        - link "QUE" [ref=e5] [cursor=pointer]:
          - /url: /
        - navigation
        - button "Sign out" [ref=e6]
    - main [ref=e7]:
      - generic [ref=e8]:
        - link "Overview" [ref=e9] [cursor=pointer]:
          - /url: /dashboard
        - link "Profile" [ref=e10] [cursor=pointer]:
          - /url: /dashboard/profile
        - link "Pages" [ref=e11] [cursor=pointer]:
          - /url: /dashboard/pages
        - link "Services" [ref=e12] [cursor=pointer]:
          - /url: /dashboard/services
        - link "Staff" [ref=e13] [cursor=pointer]:
          - /url: /dashboard/staff
        - link "Time off" [ref=e14] [cursor=pointer]:
          - /url: /dashboard/staff-overrides
        - link "Gallery" [ref=e15] [cursor=pointer]:
          - /url: /dashboard/gallery
        - link "Bookings" [ref=e16] [cursor=pointer]:
          - /url: /dashboard/bookings
        - link "Forms" [ref=e17] [cursor=pointer]:
          - /url: /dashboard/forms
        - link "Leads" [ref=e18] [cursor=pointer]:
          - /url: /dashboard/leads
        - link "Inbox" [ref=e19] [cursor=pointer]:
          - /url: /dashboard/inbox
      - generic [ref=e20]:
        - paragraph [ref=e21]: Welcome to Que
        - heading "Claim your profile" [level=1] [ref=e22]
        - paragraph [ref=e23]: Pick a name and a slug. You can edit everything else later.
        - generic [ref=e24]:
          - generic [ref=e25]:
            - text: Business name
            - textbox [ref=e26]
          - generic [ref=e27]:
            - text: Public slug
            - generic [ref=e28]:
              - generic [ref=e29]: /u/
              - textbox [ref=e30]
          - generic [ref=e31]:
            - text: Tagline (optional)
            - textbox [ref=e32]
          - button "Create profile" [disabled] [ref=e33]
  - dialog "Cookie preferences" [ref=e34]:
    - generic [ref=e35]:
      - paragraph [ref=e36]: Cookies & your privacy
      - paragraph [ref=e37]:
        - text: We use essential cookies to run the site, and optional cookies for analytics and marketing. You can change this any time. See our
        - link "cookie policy" [ref=e38] [cursor=pointer]:
          - /url: /legal/cookies
        - text: .
      - generic [ref=e39]:
        - button "Accept all" [ref=e40]
        - button "Reject non-essential" [ref=e41]
        - button "Customize" [ref=e42]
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
  36  |   await page.goto("/auth");
  37  |   await page.locator('input[type="email"]').first().waitFor({ timeout: 15_000 });
  38  |   await page.locator('input[type="email"]').first().fill(email);
  39  |   await page.locator('input[type="password"]').first().fill(PASSWORD);
  40  |   await page.locator('button[type="submit"]').first().click();
  41  |   await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 20_000 });
  42  | }
  43  | 
  44  | async function expectRenders(ctx: BrowserContext, route: string) {
  45  |   const page = await ctx.newPage();
  46  |   const errors: string[] = [];
  47  |   page.on("pageerror", (e) => errors.push(String(e)));
  48  |   const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  49  |   expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  50  |   await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  51  |   const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
  52  |   expect(text.length, `non-empty body on ${route}`).toBeGreaterThan(20);
  53  |   expect(errors, `no pageerror on ${route}`).toEqual([]);
  54  |   await page.close();
  55  | }
  56  | 
  57  | async function expectBlocked(ctx: BrowserContext, route: string, allowedRedirects: RegExp[]) {
  58  |   const page = await ctx.newPage();
  59  |   const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  60  |   expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  61  |   await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  62  |   const final = new URL(page.url()).pathname;
  63  |   // Must have either redirected to an allowed location OR rendered a clear
  64  |   // "no access" placeholder rather than the protected page itself.
  65  |   const redirected = allowedRedirects.some((rx) => rx.test(final));
  66  |   if (!redirected) {
  67  |     const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
> 68  |     expect(text, `blocked surface ${route} should not expose protected UI`).toMatch(
      |                                                                             ^ Error: blocked surface /dashboard should not expose protected UI
  69  |       /unauthor|forbidden|sign in|log in|not allowed|access/i,
  70  |     );
  71  |   }
  72  |   await page.close();
  73  | }
  74  | 
  75  | // ---------- session warm-up ----------
  76  | test.describe.serial("Persona sessions", () => {
  77  |   for (const [name, cfg] of Object.entries(PERSONAS)) {
  78  |     test(`sign in: ${name}`, async ({ page, context }) => {
  79  |       await signIn(page, cfg.email);
  80  |       await context.storageState({ path: cfg.file });
  81  |     });
  82  |   }
  83  | });
  84  | 
  85  | // ---------- super_admin ----------
  86  | test.describe("Persona: super_admin", () => {
  87  |   for (const r of [...ROUTES.superAdminOnly, ...ROUTES.ownerArea]) {
  88  |     test(`super admin sees ${r}`, async ({ browser }) => {
  89  |       const ctx = await browser.newContext({ storageState: PERSONAS.superAdmin.file });
  90  |       await expectRenders(ctx, r);
  91  |       await ctx.close();
  92  |     });
  93  |   }
  94  | });
  95  | 
  96  | // ---------- owner (tenant admin) ----------
  97  | test.describe("Persona: owner", () => {
  98  |   for (const r of ROUTES.ownerArea) {
  99  |     test(`owner sees ${r}`, async ({ browser }) => {
  100 |       const ctx = await browser.newContext({ storageState: PERSONAS.owner.file });
  101 |       await expectRenders(ctx, r);
  102 |       await ctx.close();
  103 |     });
  104 |   }
  105 |   for (const r of ROUTES.superAdminOnly) {
  106 |     test(`owner blocked from ${r}`, async ({ browser }) => {
  107 |       const ctx = await browser.newContext({ storageState: PERSONAS.owner.file });
  108 |       await expectBlocked(ctx, r, [/^\/dashboard/, /^\/unauthorized/, /^\/$/]);
  109 |       await ctx.close();
  110 |     });
  111 |   }
  112 | });
  113 | 
  114 | // ---------- staff ----------
  115 | test.describe("Persona: staff", () => {
  116 |   for (const r of ROUTES.staffArea) {
  117 |     test(`staff sees ${r}`, async ({ browser }) => {
  118 |       const ctx = await browser.newContext({ storageState: PERSONAS.staff.file });
  119 |       await expectRenders(ctx, r);
  120 |       await ctx.close();
  121 |     });
  122 |   }
  123 |   for (const r of [...ROUTES.superAdminOnly, "/dashboard/billing", "/dashboard/payments"]) {
  124 |     test(`staff blocked from ${r}`, async ({ browser }) => {
  125 |       const ctx = await browser.newContext({ storageState: PERSONAS.staff.file });
  126 |       await expectBlocked(ctx, r, [/^\/staff/, /^\/dashboard$/, /^\/unauthorized/, /^\/auth/, /^\/$/]);
  127 |       await ctx.close();
  128 |     });
  129 |   }
  130 | });
  131 | 
  132 | // ---------- customer ----------
  133 | test.describe("Persona: customer", () => {
  134 |   for (const r of ROUTES.customerArea) {
  135 |     test(`customer sees ${r}`, async ({ browser }) => {
  136 |       const ctx = await browser.newContext({ storageState: PERSONAS.customer.file });
  137 |       await expectRenders(ctx, r);
  138 |       await ctx.close();
  139 |     });
  140 |   }
  141 |   for (const r of [...ROUTES.superAdminOnly, ...ROUTES.ownerArea, ...ROUTES.staffArea]) {
  142 |     test(`customer blocked from ${r}`, async ({ browser }) => {
  143 |       const ctx = await browser.newContext({ storageState: PERSONAS.customer.file });
  144 |       await expectBlocked(ctx, r, [/^\/account/, /^\/$/, /^\/auth/, /^\/unauthorized/]);
  145 |       await ctx.close();
  146 |     });
  147 |   }
  148 | });
  149 | 
  150 | // ---------- visitor (no session) ----------
  151 | test.describe("Persona: visitor (anon)", () => {
  152 |   for (const r of ROUTES.publicOnly) {
  153 |     test(`visitor sees public ${r}`, async ({ browser }) => {
  154 |       const ctx = await browser.newContext();
  155 |       await expectRenders(ctx, r);
  156 |       await ctx.close();
  157 |     });
  158 |   }
  159 |   for (const r of [
  160 |     ...ROUTES.superAdminOnly,
  161 |     ...ROUTES.ownerArea,
  162 |     ...ROUTES.staffArea,
  163 |     ...ROUTES.customerArea,
  164 |   ]) {
  165 |     test(`visitor redirected from ${r} → /auth`, async ({ browser }) => {
  166 |       const ctx = await browser.newContext();
  167 |       const page = await ctx.newPage();
  168 |       const res = await page.goto(r, { waitUntil: "domcontentloaded" });
```