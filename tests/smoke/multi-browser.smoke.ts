import { test, expect } from "@playwright/test";

// Minimal cross-browser smoke: verifies the edge/app serves the critical
// public surface across chromium/firefox/webkit. Kept intentionally small
// so it runs in seconds per browser.

const PATHS = [
  { path: "/", contains: /Que|Qubickle|Book|Get Started/i },
  { path: "/pricing", contains: /Pricing|plan/i },
  { path: "/api/public/healthz", status: 200 },
  { path: "/sitemap.xml", contains: /<urlset|<sitemapindex/ },
  { path: "/robots.txt", contains: /User-agent/i },
];

for (const { path, contains, status } of PATHS) {
  test(`GET ${path}`, async ({ page, request }) => {
    if (path.startsWith("/api") || path.endsWith(".xml") || path.endsWith(".txt")) {
      const res = await request.get(path);
      expect(res.status()).toBe(status ?? 200);
      if (contains) expect(await res.text()).toMatch(contains);
      return;
    }
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res?.ok(), `status for ${path}`).toBeTruthy();
    if (contains) await expect(page.locator("body")).toContainText(contains);
  });
}
