# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/cross-tenant.spec.ts >> uptime probes >> /api/public/healthz returns JSON with ok=true
- Location: tests/e2e/cross-tenant.spec.ts:188:3

# Error details

```
Error: expect(received).toBeTruthy()

Received: undefined
```

# Test source

```ts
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
  188 |   test("/api/public/healthz returns JSON with ok=true", async ({ request }) => {
  189 |     const res = await request.get("/api/public/healthz");
  190 |     expect(res.status()).toBe(200);
  191 |     const body = await res.json().catch(() => null);
  192 |     expect(body).toBeTruthy();
> 193 |     expect((body as { ok?: unknown }).ok).toBeTruthy();
      |                                           ^ Error: expect(received).toBeTruthy()
  194 |   });
  195 | 
  196 |   test("/api/public/metrics requires the metrics secret", async ({ request }) => {
  197 |     const res = await request.get("/api/public/metrics");
  198 |     // Must NOT be a public dump of Prometheus metrics. Either redirect, 401, or
  199 |     // 403 is acceptable. A 200 with `# HELP` lines is a leak.
  200 |     if (res.status() === 200) {
  201 |       const body = await res.text();
  202 |       expect(body, "metrics must not be public").not.toMatch(/^# HELP/m);
  203 |     } else {
  204 |       expect([401, 403, 404]).toContain(res.status());
  205 |     }
  206 |   });
  207 | });
  208 | 
```