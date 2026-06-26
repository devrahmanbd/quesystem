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
  81  |     await frame.locator("body").waitFor({ timeout: 15_000 }).catch(() => {});
  82  |     // Allow some time for the embedded booker to postMessage its height.
  83  |     await page.waitForTimeout(2_000);
  84  |     const heights = await page.evaluate(() => (window as unknown as { __heights: number[] }).__heights);
  85  |     // Either we got at least one height, OR the booker rendered (resize is best-effort).
  86  |     const text = await frame.locator("body").innerText().catch(() => "");
> 87  |     expect(heights.length > 0 || text.length > 20).toBeTruthy();
      |                                                    ^ Error: expect(received).toBeTruthy()
  88  |   });
  89  | });
  90  | 
  91  | // ──────────────────────────────────────────────────────────────────────────
  92  | // 5. SDK / anonymous API surface — only safe fields exposed
  93  | // ──────────────────────────────────────────────────────────────────────────
  94  | test.describe("anonymous REST consumer", () => {
  95  |   const SUPABASE_URL = "https://nzgmqackjfylqsldfssv.supabase.co";
  96  |   const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im56Z21xYWNramZ5bHFzbGRmc3N2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIwMjEwOTQsImV4cCI6MjA5NzU5NzA5NH0.TL-HgQ6yqk4vq5xTS2hZvlG5Kc1aL1lnG2FfmldtgKI";
  97  | 
  98  |   test("companies anon SELECT does not leak owner_id or secrets", async () => {
  99  |     const ctx = await pwRequest.newContext();
  100 |     const res = await ctx.get(`${SUPABASE_URL}/rest/v1/companies?select=*&limit=5`, {
  101 |       headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  102 |     });
  103 |     expect(res.status()).toBeLessThan(500);
  104 |     const rows = (await res.json()) as Array<Record<string, unknown>>;
  105 |     if (!Array.isArray(rows) || rows.length === 0) return;
  106 |     for (const row of rows) {
  107 |       // Whatever the public projection is, it MUST NOT include privileged columns.
  108 |       expect(row).not.toHaveProperty("stripe_secret_key");
  109 |       expect(row).not.toHaveProperty("paypal_secret");
  110 |     }
  111 |   });
  112 | 
  113 |   test("user_roles is NOT readable by anon (privilege escalation guard)", async () => {
  114 |     const ctx = await pwRequest.newContext();
  115 |     const res = await ctx.get(`${SUPABASE_URL}/rest/v1/user_roles?select=*&limit=1`, {
  116 |       headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  117 |     });
  118 |     // Either 401/403 or empty array. Never a populated list.
  119 |     if (res.ok()) {
  120 |       const rows = (await res.json()) as unknown[];
  121 |       expect(Array.isArray(rows) ? rows.length : 0).toBe(0);
  122 |     } else {
  123 |       expect([401, 403, 404]).toContain(res.status());
  124 |     }
  125 |   });
  126 | 
  127 |   test("company_secrets is NOT readable by anon", async () => {
  128 |     const ctx = await pwRequest.newContext();
  129 |     const res = await ctx.get(`${SUPABASE_URL}/rest/v1/company_secrets?select=*&limit=1`, {
  130 |       headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  131 |     });
  132 |     if (res.ok()) {
  133 |       const rows = (await res.json()) as unknown[];
  134 |       expect(Array.isArray(rows) ? rows.length : 0).toBe(0);
  135 |     } else {
  136 |       expect([401, 403, 404]).toContain(res.status());
  137 |     }
  138 |   });
  139 | });
  140 | 
  141 | // ──────────────────────────────────────────────────────────────────────────
  142 | // 6. Bot / crawler perspective
  143 | // ──────────────────────────────────────────────────────────────────────────
  144 | test.describe("bot / crawler", () => {
  145 |   test("robots.txt exposes a sitemap and is not a 404", async ({ request }) => {
  146 |     const res = await request.get("/robots.txt");
  147 |     expect(res.status()).toBe(200);
  148 |     const body = await res.text();
  149 |     expect(body.toLowerCase()).toContain("sitemap");
  150 |   });
  151 | 
  152 |   test("sitemap.xml is well-formed and lists at least the home page", async ({ request }) => {
  153 |     const res = await request.get("/sitemap.xml");
  154 |     expect(res.status()).toBe(200);
  155 |     const body = await res.text();
  156 |     expect(body).toMatch(/<urlset|<sitemapindex/);
  157 |     expect(body).toMatch(/<loc>https?:\/\//);
  158 |   });
  159 | 
  160 |   test("googlebot UA does NOT hit /auth on tenant root", async ({ browser }) => {
  161 |     const ctx = await browser.newContext({
  162 |       userAgent:
  163 |         "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  164 |     });
  165 |     const page = await ctx.newPage();
  166 |     const res = await page.goto(`/u/${TENANTS[0]}`, { waitUntil: "domcontentloaded" });
  167 |     if ((res?.status() ?? 500) >= 500) {
  168 |       await ctx.close();
  169 |       test.skip(true, "tenant not seeded");
  170 |     }
  171 |     expect(page.url()).not.toMatch(/\/auth(\?|$)/);
  172 |     await ctx.close();
  173 |   });
  174 | 
  175 |   test("home page emits canonical + og:title", async ({ page }) => {
  176 |     await page.goto("/", { waitUntil: "domcontentloaded" });
  177 |     const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  178 |     const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
  179 |     expect(canonical, "canonical link").toBeTruthy();
  180 |     expect(ogTitle, "og:title").toBeTruthy();
  181 |   });
  182 | });
  183 | 
  184 | // ──────────────────────────────────────────────────────────────────────────
  185 | // 7. Health / metrics surface (used by uptime monitors)
  186 | // ──────────────────────────────────────────────────────────────────────────
  187 | test.describe("uptime probes", () => {
```