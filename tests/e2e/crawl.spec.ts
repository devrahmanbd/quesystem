import { test, expect } from "@playwright/test";

test("crawl all sitemap URLs — 200 + non-empty <title>/<meta description>", async ({ request, page }) => {
  const sm = await request.get("/sitemap.xml");
  expect(sm.status()).toBe(200);
  const xml = await sm.text();
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(0);

  const failures: string[] = [];
  for (const u of urls) {
    const path = u.startsWith("http") ? new URL(u).pathname : u;
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    if (!res || res.status() >= 400) {
      failures.push(`${path}: HTTP ${res?.status() ?? "?"}`);
      continue;
    }
    const t = await page.title();
    if (t.length < 4) failures.push(`${path}: empty title`);
    const d = await page.locator('meta[name="description"]').first().getAttribute("content");
    if (!d || d.length < 10) failures.push(`${path}: missing description`);
  }
  expect(failures, "SEO failures").toEqual([]);
});
