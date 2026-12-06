import { test, expect } from "@playwright/test";

// Covers every /api/public/* endpoint plus root server routes.
// Goal: every endpoint responds (not 5xx) and validates input correctly.
//
// Re-pinned 2026-12-06 (E2E follow-up round): several assertions predated
// the current governed contracts and failed against correct behavior —
// the legacy embed loader's 410 retirement (canonical pin:
// embed-booking.spec.ts), the CSRF origin gate firing before validation
// on public POSTs (403 without Origin; canonical pins: personas.spec.ts
// tracker block, contact-submission.spec.ts), and the Phase 7/8 retired
// cron/hook surfaces answering 410 for everyone. Each test below now
// pins the intended contract with its evidence.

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

  test("GET /api/public/embed/<slug>.js → 410 retired (governed publication required)", async ({
    request,
  }) => {
    // Legacy slug-addressed embed loaders are retired: they carry no opaque
    // publication identity and cannot satisfy governed frame authority
    // (src/routes/api/public/embed.$.ts). Canonical pin: embed-booking.spec.ts.
    const r = await request.get("/api/public/embed/acme-studio.js");
    expect(r.status()).toBe(410);
    expect((await r.json()).code).toBe("governed_publication_required");
    expect(r.headers()["cache-control"] ?? "").toContain("no-store");
    expect(r.headers()["x-content-type-options"] ?? "").toBe("nosniff");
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

  test("POST /api/public/marketing/lead validates input", async ({ request, baseURL }) => {
    // Contract (src/routes/api/public/marketing.lead.ts; canonical pin:
    // contact-submission.spec.ts): the CSRF origin gate fires first (403
    // without a matching Origin), then the zod-strict schema (route enum,
    // name, replyAddress, question) fails 422; a valid lead returns 201.
    const noOrigin = await request.post("/api/public/marketing/lead", {
      data: { email: "not-an-email" },
    });
    expect(noOrigin.status()).toBe(403);
    const bad = await request.post("/api/public/marketing/lead", {
      headers: { Origin: baseURL! },
      data: { route: "sales", name: "A", replyAddress: "not-an-email", question: "short" },
    });
    expect(bad.status()).toBe(422);
    const ok = await request.post("/api/public/marketing/lead", {
      headers: { Origin: baseURL! },
      data: {
        route: "sales",
        name: "E2E Coverage Probe",
        replyAddress: `lead+${Date.now()}@example.com`,
        question: "E2E api-coverage lead validation probe — please ignore.",
      },
    });
    expect(ok.status()).toBe(201);
  });

  test("POST /api/public/newsletter/subscribe validates input", async ({ request, baseURL }) => {
    // Origin gate first (403 without Origin); with it satisfied, the
    // route's ZodError branch returns 422 (canonical pin: personas.spec.ts).
    const bad = await request.post("/api/public/newsletter/subscribe", {
      headers: { Origin: baseURL! },
      data: { email: "x" },
    });
    expect(bad.status()).toBe(422);
  });

  test("POST /api/public/track accepts events", async ({ request, baseURL }) => {
    // Same origin gate; a well-formed event is accepted with 204
    // (canonical pin: personas.spec.ts tracker block).
    const r = await request.post("/api/public/track", {
      headers: { Origin: baseURL! },
      data: { session_id: "sess-e2e-1234567", event_type: "pageview", path: "/" },
    });
    expect(r.status()).toBe(204);
  });

  test("POST /api/public/cron/reminders is retired (410)", async ({ request }) => {
    // Phase 7 retirement boundary: reminder delivery moved off this route;
    // it answers 410 fail-closed for everyone, credentialed or not
    // (src/routes/api/public/cron.reminders.ts). The old [200,401,503]
    // set predates the retirement (and accepting 200 was a leftover risk).
    const r = await request.post("/api/public/cron/reminders");
    expect(r.status()).toBe(410);
    expect((await r.json()).error).toBe("reminder_delivery_retired");
  });

  test("POST /api/public/cron/webhooks is retired (410)", async ({ request }) => {
    // Developer-platform retirement: 410 DEVELOPER_PLATFORM_RETIRED, no
    // authentication is evaluated (src/routes/api/public/cron.webhooks.ts).
    const r = await request.post("/api/public/cron/webhooks");
    expect(r.status()).toBe(410);
    expect((await r.json()).error.code).toBe("DEVELOPER_PLATFORM_RETIRED");
  });

  test("POST /api/public/cron/workflows requires auth", async ({ request }) => {
    const r = await request.post("/api/public/cron/workflows");
    expect([401, 503]).toContain(r.status());
  });

  test("POST /api/public/webhook/stripe rejects unsigned", async ({ request }) => {
    const r = await request.post("/api/public/webhook/stripe", {
      data: { fake: true },
      headers: { "stripe-signature": "invalid" },
    });
    expect([400, 503]).toContain(r.status());
  });

  test("POST /api/public/hooks/backup is retired (410)", async ({ request }) => {
    // Disaster-recovery surface retirement: the hook answers 410 for every
    // caller and no signature is ever evaluated
    // (src/routes/api/public/hooks/backup.ts, disaster-recovery-retirement).
    const r = await request.post("/api/public/hooks/backup", { data: {} });
    expect(r.status()).toBe(410);
  });

  test("GET /api/public/oauth/google/callback without code → error response", async ({
    request,
  }) => {
    const r = await request.get("/api/public/oauth/google/callback");
    expect(r.status()).toBeLessThan(500);
  });

  test("GET /api/public/oauth/microsoft/callback without code → error response", async ({
    request,
  }) => {
    const r = await request.get("/api/public/oauth/microsoft/callback");
    expect(r.status()).toBeLessThan(500);
  });
});
