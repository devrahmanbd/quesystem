# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: integrations.spec.ts >> Public REST API >> sitemap.xml is well-formed
- Location: tests/e2e/integrations.spec.ts:56:3

# Error details

```
Error: expect(received).toMatch(expected)

Expected pattern: /<loc>https?:\/\//
Received string:  "<?xml version=\"1.0\" encoding=\"UTF-8\"?>
<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">
  <url>
    <loc>/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>/blog</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>/docs</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>/legal/privacy</loc>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>/legal/terms</loc>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>/legal/refunds</loc>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>/u/acme-studio</loc>
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>/u/beam-co</loc>
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>/u/nahid</loc>
    <lastmod>2026-06-21T18:32:19.500Z</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>/u/glow-studio</loc>
    <lastmod>2026-06-21T17:18:54.288Z</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>/legal/privacy</loc>
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/legal/terms</loc>
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/legal/refunds</loc>
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/blog/welcome-to-que</loc>
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>/docs/getting-started</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/embedding</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/webhooks</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/api</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/calendar-sync</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/branding</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/security</loc>
    <lastmod>2026-06-26T07:48:09.762Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/usage-beginner</loc>
    <lastmod>2026-06-26T08:21:39.525Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/usage-advanced</loc>
    <lastmod>2026-06-26T08:21:39.525Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/usage-developer</loc>
    <lastmod>2026-06-26T08:21:39.525Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>/docs/dashboard-walkthrough</loc>
    <lastmod>2026-06-26T08:26:54.111Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>"
```

# Test source

```ts
  1   | /**
  2   |  * Integration surface coverage — verifies that the public-facing pieces a
  3   |  * 3rd-party site, server, or bot would touch behave correctly.
  4   |  *
  5   |  *   1. JS embed loader (`/api/public/embed/<slug>.js`) — served as JS, mounts
  6   |  *      an iframe on a synthetic host page, posts height messages back.
  7   |  *   2. Public REST API (`/api/public/*`) — health, sitemap, robots, tenant
  8   |  *      services list. Verifies status, content-type, and shape.
  9   |  *   3. PHP-style cURL caller — confirms endpoints work with non-browser
  10  |  *      User-Agents (no client JS required).
  11  |  *   4. Bot crawler — Googlebot UA fetches landing + a tenant page and asserts
  12  |  *      SSR HTML contains title, h1, JSON-LD, canonical, robots meta.
  13  |  */
  14  | import { test, expect, request as pwRequest } from "@playwright/test";
  15  | 
  16  | const TENANT = "acme-studio";
  17  | 
  18  | test.describe("JS embed loader", () => {
  19  |   test("serves JS with correct content-type", async ({ request }) => {
  20  |     const res = await request.get(`/api/public/embed/${TENANT}.js`);
  21  |     expect(res.status()).toBe(200);
  22  |     const ct = res.headers()["content-type"] ?? "";
  23  |     expect(ct).toMatch(/javascript|ecmascript/);
  24  |     const body = await res.text();
  25  |     expect(body.length).toBeGreaterThan(200);
  26  |     expect(body).toMatch(/iframe|postMessage|que/i);
  27  |   });
  28  | 
  29  |   test("mounts iframe on a synthetic host page", async ({ page }) => {
  30  |     const host = `
  31  |       <!doctype html><html><head><meta charset="utf-8"><title>Host</title></head>
  32  |       <body>
  33  |         <h1>Third-party site</h1>
  34  |         <div data-que-embed="${TENANT}"></div>
  35  |         <script async src="/api/public/embed/${TENANT}.js"></script>
  36  |       </body></html>`;
  37  |     await page.route("**/host.html", (route) =>
  38  |       route.fulfill({ status: 200, contentType: "text/html", body: host }),
  39  |     );
  40  |     await page.goto("/host.html", { waitUntil: "domcontentloaded" });
  41  |     const iframe = page.locator("iframe").first();
  42  |     await iframe.waitFor({ state: "attached", timeout: 15_000 });
  43  |     const src = await iframe.getAttribute("src");
  44  |     expect(src ?? "").toMatch(new RegExp(`/u/${TENANT}/book`));
  45  |   });
  46  | });
  47  | 
  48  | test.describe("Public REST API", () => {
  49  |   test("healthz returns JSON 200", async ({ request }) => {
  50  |     const res = await request.get("/api/public/healthz");
  51  |     expect(res.status()).toBe(200);
  52  |     const body = await res.json().catch(() => ({}));
  53  |     expect(body).toBeTruthy();
  54  |   });
  55  | 
  56  |   test("sitemap.xml is well-formed", async ({ request }) => {
  57  |     const res = await request.get("/sitemap.xml");
  58  |     expect(res.status()).toBe(200);
  59  |     const xml = await res.text();
  60  |     expect(xml).toContain("<urlset");
> 61  |     expect(xml).toMatch(/<loc>https?:\/\//);
      |                 ^ Error: expect(received).toMatch(expected)
  62  |   });
  63  | 
  64  |   test("robots.txt allows crawlers and references sitemap", async ({ request }) => {
  65  |     const res = await request.get("/robots.txt");
  66  |     expect(res.status()).toBe(200);
  67  |     const txt = await res.text();
  68  |     expect(txt.toLowerCase()).toContain("user-agent:");
  69  |     expect(txt.toLowerCase()).toContain("sitemap:");
  70  |   });
  71  | 
  72  |   test("rejects unauthenticated writes to protected endpoints", async ({ request }) => {
  73  |     // Cron / admin endpoints must require a secret. 401/403/404 are all
  74  |     // acceptable — what is *not* acceptable is 200.
  75  |     const probes = [
  76  |       "/api/public/cron/reminders",
  77  |       "/api/public/cron/backups",
  78  |     ];
  79  |     for (const path of probes) {
  80  |       const res = await request.post(path, { data: {} });
  81  |       expect([401, 403, 404, 405]).toContain(res.status());
  82  |     }
  83  |   });
  84  | });
  85  | 
  86  | test.describe("Non-browser (PHP/cURL/SDK) callers", () => {
  87  |   test("works with a non-browser User-Agent", async () => {
  88  |     const api = await pwRequest.newContext({
  89  |       baseURL: process.env.BASE_URL ?? "http://localhost:8080",
  90  |       extraHTTPHeaders: { "user-agent": "curl/8.4.0 (php-sdk-test)" },
  91  |     });
  92  |     const res = await api.get("/api/public/healthz");
  93  |     expect(res.status()).toBe(200);
  94  |     await api.dispose();
  95  |   });
  96  | });
  97  | 
  98  | test.describe("Bot / crawler perspective", () => {
  99  |   test("Googlebot sees SSR title, h1, canonical", async ({ browser }) => {
  100 |     const ctx = await browser.newContext({
  101 |       userAgent:
  102 |         "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  103 |     });
  104 |     const page = await ctx.newPage();
  105 |     await page.goto("/", { waitUntil: "domcontentloaded" });
  106 |     const title = await page.title();
  107 |     expect(title.length).toBeGreaterThan(3);
  108 |     expect(await page.locator("h1").first().innerText()).toMatch(/\w/);
  109 |     // canonical or og:url should exist for SEO.
  110 |     const canonical = await page.locator('link[rel="canonical"]').count();
  111 |     const ogUrl = await page.locator('meta[property="og:url"]').count();
  112 |     expect(canonical + ogUrl).toBeGreaterThan(0);
  113 |     await ctx.close();
  114 |   });
  115 | 
  116 |   test("Tenant booking page is crawlable", async ({ browser }) => {
  117 |     const ctx = await browser.newContext({
  118 |       userAgent: "Mozilla/5.0 (compatible; bingbot/2.0)",
  119 |     });
  120 |     const page = await ctx.newPage();
  121 |     const res = await page.goto(`/u/${TENANT}`, { waitUntil: "domcontentloaded" });
  122 |     expect(res?.status() ?? 0).toBeLessThan(500);
  123 |     const text = await page.locator("body").innerText().catch(() => "");
  124 |     expect(text.length).toBeGreaterThan(40);
  125 |     await ctx.close();
  126 |   });
  127 | });
  128 | 
```