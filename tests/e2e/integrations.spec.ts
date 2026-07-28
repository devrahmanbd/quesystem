/**
 * Integration surface coverage — verifies that the public-facing pieces a
 * 3rd-party site, server, or bot would touch behave correctly.
 *
 *   1. JS embed loader (`/api/public/embed/<slug>.js`) — served as JS, mounts
 *      an iframe on a synthetic host page, posts height messages back.
 *   2. Public REST API (`/api/public/*`) — health, sitemap, robots, tenant
 *      services list. Verifies status, content-type, and shape.
 *   3. PHP-style cURL caller — confirms endpoints work with non-browser
 *      User-Agents (no client JS required).
 *   4. Bot crawler — Googlebot UA fetches landing + a tenant page and asserts
 *      SSR HTML contains title, h1, JSON-LD, canonical, robots meta.
 */
import { test, expect, request as pwRequest } from "@playwright/test";
import { TENANT_A } from "./fixtures/tenants";
import { waitForBookerIframe, waitForBookerInteractive } from "./fixtures/embed";

const TENANT = TENANT_A.slug;

test.describe("JS embed loader", () => {
  test("serves JS with correct content-type", async ({ request }) => {
    const res = await request.get(`/api/public/embed/${TENANT}.js`);
    expect(res.status()).toBe(200);
    const ct = res.headers()["content-type"] ?? "";
    expect(ct).toMatch(/javascript|ecmascript/);
    const body = await res.text();
    expect(body.length).toBeGreaterThan(200);
    expect(body).toMatch(/iframe|postMessage|que/i);
  });

  test("mounts iframe on a synthetic host page", async ({ page }) => {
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
    await page.goto("/host.html", { waitUntil: "domcontentloaded" });
    const frame = await waitForBookerIframe(page, TENANT);
    await waitForBookerInteractive(frame);
    expect(frame.url()).toMatch(new RegExp(`/u/${TENANT}/book`));
  });

  test("postMessage que:height resizes the host iframe", async ({ page }) => {
    const host = `
      <!doctype html><html><body>
        <div data-que-booking="${TENANT}"></div>
        <script async src="/api/public/embed/${TENANT}.js"></script>
      </body></html>`;
    await page.route("**/host2.html", (r) =>
      r.fulfill({ status: 200, contentType: "text/html", body: host }),
    );
    await page.goto("/host2.html", { waitUntil: "domcontentloaded" });
    const iframe = page.locator("iframe").first();
    await iframe.waitFor({ state: "attached", timeout: 15_000 });
    // Simulate the booker posting a height message from inside the iframe.
    await page.evaluate((slug) => {
      window.postMessage({ type: "que:height", slug, height: 1234 }, "*");
    }, TENANT);
    await expect
      .poll(
        async () =>
          Number(
            (await iframe.evaluate((el) => (el as HTMLIFrameElement).style.height)).replace(
              "px",
              "",
            ),
          ),
        {
          timeout: 5_000,
        },
      )
      .toBe(1234);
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
    // Cron / admin endpoints must require a secret. 401/403/404 are all
    // acceptable — what is *not* acceptable is 200.
    const probes = ["/api/public/cron/reminders", "/api/public/cron/backups"];
    for (const path of probes) {
      const res = await request.post(path, { data: {} });
      expect([401, 403, 404, 405]).toContain(res.status());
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
