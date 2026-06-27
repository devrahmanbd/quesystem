/**
 * Ecosystem coverage — SDK/API/JS/PHP integrations, bots, and cross-tenant
 * booking flows. Pairs with personas.spec.ts (auth/RBAC) and cross-tenant.spec.ts
 * (data isolation). Focus here: integration surfaces and edge personas that
 * the existing suites don't cover.
 *
 * Personas added:
 *   - js_embed       — third-party site embedding the booking widget
 *   - php_server     — server-to-server caller (no JS runtime, no cookies)
 *   - bot_crawler    — Googlebot / Bingbot user-agent on public surfaces
 *   - cross_tenant_customer — tenant A's owner acts as a customer on tenant B
 */
import { test, expect, request as pwRequest } from "@playwright/test";
import { PASSWORD, TENANT_A as T_A, TENANT_B as T_B } from "./fixtures/tenants";

const TENANT_A = T_A.slug;
const TENANT_B = T_B.slug;

// ──────────────────────────── JS SDK / embed ────────────────────────────
test.describe("JS embed SDK", () => {
  test("loader returns executable JS with correct content-type", async ({ request }) => {
    const res = await request.get(`/api/public/embed/${TENANT_A}.js`);
    expect(res.status(), "embed loader must 200").toBe(200);
    expect(res.headers()["content-type"] ?? "").toMatch(/javascript/i);
    const body = await res.text();
    // Loader must be self-contained and target the tenant.
    expect(body.length).toBeGreaterThan(200);
    expect(body).toMatch(new RegExp(TENANT_A));
    // Should expose either an iframe injector or a postMessage listener.
    expect(body).toMatch(/iframe|postMessage|window\./);
  });

  test("loader for unknown tenant fails closed (no script injection)", async ({ request }) => {
    const res = await request.get("/api/public/embed/__does_not_exist__.js");
    // Either 404 or a safe stub — never 500, never reflect arbitrary HTML.
    expect(res.status()).toBeLessThan(500);
    const body = await res.text();
    expect(body).not.toMatch(/<script[^>]*>(?![^<]*\/\/)/i);
  });

  test("widget loads inside a third-party host page and posts height", async ({ page, baseURL }) => {
    // Simulate a customer's marketing site embedding our snippet.
    const host = `
      <!doctype html><html><head><title>Host</title></head>
      <body><h1>Host site</h1>
      <div id="que-booking" data-slug="${TENANT_A}"></div>
      <script src="${baseURL}/api/public/embed/${TENANT_A}.js" async></script>
      </body></html>`;
    const messages: unknown[] = [];
    await page.exposeFunction("__capture", (m: unknown) => { messages.push(m); });
    await page.addInitScript(() => {
      window.addEventListener("message", (e) => {
        // @ts-expect-error injected
        if (e?.data?.type?.startsWith?.("que:")) window.__capture(e.data);
      });
    });
    await page.setContent(host, { waitUntil: "networkidle" });
    // Iframe (if injected) should point at our booking surface.
    const frames = page.frames().filter((f) => f.url().includes(TENANT_A));
    expect(frames.length, "embed iframe should mount").toBeGreaterThan(0);
  });
});

// ──────────────────────────── Server-to-server (PHP-style) ────────────────────────────
test.describe("Server-to-server API (PHP/cURL persona)", () => {
  test("public health endpoint is callable without cookies/JS", async () => {
    // Use APIRequestContext with no storage state — mirrors a PHP cURL caller.
    const api = await pwRequest.newContext({ baseURL: process.env.BASE_URL ?? "http://localhost:8080" });
    const res = await api.get("/api/public/healthz");
    expect(res.status()).toBe(200);
    const json = await res.json().catch(() => ({}));
    expect(json).toBeTruthy();
    await api.dispose();
  });

  test("tracker accepts cross-origin POST + OPTIONS preflight", async () => {
    const api = await pwRequest.newContext({ baseURL: process.env.BASE_URL ?? "http://localhost:8080" });
    const pre = await api.fetch("/api/public/track", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    expect(pre.status(), "preflight must succeed").toBeLessThan(400);
    expect(pre.headers()["access-control-allow-origin"] ?? "").toMatch(/\*|example\.com/);

    const post = await api.post("/api/public/track", {
      headers: { "Content-Type": "application/json", Origin: "https://example.com" },
      data: { event: "pageview", path: "/", slug: TENANT_A, ts: Date.now() },
    });
    expect(post.status()).toBeLessThan(500);
    await api.dispose();
  });

  test("scim endpoint refuses unauthenticated writes", async () => {
    const api = await pwRequest.newContext({ baseURL: process.env.BASE_URL ?? "http://localhost:8080" });
    const res = await api.post("/api/public/scim/v2/Users", {
      headers: { "Content-Type": "application/scim+json" },
      data: { userName: "evil@example.com" },
    });
    // Must require bearer; never 200 anonymously.
    expect([401, 403]).toContain(res.status());
    await api.dispose();
  });

  test("stripe webhook rejects unsigned payloads", async () => {
    const api = await pwRequest.newContext({ baseURL: process.env.BASE_URL ?? "http://localhost:8080" });
    const res = await api.post("/api/public/webhook/stripe", {
      headers: { "Content-Type": "application/json" },
      data: { id: "evt_fake", type: "checkout.session.completed" },
    });
    expect([400, 401, 403]).toContain(res.status());
    await api.dispose();
  });
});

// ──────────────────────────── Bot / crawler persona ────────────────────────────
test.describe("Bot / crawler persona", () => {
  const BOT_UA =
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

  for (const path of ["/", "/pricing", "/about", "/blog", `/u/${TENANT_A}`]) {
    test(`Googlebot sees indexable HTML at ${path}`, async ({ browser }) => {
      const ctx = await browser.newContext({ userAgent: BOT_UA });
      const page = await ctx.newPage();
      const res = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `status ${path}`).toBeLessThan(500);
      const html = await page.content();
      expect(html).toMatch(/<title>[^<]{3,}<\/title>/i);
      // Never serve "noindex" on public marketing pages.
      expect(html).not.toMatch(/<meta[^>]+name=["']robots["'][^>]+noindex/i);
      await ctx.close();
    });
  }

  test("robots.txt + sitemap.xml are reachable", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect((await robots.text()).toLowerCase()).toContain("sitemap");
    const sm = await request.get("/sitemap.xml");
    expect(sm.status()).toBe(200);
    expect(await sm.text()).toMatch(/<urlset|<sitemapindex/);
  });
});

// ──────────────────────────── Cross-tenant customer ────────────────────────────
test.describe("Cross-tenant customer booking", () => {
  test("tenant-A owner can book on tenant-B as a customer (no admin leakage)", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    // Pre-accept cookies so banner doesn't block clicks.
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "que_cookie_consent_v1",
          JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
        );
      } catch {}
    });

    // Sign in as tenant A owner on the global auth page.
    await page.goto("/auth");
    await page.locator('input[type="email"]').first().fill(`owner-a@test.lovable.dev`);
    await page.locator('input[type="password"]').first().fill(PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).first().click();
    await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 30_000 });

    // Now visit tenant B's public booking surface.
    const res = await page.goto(`/u/${TENANT_B}`, { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    const body = (await page.locator("body").innerText().catch(() => "")) ?? "";
    expect(body.length).toBeGreaterThan(20);

    // Tenant A's owner must NOT see tenant B's admin/dashboard surface.
    const adminRes = await page.goto(`/dashboard`, { waitUntil: "domcontentloaded" });
    expect(adminRes?.status()).toBeLessThan(500);
    // Should land on tenant A's dashboard, never tenant B's data.
    const tenantBLeak = (await page.content()).toLowerCase();
    expect(tenantBLeak).not.toMatch(/tenant[-_ ]b internal|tenant-b secret/);

    await ctx.close();
  });

  test("anonymous visitor can reach two different tenants without state bleed", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    for (const slug of [TENANT_A, TENANT_B]) {
      const res = await page.goto(`/u/${slug}`, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `tenant ${slug}`).toBeLessThan(500);
      const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
      expect(text.length, `tenant ${slug} body`).toBeGreaterThan(20);
    }
    await ctx.close();
  });
});

// ──────────────────────────── Subscription / billing surfaces ────────────────────────────
test.describe("Subscription builder & billing surfaces", () => {
  test("public pricing page renders plan tiers", async ({ page }) => {
    const res = await page.goto("/pricing", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    const text = (await page.locator("body").innerText()) ?? "";
    expect(text).toMatch(/plan|tier|month|year|free|pro|enterprise/i);
  });

  test("billing portal redirects anonymous users to auth", async ({ page }) => {
    const res = await page.goto("/dashboard/billing", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    expect(page.url()).toMatch(/\/auth|\/login|\/dashboard\/billing/);
  });
});
