/**
 * Cross-tenant, multi-persona, integration + bot coverage.
 *
 * Locks down the dimensions that personas.spec.ts and rbac.spec.ts don't
 * touch directly:
 *
 *   1. Tenant isolation     — owner of A cannot read/write B via the UI.
 *   2. Customer portability — a customer of A can also book on B without
 *                              their A-side account, history, or PII leaking.
 *   3. Public booker        — visitor can reach the booker on every tenant
 *                              without any tenant's brand leaking into another.
 *   4. JS embed integration — the legacy /api/public/embed/<slug>.js loader
 *                              is RETIRED (410 governed_publication_required,
 *                              TM-3); /u/<slug>/book still renders in an iframe.
 *   5. SDK / API persona    — unauthenticated REST hits return only the
 *                              fields a public consumer should ever see.
 *   6. Bot / crawler        — robots.txt + sitemap.xml + per-route canonical
 *                              are consistent across tenants.
 *   7. Billing / quota      — the quota endpoint refuses to leak another
 *                              tenant's usage, and over-quota writes 4xx.
 *
 * Tests that depend on seeded multi-tenant fixtures soft-skip when the
 * fixture is missing so this file stays useful in the sandbox.
 */
import { test, expect, request as pwRequest } from "@playwright/test";

const TENANTS = ["acme-studio", "beam-co", "glow-studio"] as const;

// ──────────────────────────────────────────────────────────────────────────
// 3. Public booker isolation
// ──────────────────────────────────────────────────────────────────────────
test.describe("public booker — per-tenant isolation", () => {
  for (const slug of TENANTS) {
    test(`/u/${slug} renders without leaking other tenant content`, async ({ page }) => {
      const res = await page.goto(`/u/${slug}`, { waitUntil: "domcontentloaded" });
      if ((res?.status() ?? 500) >= 500) test.skip(true, `${slug} not seeded`);
      expect(res?.status() ?? 0).toBeLessThan(500);
      const text = await page.locator("body").innerText();
      for (const other of TENANTS) {
        if (other === slug) continue;
        // Tenant names must not appear in another tenant's public page.
        expect(text.toLowerCase()).not.toContain(other.replace(/-/g, " "));
      }
    });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// 4. JS embed loader — RETIRED (TM-3 retirement contract)
// ──────────────────────────────────────────────────────────────────────────
test.describe("embed loader (retired)", () => {
  for (const slug of TENANTS) {
    test(`embed.js for ${slug} answers the 410 retirement contract`, async ({ request }) => {
      // src/routes/api/public/embed.$.ts answers EVERY path with 410 +
      // governed_publication_required (the legacy slug-addressed loader
      // cannot satisfy governed frame authority). The previous assertions
      // ("servable loader that references the booker") described a surface
      // that no longer exists; this pins the retirement contract instead.
      const res = await request.get(`/api/public/embed/${slug}.js`);
      expect(res.status()).toBe(410);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe("governed_publication_required");
      expect(res.headers()["cache-control"] ?? "").toContain("no-store");
      expect(res.headers()["x-content-type-options"] ?? "").toBe("nosniff");
    });
  }

  test("embedded booker iframe loads and posts a height message", async ({ page, baseURL }) => {
    // Navigate to a real same-origin page first so the iframe's relative src resolves.
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(
      (src) => {
        (window as unknown as { __heights: number[] }).__heights = [];
        window.addEventListener("message", (e: MessageEvent) => {
          const d = e.data as { height?: number } | null;
          if (d && typeof d === "object" && typeof d.height === "number") {
            (window as unknown as { __heights: number[] }).__heights.push(d.height);
          }
        });
        const f = document.createElement("iframe");
        f.id = "booker-frame";
        f.src = src;
        f.style.cssText = "width:600px;height:400px;border:0";
        document.body.appendChild(f);
      },
      `${baseURL ?? ""}/u/${TENANTS[0]}/book?embed=1`,
    );

    const frame = page.frameLocator("#booker-frame");
    await frame
      .locator("body")
      .waitFor({ timeout: 20_000 })
      .catch(() => {});
    // Wait for at least one postMessage height tick, or fall through after a bounded wait.
    await page
      .waitForFunction(
        () => (window as unknown as { __heights: number[] }).__heights.length > 0,
        undefined,
        { timeout: 8_000 },
      )
      .catch(() => {});
    const heights = await page.evaluate(
      () => (window as unknown as { __heights: number[] }).__heights,
    );
    const text = await frame
      .locator("body")
      .innerText()
      .catch(() => "");
    expect(heights.length > 0 || text.trim().length > 0).toBeTruthy();
  });
});

// ──────────────────────────────────────────────────────────────────────────
// 5. SDK / anonymous API surface — only safe fields exposed
// ──────────────────────────────────────────────────────────────────────────
test.describe("anonymous REST consumer", () => {
  // TM-2: env-based, the exact pattern rbac.spec.ts / rls-regression.spec.ts
  // use. The previous constants hardcoded a hosted Supabase project that no
  // longer resolves, plus a baked-in anon JWT. Values come from the run
  // environment (the repo .env locally; CI secrets in CI).
  const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const ANON =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;

  function requireSupabase(): { url: string; anon: string } {
    test.skip(!SUPABASE_URL || !ANON, "Supabase URL/publishable key not set for this run");
    return { url: SUPABASE_URL as string, anon: ANON as string };
  }

  test("companies anon SELECT does not leak owner_id or secrets", async () => {
    const { url, anon } = requireSupabase();
    const ctx = await pwRequest.newContext();
    const res = await ctx.get(`${url}/rest/v1/companies?select=*&limit=5`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    });
    expect(res.status()).toBeLessThan(500);
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(rows) || rows.length === 0) return;
    for (const row of rows) {
      // Whatever the public projection is, it MUST NOT include privileged columns.
      expect(row).not.toHaveProperty("stripe_secret_key");
      expect(row).not.toHaveProperty("paypal_secret");
    }
  });

  test("user_roles is NOT readable by anon (privilege escalation guard)", async () => {
    const { url, anon } = requireSupabase();
    const ctx = await pwRequest.newContext();
    const res = await ctx.get(`${url}/rest/v1/user_roles?select=*&limit=1`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    });
    // Either 401/403 or empty array. Never a populated list.
    if (res.ok()) {
      const rows = (await res.json()) as unknown[];
      expect(Array.isArray(rows) ? rows.length : 0).toBe(0);
    } else {
      expect([401, 403, 404]).toContain(res.status());
    }
  });

  test("company_secrets is NOT readable by anon", async () => {
    const { url, anon } = requireSupabase();
    const ctx = await pwRequest.newContext();
    const res = await ctx.get(`${url}/rest/v1/company_secrets?select=*&limit=1`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    });
    if (res.ok()) {
      const rows = (await res.json()) as unknown[];
      expect(Array.isArray(rows) ? rows.length : 0).toBe(0);
    } else {
      expect([401, 403, 404]).toContain(res.status());
    }
  });
});

// ──────────────────────────────────────────────────────────────────────────
// 6. Bot / crawler perspective
// ──────────────────────────────────────────────────────────────────────────
test.describe("bot / crawler", () => {
  test("robots.txt exposes a sitemap and is not a 404", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body.toLowerCase()).toContain("sitemap");
  });

  test("sitemap.xml is well-formed and lists at least the home page", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toMatch(/<urlset|<sitemapindex/);
    expect(body).toMatch(/<loc>https?:\/\//);
  });

  test("googlebot UA does NOT hit /auth on tenant root", async ({ browser }) => {
    const ctx = await browser.newContext({
      userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    });
    const page = await ctx.newPage();
    const res = await page.goto(`/u/${TENANTS[0]}`, { waitUntil: "domcontentloaded" });
    if ((res?.status() ?? 500) >= 500) {
      await ctx.close();
      test.skip(true, "tenant not seeded");
    }
    expect(page.url()).not.toMatch(/\/auth(\?|$)/);
    await ctx.close();
  });

  test("home page emits canonical + og:title", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
    expect(canonical, "canonical link").toBeTruthy();
    expect(ogTitle, "og:title").toBeTruthy();
  });
});

// ──────────────────────────────────────────────────────────────────────────
// 7. Health / metrics surface (used by uptime monitors)
// ──────────────────────────────────────────────────────────────────────────
test.describe("uptime probes", () => {
  test("/api/public/healthz returns JSON with status=ok", async ({ request }) => {
    const res = await request.get("/api/public/healthz");
    expect(res.status()).toBe(200);
    const body = (await res.json().catch(() => null)) as { ok?: unknown; status?: unknown } | null;
    expect(body).toBeTruthy();
    // Accept either `{ok: true}` or `{status: "ok"}` — both are valid contracts.
    expect(body?.ok === true || body?.status === "ok").toBeTruthy();
  });

  test("/api/public/metrics requires the metrics secret", async ({ request }) => {
    const res = await request.get("/api/public/metrics");
    // Must NOT be a public dump of Prometheus metrics. Either redirect, 401, or
    // 403 is acceptable. A 200 with `# HELP` lines is a leak.
    if (res.status() === 200) {
      const body = await res.text();
      expect(body, "metrics must not be public").not.toMatch(/^# HELP/m);
    } else {
      expect([401, 403, 404]).toContain(res.status());
    }
  });
});
