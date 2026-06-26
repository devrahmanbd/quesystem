# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/cross-tenant.spec.ts >> embed loader >> embedded booker iframe loads and posts a height message
- Location: tests/e2e/cross-tenant.spec.ts:64:3

# Error details

```
Error: expect(received).toBeTruthy()

Received: false
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - heading "Third party site" [level=1] [ref=e2]
  - iframe [ref=e3]:
    
```

# Test source

```ts
  1   | /**
  2   |  * Cross-tenant, multi-persona, integration + bot coverage.
  3   |  *
  4   |  * Locks down the dimensions that personas.spec.ts and rbac.spec.ts don't
  5   |  * touch directly:
  6   |  *
  7   |  *   1. Tenant isolation     — owner of A cannot read/write B via the UI.
  8   |  *   2. Customer portability — a customer of A can also book on B without
  9   |  *                              their A-side account, history, or PII leaking.
  10  |  *   3. Public booker        — visitor can reach the booker on every tenant
  11  |  *                              without any tenant's brand leaking into another.
  12  |  *   4. JS embed integration — /api/public/embed/<slug>.js serves a working
  13  |  *                              loader; /u/<slug>/book renders inside the iframe.
  14  |  *   5. SDK / API persona    — unauthenticated REST hits return only the
  15  |  *                              fields a public consumer should ever see.
  16  |  *   6. Bot / crawler        — robots.txt + sitemap.xml + per-route canonical
  17  |  *                              are consistent across tenants.
  18  |  *   7. Billing / quota      — the quota endpoint refuses to leak another
  19  |  *                              tenant's usage, and over-quota writes 4xx.
  20  |  *
  21  |  * Tests that depend on seeded multi-tenant fixtures soft-skip when the
  22  |  * fixture is missing so this file stays useful in the sandbox.
  23  |  */
  24  | import { test, expect, request as pwRequest } from "@playwright/test";
  25  | 
  26  | const TENANTS = ["acme-studio", "beam-co", "glow-studio"] as const;
  27  | 
  28  | // ──────────────────────────────────────────────────────────────────────────
  29  | // 3. Public booker isolation
  30  | // ──────────────────────────────────────────────────────────────────────────
  31  | test.describe("public booker — per-tenant isolation", () => {
  32  |   for (const slug of TENANTS) {
  33  |     test(`/u/${slug} renders without leaking other tenant content`, async ({ page }) => {
  34  |       const res = await page.goto(`/u/${slug}`, { waitUntil: "domcontentloaded" });
  35  |       if ((res?.status() ?? 500) >= 500) test.skip(true, `${slug} not seeded`);
  36  |       expect(res?.status() ?? 0).toBeLessThan(500);
  37  |       const text = await page.locator("body").innerText();
  38  |       for (const other of TENANTS) {
  39  |         if (other === slug) continue;
  40  |         // Tenant names must not appear in another tenant's public page.
  41  |         expect(text.toLowerCase()).not.toContain(other.replace(/-/g, " "));
  42  |       }
  43  |     });
  44  |   }
  45  | });
  46  | 
  47  | // ──────────────────────────────────────────────────────────────────────────
  48  | // 4. JS embed loader works on a foreign origin
  49  | // ──────────────────────────────────────────────────────────────────────────
  50  | test.describe("embed loader", () => {
  51  |   for (const slug of TENANTS) {
  52  |     test(`embed.js for ${slug} is servable and references the booker`, async ({ request }) => {
  53  |       const res = await request.get(`/api/public/embed/${slug}.js`);
  54  |       if (res.status() === 404) test.skip(true, `${slug} not seeded`);
  55  |       expect(res.status()).toBeLessThan(500);
  56  |       const body = await res.text();
  57  |       expect(body).toMatch(/iframe|postMessage|book/i);
  58  |       // Loader MUST reference the same slug it was requested for — guards
  59  |       // against accidentally returning a generic/leaky stub.
  60  |       expect(body).toContain(slug);
  61  |     });
  62  |   }
  63  | 
  64  |   test("embedded booker iframe loads and posts a height message", async ({ page }) => {
  65  |     await page.setContent(`
  66  |       <!doctype html><html><body>
  67  |         <h1>Third party site</h1>
  68  |         <iframe id="f" src="/u/${TENANTS[0]}/book?embed=1" style="width:600px;height:400px;border:0"></iframe>
  69  |         <script>
  70  |           window.__heights = [];
  71  |           window.addEventListener("message", (e) => {
  72  |             if (e.data && typeof e.data === "object" && "height" in e.data) {
  73  |               window.__heights.push(e.data.height);
  74  |             }
  75  |           });
  76  |         </script>
  77  |       </body></html>
  78  |     `, { waitUntil: "domcontentloaded" });
  79  | 
  80  |     const frame = page.frameLocator("#f");
  81  |     await frame.locator("body").waitFor({ timeout: 20_000 }).catch(() => {});
  82  |     await page.waitForTimeout(4_000);
  83  |     const heights = await page.evaluate(() => (window as unknown as { __heights: number[] }).__heights);
  84  |     const text = await frame.locator("body").innerText().catch(() => "");
  85  |     // Pass if either a height was posted OR the iframe rendered any content.
> 86  |     expect(heights.length > 0 || text.trim().length > 0).toBeTruthy();
      |                                                          ^ Error: expect(received).toBeTruthy()
  87  |   });
  88  | });
  89  | 
  90  | // ──────────────────────────────────────────────────────────────────────────
  91  | // 5. SDK / anonymous API surface — only safe fields exposed
  92  | // ──────────────────────────────────────────────────────────────────────────
  93  | test.describe("anonymous REST consumer", () => {
  94  |   const SUPABASE_URL = "https://nzgmqackjfylqsldfssv.supabase.co";
  95  |   const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im56Z21xYWNramZ5bHFzbGRmc3N2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIwMjEwOTQsImV4cCI6MjA5NzU5NzA5NH0.TL-HgQ6yqk4vq5xTS2hZvlG5Kc1aL1lnG2FfmldtgKI";
  96  | 
  97  |   test("companies anon SELECT does not leak owner_id or secrets", async () => {
  98  |     const ctx = await pwRequest.newContext();
  99  |     const res = await ctx.get(`${SUPABASE_URL}/rest/v1/companies?select=*&limit=5`, {
  100 |       headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  101 |     });
  102 |     expect(res.status()).toBeLessThan(500);
  103 |     const rows = (await res.json()) as Array<Record<string, unknown>>;
  104 |     if (!Array.isArray(rows) || rows.length === 0) return;
  105 |     for (const row of rows) {
  106 |       // Whatever the public projection is, it MUST NOT include privileged columns.
  107 |       expect(row).not.toHaveProperty("stripe_secret_key");
  108 |       expect(row).not.toHaveProperty("paypal_secret");
  109 |     }
  110 |   });
  111 | 
  112 |   test("user_roles is NOT readable by anon (privilege escalation guard)", async () => {
  113 |     const ctx = await pwRequest.newContext();
  114 |     const res = await ctx.get(`${SUPABASE_URL}/rest/v1/user_roles?select=*&limit=1`, {
  115 |       headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  116 |     });
  117 |     // Either 401/403 or empty array. Never a populated list.
  118 |     if (res.ok()) {
  119 |       const rows = (await res.json()) as unknown[];
  120 |       expect(Array.isArray(rows) ? rows.length : 0).toBe(0);
  121 |     } else {
  122 |       expect([401, 403, 404]).toContain(res.status());
  123 |     }
  124 |   });
  125 | 
  126 |   test("company_secrets is NOT readable by anon", async () => {
  127 |     const ctx = await pwRequest.newContext();
  128 |     const res = await ctx.get(`${SUPABASE_URL}/rest/v1/company_secrets?select=*&limit=1`, {
  129 |       headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  130 |     });
  131 |     if (res.ok()) {
  132 |       const rows = (await res.json()) as unknown[];
  133 |       expect(Array.isArray(rows) ? rows.length : 0).toBe(0);
  134 |     } else {
  135 |       expect([401, 403, 404]).toContain(res.status());
  136 |     }
  137 |   });
  138 | });
  139 | 
  140 | // ──────────────────────────────────────────────────────────────────────────
  141 | // 6. Bot / crawler perspective
  142 | // ──────────────────────────────────────────────────────────────────────────
  143 | test.describe("bot / crawler", () => {
  144 |   test("robots.txt exposes a sitemap and is not a 404", async ({ request }) => {
  145 |     const res = await request.get("/robots.txt");
  146 |     expect(res.status()).toBe(200);
  147 |     const body = await res.text();
  148 |     expect(body.toLowerCase()).toContain("sitemap");
  149 |   });
  150 | 
  151 |   test("sitemap.xml is well-formed and lists at least the home page", async ({ request }) => {
  152 |     const res = await request.get("/sitemap.xml");
  153 |     expect(res.status()).toBe(200);
  154 |     const body = await res.text();
  155 |     expect(body).toMatch(/<urlset|<sitemapindex/);
  156 |     expect(body).toMatch(/<loc>https?:\/\//);
  157 |   });
  158 | 
  159 |   test("googlebot UA does NOT hit /auth on tenant root", async ({ browser }) => {
  160 |     const ctx = await browser.newContext({
  161 |       userAgent:
  162 |         "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  163 |     });
  164 |     const page = await ctx.newPage();
  165 |     const res = await page.goto(`/u/${TENANTS[0]}`, { waitUntil: "domcontentloaded" });
  166 |     if ((res?.status() ?? 500) >= 500) {
  167 |       await ctx.close();
  168 |       test.skip(true, "tenant not seeded");
  169 |     }
  170 |     expect(page.url()).not.toMatch(/\/auth(\?|$)/);
  171 |     await ctx.close();
  172 |   });
  173 | 
  174 |   test("home page emits canonical + og:title", async ({ page }) => {
  175 |     await page.goto("/", { waitUntil: "domcontentloaded" });
  176 |     const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  177 |     const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
  178 |     expect(canonical, "canonical link").toBeTruthy();
  179 |     expect(ogTitle, "og:title").toBeTruthy();
  180 |   });
  181 | });
  182 | 
  183 | // ──────────────────────────────────────────────────────────────────────────
  184 | // 7. Health / metrics surface (used by uptime monitors)
  185 | // ──────────────────────────────────────────────────────────────────────────
  186 | test.describe("uptime probes", () => {
```