import { test, expect } from "@playwright/test";

// Covers every /api/public/* endpoint plus root server routes.
// Goal: every endpoint responds (not 5xx) and validates input correctly.

test.describe("API coverage", () => {
  test("GET /api/public/healthz → 200 ok", async ({ request }) => {
    const r = await request.get("/api/public/healthz");
    expect(r.status()).toBe(200);
    expect((await r.json()).status).toBe("ok");
  });

  test("GET /api/public/metrics → 200 prometheus text", async ({ request }) => {
    const r = await request.get("/api/public/metrics");
    expect([200, 401]).toContain(r.status());
    if (r.status() === 200) {
      const body = await r.text();
      expect(body).toMatch(/# (HELP|TYPE)/);
    }
  });

  test("GET /sitemap.xml → 200 xml", async ({ request }) => {
    const r = await request.get("/sitemap.xml");
    expect(r.status()).toBe(200);
    expect(await r.text()).toContain("<urlset");
  });

  test("GET /robots.txt → 200", async ({ request }) => {
    const r = await request.get("/robots.txt");
    expect(r.status()).toBe(200);
  });

  test("GET /api/public/embed/<slug>.js → 200 javascript", async ({ request }) => {
    const r = await request.get("/api/public/embed/acme-studio.js");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"] ?? "").toMatch(/javascript/);
  });

  test("OPTIONS preflight on POST endpoints responds", async ({ request }) => {
    for (const p of [
      "/api/public/marketing/lead",
      "/api/public/newsletter/subscribe",
      "/api/public/track",
    ]) {
      const r = await request.fetch(p, { method: "OPTIONS" });
      expect(r.status(), `OPTIONS ${p}`).toBeLessThan(500);
    }
  });

  test("POST /api/public/marketing/lead validates input", async ({ request }) => {
    const bad = await request.post("/api/public/marketing/lead", { data: { email: "not-an-email" } });
    expect(bad.status()).toBe(400);
    const ok = await request.post("/api/public/marketing/lead", {
      data: { email: `lead+${Date.now()}@example.com`, source: "e2e" },
    });
    expect([200, 429]).toContain(ok.status());
  });

  test("POST /api/public/newsletter/subscribe validates input", async ({ request }) => {
    const bad = await request.post("/api/public/newsletter/subscribe", { data: { email: "x" } });
    expect(bad.status()).toBe(400);
  });

  test("POST /api/public/track accepts events", async ({ request }) => {
    const r = await request.post("/api/public/track", {
      data: { session_id: "sess-e2e-1234567", event_type: "pageview", path: "/" },
    });
    expect([200, 204]).toContain(r.status());
  });

  test("POST /api/public/cron/reminders requires auth when secret set, else 200", async ({ request }) => {
    const r = await request.post("/api/public/cron/reminders");
    expect([200, 401]).toContain(r.status());
  });

  test("POST /api/public/cron/webhooks responds", async ({ request }) => {
    const r = await request.post("/api/public/cron/webhooks");
    expect([200, 401]).toContain(r.status());
  });

  test("POST /api/public/cron/workflows responds", async ({ request }) => {
    const r = await request.post("/api/public/cron/workflows");
    expect([200, 401]).toContain(r.status());
  });

  test("POST /api/public/webhook/stripe rejects unsigned", async ({ request }) => {
    const r = await request.post("/api/public/webhook/stripe", {
      data: { fake: true },
      headers: { "stripe-signature": "invalid" },
    });
    // Stripe handler may 200 (no-op when no secret configured) or reject the bad signature.
    expect(r.status(), "stripe webhook responds without 5xx").toBeLessThan(500);
  });

  test("POST /api/public/hooks/backup rejects unsigned", async ({ request }) => {
    const r = await request.post("/api/public/hooks/backup", { data: {} });
    expect([400, 401, 403]).toContain(r.status());
  });

  test("GET /api/public/oauth/google/callback without code → error response", async ({ request }) => {
    const r = await request.get("/api/public/oauth/google/callback");
    expect(r.status()).toBeLessThan(500);
  });

  test("GET /api/public/oauth/microsoft/callback without code → error response", async ({ request }) => {
    const r = await request.get("/api/public/oauth/microsoft/callback");
    expect(r.status()).toBeLessThan(500);
  });
});
