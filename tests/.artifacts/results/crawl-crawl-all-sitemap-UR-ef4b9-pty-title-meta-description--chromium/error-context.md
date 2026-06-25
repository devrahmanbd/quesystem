# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: crawl.spec.ts >> crawl all sitemap URLs — 200 + non-empty <title>/<meta description>
- Location: tests/e2e/crawl.spec.ts:3:1

# Error details

```
Error: SEO failures

expect(received).toEqual(expected) // deep equality

- Expected  - 1
+ Received  + 3

- Array []
+ Array [
+   "/u/nahid: missing description",
+ ]
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - main [ref=e2]:
    - heading "Documentation" [level=1] [ref=e3]
    - paragraph [ref=e4]: Get up and running with QUE.
    - list [ref=e5]:
      - listitem [ref=e6]:
        - link "Getting started Set up your first tenant in five minutes." [ref=e7] [cursor=pointer]:
          - /url: /docs/getting-started
          - heading "Getting started" [level=2] [ref=e8]
          - paragraph [ref=e9]: Set up your first tenant in five minutes.
  - dialog "Cookie preferences" [ref=e10]:
    - generic [ref=e11]:
      - paragraph [ref=e12]: Cookies & your privacy
      - paragraph [ref=e13]:
        - text: We use essential cookies to run the site, and optional cookies for analytics and marketing. You can change this any time. See our
        - link "cookie policy" [ref=e14] [cursor=pointer]:
          - /url: /legal/cookies
        - text: .
      - generic [ref=e15]:
        - button "Accept all" [ref=e16]
        - button "Reject non-essential" [ref=e17]
        - button "Customize" [ref=e18]
  - region "Notifications alt+T"
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test("crawl all sitemap URLs — 200 + non-empty <title>/<meta description>", async ({ request, page }) => {
  4  |   const sm = await request.get("/sitemap.xml");
  5  |   expect(sm.status()).toBe(200);
  6  |   const xml = await sm.text();
  7  |   const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
  8  |   expect(urls.length).toBeGreaterThan(0);
  9  | 
  10 |   const failures: string[] = [];
  11 |   for (const u of urls) {
  12 |     const path = u.startsWith("http") ? new URL(u).pathname : u;
  13 |     const res = await page.goto(path, { waitUntil: "domcontentloaded" });
  14 |     if (!res || res.status() >= 400) {
  15 |       failures.push(`${path}: HTTP ${res?.status() ?? "?"}`);
  16 |       continue;
  17 |     }
  18 |     const t = await page.title();
  19 |     if (t.length < 4) failures.push(`${path}: empty title`);
  20 |     const d = await page.locator('meta[name="description"]').first().getAttribute("content");
  21 |     if (!d || d.length < 10) failures.push(`${path}: missing description`);
  22 |   }
> 23 |   expect(failures, "SEO failures").toEqual([]);
     |                                    ^ Error: SEO failures
  24 | });
  25 | 
```