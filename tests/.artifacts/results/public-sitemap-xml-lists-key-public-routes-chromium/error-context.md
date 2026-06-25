# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: public.spec.ts >> sitemap.xml lists key public routes
- Location: tests/e2e/public.spec.ts:39:1

# Error details

```
Error: sitemap contains /u/acme-studio

expect(received).toContain(expected) // indexOf

Expected substring: "/u/acme-studio"
Received string:    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>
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
    <lastmod>2026-06-25T06:35:59.169Z</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>"
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | const PUBLIC_PATHS = [
  4  |   "/",
  5  |   "/blog",
  6  |   "/blog/welcome-to-que",
  7  |   "/docs",
  8  |   "/docs/getting-started",
  9  |   "/legal/privacy",
  10 |   "/legal/terms",
  11 |   "/legal/refunds",
  12 |   "/u/acme-studio",
  13 |   "/u/beam-co",
  14 | ];
  15 | 
  16 | for (const path of PUBLIC_PATHS) {
  17 |   test(`public route ${path} renders with valid SEO`, async ({ page }) => {
  18 |     const errors: string[] = [];
  19 |     page.on("pageerror", (e) => errors.push(String(e)));
  20 |     page.on("console", (m) => {
  21 |       if (m.type() === "error") errors.push(m.text());
  22 |     });
  23 |     const res = await page.goto(path, { waitUntil: "domcontentloaded" });
  24 |     expect(res?.status(), `status for ${path}`).toBeLessThan(400);
  25 | 
  26 |     const title = await page.title();
  27 |     expect(title.length, `non-empty <title> on ${path}`).toBeGreaterThan(3);
  28 | 
  29 |     const desc = await page.locator('meta[name="description"]').first().getAttribute("content");
  30 |     expect(desc?.length ?? 0, `meta description on ${path}`).toBeGreaterThan(10);
  31 | 
  32 |     const ogTitle = await page.locator('meta[property="og:title"]').first().getAttribute("content");
  33 |     expect(ogTitle?.length ?? 0, `og:title on ${path}`).toBeGreaterThan(3);
  34 | 
  35 |     expect(errors, `no console/page errors on ${path}`).toEqual([]);
  36 |   });
  37 | }
  38 | 
  39 | test("sitemap.xml lists key public routes", async ({ request }) => {
  40 |   const res = await request.get("/sitemap.xml");
  41 |   expect(res.status()).toBe(200);
  42 |   const body = await res.text();
  43 |   for (const p of ["/u/acme-studio", "/u/beam-co"]) {
> 44 |     expect(body, `sitemap contains ${p}`).toContain(p);
     |                                           ^ Error: sitemap contains /u/acme-studio
  45 |   }
  46 | });
  47 | 
  48 | test("robots.txt is served", async ({ request }) => {
  49 |   const res = await request.get("/robots.txt");
  50 |   expect(res.status()).toBe(200);
  51 |   expect(await res.text()).toContain("User-agent");
  52 | });
  53 | 
  54 | test("healthz returns ok", async ({ request }) => {
  55 |   const res = await request.get("/api/public/healthz");
  56 |   expect(res.status()).toBe(200);
  57 |   const body = await res.json();
  58 |   expect(body.status).toBe("ok");
  59 | });
  60 | 
```