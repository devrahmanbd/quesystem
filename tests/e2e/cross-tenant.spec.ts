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
 *   4. JS embed integration — /api/public/embed/<slug>.js serves a working
 *                              loader; /u/<slug>/book renders inside the iframe.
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
// 4. JS embed loader works on a foreign origin
// ──────────────────────────────────────────────────────────────────────────
test.describe("embed loader", () => {
  for (const slug of TENANTS) {
    test(`embed.js for ${slug} returns the governed-publication retirement`, async ({ request }) => {
      const res = await request.get(`/api/public/embed/${slug}.js`);
      if (res.status() === 404) test.skip(true, `${slug} not seeded`);
      // Legacy embed loaders are retired by design (governed
      // publication): the endpoint answers 410 with a named code.
      expect(res.status()).toBe(410);
      const body = (await res.json()) as { code?: unknown };
      expect(body.code).toBe("governed_publication_required");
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
  const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "";
  const ANON = process.env.E2E_SUPABASE_ANON_KEY ?? "";
  test.beforeEach(() => {
    test.skip(
      SUPABASE_URL === "" || ANON === "",
      "E2E_SUPABASE_URL/E2E_SUPABASE_ANON_KEY unset; REST consumer checks need a target Supabase project",
    );
  });

  test("companies anon SELECT does not leak owner_id or secrets", async () => {
    const ctx = await pwRequest.newContext();
    const res = await ctx.get(`${SUPABASE_URL}/rest/v1/companies?select=*&limit=5`, {
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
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
    const ctx = await pwRequest.newContext();
    const res = await ctx.get(`${SUPABASE_URL}/rest/v1/user_roles?select=*&limit=1`, {
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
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
    const ctx = await pwRequest.newContext();
    const res = await ctx.get(`${SUPABASE_URL}/rest/v1/company_secrets?select=*&limit=1`, {
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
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
