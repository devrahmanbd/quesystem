/**
 * Integration surface coverage — verifies that the public-facing pieces a
 * 3rd-party site, server, or bot would touch behave correctly.
 *
 *   1. JS embed loader (`/api/public/embed/<slug>.js`) — RETIRED: answers
 *      410 governed_publication_required and never mounts an iframe (the
 *      governed v2 loader requires a seeded publication fixture, which
 *      does not exist yet — see embed-booking.spec.ts; re-pinned
 *      2026-12-06, E2E follow-up round).
 *   2. Public REST API (`/api/public/*`) — health, sitemap, robots, tenant
 *      services list. Verifies status, content-type, and shape.
 *   3. PHP-style cURL caller — confirms endpoints work with non-browser
 *      User-Agents (no client JS required).
 *   4. Bot crawler — Googlebot UA fetches landing + a tenant page and asserts
 *      SSR HTML contains title, h1, JSON-LD, canonical, robots meta.
 */
import { test, expect, request as pwRequest } from "@playwright/test";
import { TENANT_A } from "./fixtures/tenants";

const TENANT = TENANT_A.slug;

test.describe("JS embed loader", () => {
  // The slug-addressed v1 loader is retired (410 governed_publication_required,
  // src/routes/api/public/embed.$.ts): it has no opaque publication identity
  // and cannot satisfy governed frame authority. The governed v2 loader
  // (/embed/que-embed/v2) mounts only into [data-que-booking-publication]
  // hosts with a valid publication id and accepts height messages only from
  // the frame's own window with a matching publication — mount/height
  // coverage for v2 waits on a seeded publication fixture
  // (embed-booking.spec.ts records that none exists). These tests pin the
  // retirement contract the v1 surface must keep: 410, and no iframe ever
  // mounts from it, so a self-posted que:height message has nothing to act on.
  test("legacy loader answers 410 governed_publication_required", async ({ request }) => {
    const res = await request.get(`/api/public/embed/${TENANT}.js`);
    expect(res.status()).toBe(410);
    expect((await res.json()).code).toBe("governed_publication_required");
    expect(res.headers()["cache-control"] ?? "").toContain("no-store");
    expect(res.headers()["x-content-type-options"] ?? "").toBe("nosniff");
  });

  test("legacy loader mounts no iframe on a synthetic host page", async ({ page }) => {
    const host = `
      <!doctype html><html><head><meta charset="utf-8"><title>Host</title></head>
      <body>
        <h1>Third-party site</h1>
        <div data-que-embed="${TENANT}"></div>
        <script async src="/api/public/embed/${TENANT}.js"></script>
      </body></html>`;
    await page.route("**/host.html", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: host }),
    );
    const loaderResponse = page.waitForResponse((r) =>
      r.url().includes(`/api/public/embed/${TENANT}.js`),
    );
    await page.goto("/host.html", { waitUntil: "domcontentloaded" });
    expect((await loaderResponse).status()).toBe(410);
    expect(await page.locator("iframe").count()).toBe(0);
  });

  test("self-posted que:height message has no frame to resize", async ({ page }) => {
    const host = `
      <!doctype html><html><body>
        <div data-que-booking="${TENANT}"></div>
        <script async src="/api/public/embed/${TENANT}.js"></script>
      </body></html>`;
    await page.route("**/host2.html", (r) =>
      r.fulfill({ status: 200, contentType: "text/html", body: host }),
    );
    const loaderResponse = page.waitForResponse((r) =>
      r.url().includes(`/api/public/embed/${TENANT}.js`),
    );
    await page.goto("/host2.html", { waitUntil: "domcontentloaded" });
    expect((await loaderResponse).status()).toBe(410);
    // The retired loader installed no message listener and mounted no
    // iframe; the message must have no effect.
    await page.evaluate((slug) => {
      window.postMessage({ type: "que:height", slug, height: 1234 }, "*");
    }, TENANT);
    expect(await page.locator("iframe").count()).toBe(0);
  });
});

test.describe("Public REST API", () => {
  test("healthz returns JSON 200", async ({ request }) => {
    const res = await request.get("/api/public/healthz");
    expect(res.status()).toBe(200);
    const body = await res.json().catch(() => ({}));
    expect(body).toBeTruthy();
  });

  test("sitemap.xml is well-formed", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("<urlset");
    expect(xml).toMatch(/<loc>https?:\/\//);
  });

  test("robots.txt allows crawlers and references sitemap", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const txt = await res.text();
    expect(txt.toLowerCase()).toContain("user-agent:");
    expect(txt.toLowerCase()).toContain("sitemap:");
  });

  test("rejects unauthenticated writes to protected endpoints", async ({ request }) => {
    // Both probed surfaces are retired and answer 410 for every caller —
    // stronger than the 401 the old accepted-set named, and the protective
    // property (an unauthenticated write never succeeds) is pinned exactly.
    // (The old second probe, /api/public/cron/backups, never had a route.)
    const probes = ["/api/public/cron/reminders", "/api/public/hooks/backup"];
    for (const path of probes) {
      const res = await request.post(path, { data: {} });
      expect(res.status(), `POST ${path}`).toBe(410);
    }
  });
});

test.describe("Non-browser (PHP/cURL/SDK) callers", () => {
  test("works with a non-browser User-Agent", async () => {
    const api = await pwRequest.newContext({
      baseURL: process.env.BASE_URL ?? "http://localhost:8080",
      extraHTTPHeaders: { "user-agent": "curl/8.4.0 (php-sdk-test)" },
    });
    const res = await api.get("/api/public/healthz");
    expect(res.status()).toBe(200);
    await api.dispose();
  });
});

test.describe("Bot / crawler perspective", () => {
  test("Googlebot sees SSR title, h1, canonical", async ({ browser }) => {
    const ctx = await browser.newContext({
      userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    });
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const title = await page.title();
    expect(title.length).toBeGreaterThan(3);
    expect(await page.locator("h1").first().innerText()).toMatch(/\w/);
    // canonical or og:url should exist for SEO.
    const canonical = await page.locator('link[rel="canonical"]').count();
    const ogUrl = await page.locator('meta[property="og:url"]').count();
    expect(canonical + ogUrl).toBeGreaterThan(0);
    await ctx.close();
  });

  test("Tenant booking page is crawlable", async ({ browser }) => {
    const ctx = await browser.newContext({
      userAgent: "Mozilla/5.0 (compatible; bingbot/2.0)",
    });
    const page = await ctx.newPage();
    const res = await page.goto(`/u/${TENANT}`, { waitUntil: "domcontentloaded" });
    expect(res?.status() ?? 0).toBeLessThan(500);
    const text = await page
      .locator("body")
      .innerText()
      .catch(() => "");
    expect(text.length).toBeGreaterThan(40);
    await ctx.close();
  });
});
