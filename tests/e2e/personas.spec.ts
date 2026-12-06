/**
 * Persona E2E coverage.
 *
 * Exercises every persona × every protected surface to lock down RBAC and
 * navigation rules from the user perspective. Pairs with rbac.spec.ts which
 * covers DB-level RLS.
 *
 *   Personas: super_admin, owner, staff, customer, visitor (anon), tracker (anon POST)
 *
 * Persona sessions are produced by the setup project
 * (tests/e2e/auth.setup.ts), which performs the real /auth UI sign-in
 * per persona and persists storage to tests/.artifacts/<persona>.json.
 * This file then asserts, per persona:
 *   - allowed routes render real content (>20 chars, no pageerror)
 *   - forbidden routes either redirect to /auth (visitor) or to /dashboard or
 *     /unauthorized (wrong-role authenticated user) — never crash / 500
 */
import { test, expect, type BrowserContext } from "@playwright/test";

const PERSONAS = {
  // admin@test.local holds the actual super_admin role row (whitelisted by
  // the guard_super_admin_assignment trigger); super@test.lovable.dev can
  // never hold it — see fixtures/tenants.ts (Phase 01 continuation).
  superAdmin: { email: "admin@test.local", file: "tests/.artifacts/super.json", home: "/admin" },
  owner: {
    email: "owner-a@test.lovable.dev",
    file: "tests/.artifacts/owner.json",
    home: "/dashboard",
  },
  staff: { email: "staff-a@test.lovable.dev", file: "tests/.artifacts/staff.json", home: "/staff" },
  customer: {
    email: "customer-a@test.lovable.dev",
    file: "tests/.artifacts/customer.json",
    home: "/account/bookings",
  },
} as const;

// Surfaces grouped by who *should* see real content (HTTP <500 + no redirect to /auth).
const ROUTES = {
  superAdminOnly: ["/admin", "/admin/permissions"],
  ownerArea: ["/dashboard", "/dashboard/services", "/dashboard/bookings", "/dashboard/billing"],
  staffArea: ["/staff"],
  customerArea: ["/account/bookings", "/account/reviews"],
  publicOnly: ["/", "/pricing", "/about", "/contact", "/blog"],
} as const;

async function expectRenders(ctx: BrowserContext, route: string) {
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 20, undefined, {
    timeout: 10_000,
  });
  const text =
    (await page
      .locator("body")
      .innerText()
      .catch(() => "")) ?? "";
  expect(text.length, `non-empty body on ${route}`).toBeGreaterThan(20);
  expect(errors, `no pageerror on ${route}`).toEqual([]);
  await page.close();
}

async function expectBlocked(ctx: BrowserContext, route: string, allowedRedirects: RegExp[]) {
  const page = await ctx.newPage();
  const res = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(res?.status(), `status for ${route}`).toBeLessThan(500);
  await page.waitForURL(
    (u) =>
      allowedRedirects.some((rx) => rx.test(u.pathname)) ||
      u.pathname === new URL(route, u.origin).pathname,
    { timeout: 10_000 },
  );
  await page.waitForFunction(() => (document.body?.innerText?.length ?? 0) > 0, undefined, {
    timeout: 10_000,
  });
  const final = new URL(page.url()).pathname;
  // Must have either redirected to an allowed location OR rendered a clear
  // "no access" placeholder rather than the protected page itself.
  const redirected = allowedRedirects.some((rx) => rx.test(final));
  if (!redirected) {
    // Poll for the denial copy instead of reading the body once: the
    // workspace shell renders before the access decision lands, so a
    // single immediate read races the denial state (Phase 01 hygiene —
    // several blocked-from failures were this race, not real exposures).
    const denial =
      /unauthor|forbidden|sign in|log in|not allowed|access|claim your profile|welcome to que|onboarding|not linked to a team/i;
    await page
      .waitForFunction(
        (src) => new RegExp(src, "i").test(document.body?.innerText ?? ""),
        denial.source,
        { timeout: 10_000 },
      )
      .catch(() => {});
    const text =
      (await page
        .locator("body")
        .innerText()
        .catch(() => "")) ?? "";
    expect(text, `blocked surface ${route} should not expose protected UI`).toMatch(denial);
  }
  await page.close();
}

// ---------- session warm-up ----------
// The credential sign-in itself is exercised once per persona by the
// setup project (tests/e2e/auth.setup.ts), which also writes cfg.file.
// This describe used to sign in again and re-save the state, but the
// product's auth guard allows only 5 password sign-ins per email+IP
// per 15 minutes (src/lib/auth-protection.functions.ts) — with the
// setup project, auth.spec and dashboard-smoke also signing owner-a
// in through the UI, the suite exhausted the budget and these tests
// timed out in CI (run 47639297748). What remains persona-specific —
// that the produced session authenticates the persona's own surface —
// is asserted here against the setup-produced state.
test.describe.serial("Persona sessions", () => {
  for (const [name, cfg] of Object.entries(PERSONAS)) {
    test(`sign in: ${name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: cfg.file });
      await expectRenders(ctx, cfg.home);
      await ctx.close();
    });
  }
});

// ---------- super_admin ----------
test.describe("Persona: super_admin", () => {
  for (const r of [...ROUTES.superAdminOnly, ...ROUTES.ownerArea]) {
    test(`super admin sees ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.superAdmin.file });
      await expectRenders(ctx, r);
      await ctx.close();
    });
  }
});

// ---------- owner (tenant admin) ----------
test.describe("Persona: owner", () => {
  for (const r of ROUTES.ownerArea) {
    test(`owner sees ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.owner.file });
      await expectRenders(ctx, r);
      await ctx.close();
    });
  }
  for (const r of ROUTES.superAdminOnly) {
    test(`owner blocked from ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.owner.file });
      await expectBlocked(ctx, r, [/^\/dashboard/, /^\/unauthorized/, /^\/$/]);
      await ctx.close();
    });
  }
});

// ---------- staff ----------
test.describe("Persona: staff", () => {
  for (const r of ROUTES.staffArea) {
    test(`staff sees ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.staff.file });
      await expectRenders(ctx, r);
      await ctx.close();
    });
  }
  for (const r of [...ROUTES.superAdminOnly, "/dashboard/billing", "/dashboard/payments"]) {
    test(`staff blocked from ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.staff.file });
      await expectBlocked(ctx, r, [
        /^\/staff/,
        /^\/dashboard$/,
        /^\/unauthorized/,
        /^\/auth/,
        /^\/$/,
      ]);
      await ctx.close();
    });
  }
});

// ---------- customer ----------
test.describe("Persona: customer", () => {
  for (const r of ROUTES.customerArea) {
    test(`customer sees ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.customer.file });
      await expectRenders(ctx, r);
      await ctx.close();
    });
  }
  for (const r of [...ROUTES.superAdminOnly, ...ROUTES.ownerArea, ...ROUTES.staffArea]) {
    test(`customer blocked from ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: PERSONAS.customer.file });
      await expectBlocked(ctx, r, [/^\/account/, /^\/$/, /^\/auth/, /^\/unauthorized/]);
      await ctx.close();
    });
  }
});

// ---------- visitor (no session) ----------
test.describe("Persona: visitor (anon)", () => {
  for (const r of ROUTES.publicOnly) {
    test(`visitor sees public ${r}`, async ({ browser }) => {
      const ctx = await browser.newContext();
      await expectRenders(ctx, r);
      await ctx.close();
    });
  }
  for (const r of [
    ...ROUTES.superAdminOnly,
    ...ROUTES.ownerArea,
    ...ROUTES.staffArea,
    ...ROUTES.customerArea,
  ]) {
    test(`visitor redirected from ${r} → /auth`, async ({ browser }) => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      const res = await page.goto(r, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `status for ${r}`).toBeLessThan(500);
      await page.waitForURL(/\/(auth|login|u\/.+\/login)/, { timeout: 10_000 });
      const path = new URL(page.url()).pathname;
      // Customer area uses tenant login pages (/u/$slug/login), others use /auth.
      expect(path, `visitor must be sent to a login surface from ${r}`).toMatch(
        /\/(auth|login|u\/.+\/login)/,
      );
      await ctx.close();
    });
  }
});

// ---------- tracker (anonymous instrumentation) ----------
// Origin note (hardening round, 2026-11-27): the public POST
// endpoints enforce the CSRF origin gate (src/lib/csrf.server.ts,
// hardened in fb019935) — a POST with NO Origin header is refused
// 403 "missing-origin" BY DESIGN. Playwright's `request` fixture
// sends no Origin by default, so these specs send the served origin
// explicitly. The 403s they used to hit were the gate working, not
// an endpoint defect.
const SERVED_ORIGIN = new URL(process.env.BASE_URL ?? "https://staging.qubickle.com").origin;

test.describe("Persona: tracker (anonymous POST)", () => {
  test("can POST analytics event without auth", async ({ request }) => {
    const r = await request.post("/api/public/track", {
      headers: { Origin: SERVED_ORIGIN },
      data: {
        session_id: `sess-${Date.now()}-persona`,
        event_type: "pageview",
        path: "/",
      },
    });
    // With the origin gate satisfied, a well-formed event is
    // accepted: the endpoint answers 204 No Content.
    expect(r.status()).toBe(204);
  });

  test("cannot read analytics_events table from the anon Data API", async ({ request }) => {
    const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
    const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY!;
    const r = await request.get(`${url}/rest/v1/analytics_events?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    // RLS must deny — either 401/403 or 200 with empty array (no rows visible).
    if (r.status() === 200) {
      expect(await r.json()).toEqual([]);
    } else {
      expect([401, 403, 404]).toContain(r.status());
    }
  });

  test("cannot subscribe newsletter with invalid email", async ({ request }) => {
    const r = await request.post("/api/public/newsletter/subscribe", {
      headers: { Origin: SERVED_ORIGIN },
      data: { email: "x" },
    });
    // 422, not 400: the endpoint's explicit ZodError branch returns
    // 422 for validation failures (deliberate contract in the route).
    // The old 400 expectation predates that contract; the 403 seen
    // before was the origin gate firing first (see note above).
    expect(r.status()).toBe(422);
  });

  test("healthz remains public", async ({ request }) => {
    const r = await request.get("/api/public/healthz");
    expect(r.status()).toBe(200);
  });
});
