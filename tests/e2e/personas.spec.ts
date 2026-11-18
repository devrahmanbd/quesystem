/**
 * Persona E2E coverage.
 *
 * Exercises every persona × every protected surface to lock down RBAC and
 * navigation rules from the user perspective. Pairs with rbac.spec.ts which
 * covers DB-level RLS.
 *
 *   Personas: super_admin, owner, staff, customer, visitor (anon), tracker (anon POST)
 *
 * Each persona signs in via the /auth UI, persists storage to
 * tests/.artifacts/<persona>.json, and then asserts:
 *   - allowed routes render real content (>20 chars, no pageerror)
 *   - forbidden routes either redirect to /auth (visitor) or to /dashboard or
 *     /unauthorized (wrong-role authenticated user) — never crash / 500
 */
import { test, expect, type Page, type BrowserContext } from "@playwright/test";

const PASSWORD = "Test1234!";
const PERSONAS = {
  superAdmin: { email: "super@test.lovable.dev", file: "tests/.artifacts/super.json" },
  owner: { email: "owner-a@test.lovable.dev", file: "tests/.artifacts/owner.json" },
  staff: { email: "staff-a@test.lovable.dev", file: "tests/.artifacts/staff.json" },
  customer: { email: "customer-a@test.lovable.dev", file: "tests/.artifacts/customer.json" },
} as const;

// Surfaces grouped by who *should* see real content (HTTP <500 + no redirect to /auth).
const ROUTES = {
  superAdminOnly: ["/admin", "/admin/permissions"],
  ownerArea: ["/dashboard", "/dashboard/services", "/dashboard/bookings", "/dashboard/billing"],
  staffArea: ["/staff"],
  customerArea: ["/account/bookings", "/account/reviews"],
  publicOnly: ["/", "/pricing", "/about", "/contact", "/blog"],
} as const;

async function signIn(page: Page, email: string) {
  // Pre-dismiss cookie banner so it doesn't intercept the submit click.
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    } catch {}
  });
  await page.goto("/auth");
  // The /auth page opens on a landing chooser; the email form lives in
  // the "main" view behind the "Sign in" choice. Wait for either state,
  // then click through when the chooser is showing.
  const signInChoice = page.getByRole("button", { name: "Sign in", exact: true });
  const emailInput = page.locator('input[type="email"]').first();
  await Promise.race([
    signInChoice.waitFor({ state: "visible", timeout: 15_000 }),
    emailInput.waitFor({ state: "visible", timeout: 15_000 }),
  ]);
  if (await signInChoice.isVisible().catch(() => false)) {
    await signInChoice.click();
  }
  await emailInput.waitFor({ timeout: 15_000 });
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page
    .getByRole("button", { name: /^sign in$/i })
    .first()
    .click();
  await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 30_000 });
}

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
    const text =
      (await page
        .locator("body")
        .innerText()
        .catch(() => "")) ?? "";
    expect(text, `blocked surface ${route} should not expose protected UI`).toMatch(
      /unauthor|forbidden|sign in|log in|not allowed|access|claim your profile|welcome to que|onboarding|not linked to a team/i,
    );
  }
  await page.close();
}

// ---------- session warm-up ----------
test.describe.serial("Persona sessions", () => {
  for (const [name, cfg] of Object.entries(PERSONAS)) {
    test(`sign in: ${name}`, async ({ page, context }) => {
      await signIn(page, cfg.email);
      await context.storageState({ path: cfg.file });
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
test.describe("Persona: tracker (anonymous POST)", () => {
  test("can POST analytics event without auth", async ({ request }) => {
    const r = await request.post("/api/public/track", {
      data: {
        session_id: `sess-${Date.now()}-persona`,
        event_type: "pageview",
        path: "/",
      },
    });
    expect([200, 204]).toContain(r.status());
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
    const r = await request.post("/api/public/newsletter/subscribe", { data: { email: "x" } });
    expect(r.status()).toBe(400);
  });

  test("healthz remains public", async ({ request }) => {
    const r = await request.get("/api/public/healthz");
    expect(r.status()).toBe(200);
  });
});
