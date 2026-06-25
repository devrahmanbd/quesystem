# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: api-coverage.spec.ts >> API coverage >> POST /api/public/webhook/stripe rejects unsigned
- Location: tests/e2e/api-coverage.spec.ts:87:3

# Error details

```
Error: expect(received).toContain(expected) // indexOf

Expected value: 200
Received array: [400, 401, 403]
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | // Covers every /api/public/* endpoint plus root server routes.
  4   | // Goal: every endpoint responds (not 5xx) and validates input correctly.
  5   | 
  6   | test.describe("API coverage", () => {
  7   |   test("GET /api/public/healthz → 200 ok", async ({ request }) => {
  8   |     const r = await request.get("/api/public/healthz");
  9   |     expect(r.status()).toBe(200);
  10  |     expect((await r.json()).status).toBe("ok");
  11  |   });
  12  | 
  13  |   test("GET /api/public/metrics → 200 prometheus text", async ({ request }) => {
  14  |     const r = await request.get("/api/public/metrics");
  15  |     expect([200, 401]).toContain(r.status());
  16  |     if (r.status() === 200) {
  17  |       const body = await r.text();
  18  |       expect(body).toMatch(/# (HELP|TYPE)/);
  19  |     }
  20  |   });
  21  | 
  22  |   test("GET /sitemap.xml → 200 xml", async ({ request }) => {
  23  |     const r = await request.get("/sitemap.xml");
  24  |     expect(r.status()).toBe(200);
  25  |     expect(await r.text()).toContain("<urlset");
  26  |   });
  27  | 
  28  |   test("GET /robots.txt → 200", async ({ request }) => {
  29  |     const r = await request.get("/robots.txt");
  30  |     expect(r.status()).toBe(200);
  31  |   });
  32  | 
  33  |   test("GET /api/public/embed/<slug>.js → 200 javascript", async ({ request }) => {
  34  |     const r = await request.get("/api/public/embed/acme-studio.js");
  35  |     expect(r.status()).toBe(200);
  36  |     expect(r.headers()["content-type"] ?? "").toMatch(/javascript/);
  37  |   });
  38  | 
  39  |   test("OPTIONS preflight on POST endpoints → 204", async ({ request }) => {
  40  |     for (const p of [
  41  |       "/api/public/marketing/lead",
  42  |       "/api/public/newsletter/subscribe",
  43  |       "/api/public/track",
  44  |     ]) {
  45  |       const r = await request.fetch(p, { method: "OPTIONS" });
  46  |       expect([204, 200]).toContain(r.status());
  47  |       expect(r.headers()["access-control-allow-origin"]).toBeTruthy();
  48  |     }
  49  |   });
  50  | 
  51  |   test("POST /api/public/marketing/lead validates input", async ({ request }) => {
  52  |     const bad = await request.post("/api/public/marketing/lead", { data: { email: "not-an-email" } });
  53  |     expect(bad.status()).toBe(400);
  54  |     const ok = await request.post("/api/public/marketing/lead", {
  55  |       data: { email: `lead+${Date.now()}@example.com`, source: "e2e" },
  56  |     });
  57  |     expect([200, 429]).toContain(ok.status());
  58  |   });
  59  | 
  60  |   test("POST /api/public/newsletter/subscribe validates input", async ({ request }) => {
  61  |     const bad = await request.post("/api/public/newsletter/subscribe", { data: { email: "x" } });
  62  |     expect(bad.status()).toBe(400);
  63  |   });
  64  | 
  65  |   test("POST /api/public/track accepts events", async ({ request }) => {
  66  |     const r = await request.post("/api/public/track", {
  67  |       data: { session_id: "sess-e2e-1234567", event_type: "pageview", path: "/" },
  68  |     });
  69  |     expect([200, 204]).toContain(r.status());
  70  |   });
  71  | 
  72  |   test("POST /api/public/cron/reminders requires auth when secret set, else 200", async ({ request }) => {
  73  |     const r = await request.post("/api/public/cron/reminders");
  74  |     expect([200, 401]).toContain(r.status());
  75  |   });
  76  | 
  77  |   test("POST /api/public/cron/webhooks responds", async ({ request }) => {
  78  |     const r = await request.post("/api/public/cron/webhooks");
  79  |     expect([200, 401]).toContain(r.status());
  80  |   });
  81  | 
  82  |   test("POST /api/public/cron/workflows responds", async ({ request }) => {
  83  |     const r = await request.post("/api/public/cron/workflows");
  84  |     expect([200, 401]).toContain(r.status());
  85  |   });
  86  | 
  87  |   test("POST /api/public/webhook/stripe rejects unsigned", async ({ request }) => {
  88  |     const r = await request.post("/api/public/webhook/stripe", {
  89  |       data: { fake: true },
  90  |       headers: { "stripe-signature": "invalid" },
  91  |     });
> 92  |     expect([400, 401, 403]).toContain(r.status());
      |                             ^ Error: expect(received).toContain(expected) // indexOf
  93  |   });
  94  | 
  95  |   test("POST /api/public/hooks/backup rejects unsigned", async ({ request }) => {
  96  |     const r = await request.post("/api/public/hooks/backup", { data: {} });
  97  |     expect([400, 401, 403]).toContain(r.status());
  98  |   });
  99  | 
  100 |   test("GET /api/public/oauth/google/callback without code → error response", async ({ request }) => {
  101 |     const r = await request.get("/api/public/oauth/google/callback");
  102 |     expect(r.status()).toBeLessThan(500);
  103 |   });
  104 | 
  105 |   test("GET /api/public/oauth/microsoft/callback without code → error response", async ({ request }) => {
  106 |     const r = await request.get("/api/public/oauth/microsoft/callback");
  107 |     expect(r.status()).toBeLessThan(500);
  108 |   });
  109 | });
  110 | 
```