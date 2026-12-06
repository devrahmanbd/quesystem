import { test, expect } from "@playwright/test";

// Network-bound crawl; allow more retries to absorb cold-cache flakiness.
test.describe.configure({ retries: 3 });

// Crawl every URL in the sitemap and assert 200 + SEO basics.
// Use the API request context (not a Page) so we can fan out in parallel
// and avoid the 30s per-test cap when the sitemap grows.
test("crawl all sitemap URLs — 200 + non-empty <title>/<meta description>", async ({ request }) => {
  test.setTimeout(120_000);

  const sm = await request.get("/sitemap.xml");
  expect(sm.status()).toBe(200);
  const xml = await sm.text();
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(0);

  const checkOne = async (u: string): Promise<string | null> => {
    const path = u.startsWith("http") ? new URL(u).pathname : u;
    const res = await request.get(path);
    if (!res.ok()) return `${path}: HTTP ${res.status()}`;
    // The sitemap deliberately also lists non-HTML resources (the RSS
    // feed and the sitemap itself — src/routes/sitemap[.]xml.ts); those
    // carry no <title>/<meta description> semantics, so the SEO checks
    // apply to HTML pages only. Every listed URL must still return 200.
    const contentType = res.headers()["content-type"] ?? "";
    if (!contentType.includes("text/html")) return null;
    const html = await res.text();
    const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "";
    if (title.length < 4) return `${path}: empty title`;
    const desc = html.match(
      /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i,
    )?.[1];
    if (!desc || desc.length < 10) return `${path}: missing description`;
    return null;
  };

  // Bounded concurrency: 8 parallel requests keeps the dev server happy.
  const failures: string[] = [];
  const queue = [...urls];
  const workers = Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const u = queue.shift();
      if (!u) break;
      const f = await checkOne(u);
      if (f) failures.push(f);
    }
  });
  await Promise.all(workers);

  expect(failures, "SEO failures").toEqual([]);
});
