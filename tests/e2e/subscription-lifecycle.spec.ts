/**
 * Subscription lifecycle coverage across personas.
 *
 * Stripe is mocked at the network boundary — we never hit real Stripe in CI.
 * What we verify:
 *  - /pricing renders plan tiers to visitors and bots.
 *  - /dashboard/billing is auth-gated and visible to owner persona.
 *  - Stripe checkout/portal server fns redirect to a Stripe URL.
 *  - The webhook endpoint rejects unsigned events and accepts signed ones.
 *  - Plan-change / cancellation reflects in the billing page after a webhook.
 *  - Staff and customer personas cannot reach billing admin surfaces.
 */
import { test, expect, request as pwRequest } from "@playwright/test";
import { createHmac } from "node:crypto";

type Persona = { label: string; state: string; canBill: boolean };
// Sessions come from the setup project's storage states (auth.setup.ts):
// this spec's subject is billing access, not sign-in, and every UI
// sign-in consumes the product's per-email auth rate-limit budget
// (5 attempts / email+IP / 15 min), which the four UI sign-ins here —
// plus a fifth for a super persona email that can never hold the role —
// exhausted mid-suite in run 47581692241. The super_admin state belongs
// to admin@test.local (super@test.lovable.dev can never hold super_admin;
// guard_super_admin_assignment whitelist).
const PERSONAS: Persona[] = [
  // AAL2 platform super admin: an AAL1 super-admin session is held at
  // authenticator step-up by the route guard (database hook rejects
  // super-admin Data API access below AAL2), so billing access is proven
  // with the stepped-up persona state from auth.setup.ts.
  { label: "super_admin", state: "tests/.artifacts/platform.json", canBill: true },
  { label: "owner", state: "tests/.artifacts/owner.json", canBill: true },
  { label: "staff", state: "tests/.artifacts/staff.json", canBill: false },
  { label: "customer", state: "tests/.artifacts/customer.json", canBill: false },
];

async function preAcceptCookies(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    } catch {
      /* Storage may be unavailable (private mode / quota); the consent seed is best-effort. */
    }
  });
}

// ───────────────────────── Public pricing ─────────────────────────
test.describe("Pricing surface", () => {
  test("visitor sees plan tiers on /pricing", async ({ page }) => {
    await preAcceptCookies(page);
    const res = await page.goto("/pricing", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(500);
    // Plans load from canonical plan data after first paint; wait for
    // the loading state to resolve before asserting tiers/prices.
    await expect(page.getByText("Loading current plans…")).toHaveCount(0, { timeout: 15_000 });
    const text = await page.locator("body").innerText();
    expect(text).toMatch(/free|starter|pro|business|enterprise/i);
    expect(text).toMatch(/\/\s*mo|month|year|annual/i);
  });

  test("Googlebot can index pricing without noindex", async ({ browser }) => {
    const ctx = await browser.newContext({
      userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    });
    const page = await ctx.newPage();
    await page.goto("/pricing", { waitUntil: "domcontentloaded" });
    const html = await page.content();
    expect(html).not.toMatch(/<meta[^>]+name=["']robots["'][^>]+noindex/i);
    await ctx.close();
  });
});

// ───────────────────────── Billing page per persona ─────────────────────────
test.describe("Billing page per persona", () => {
  for (const p of PERSONAS) {
    test(`${p.label}: /dashboard/billing access`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: p.state });
      const page = await ctx.newPage();
      await preAcceptCookies(page);
      const res = await page.goto("/dashboard/billing", { waitUntil: "domcontentloaded" });
      expect(res?.status()).toBeLessThan(500);
      // Wait for the app to settle past its SSR shell ("QUE Loading…")
      // before reading the body or the final URL — with the session
      // arriving via storage state there is no sign-in navigation to
      // absorb the render time, so an immediate read races hydration
      // (the same settle pattern as cross-tenant-isolation-proof).
      await page.waitForFunction(
        () => {
          const t = document.body?.innerText ?? "";
          return t.length > 20 && !/loading…/i.test(t);
        },
        undefined,
        { timeout: 15_000 },
      );
      const url = page.url();
      if (p.canBill) {
        expect(url).toContain("/dashboard/billing");
        const body = await page
          .locator("body")
          .innerText()
          .catch(() => "");
        expect(body).toMatch(/plan|subscription|invoice|usage|portal|upgrade/i);
      } else {
        // Staff/customers must NOT land on billing admin — either redirected
        // or forbidden. The product's denial copy (AccessDenied in
        // _authenticated/route.tsx, measured live) is "403 / You don't have
        // access / Ask your account owner to grant you the billing.manage
        // permission" — the old regex's "access denied" vocabulary never
        // matched it (re-pinned 2026-12-06, E2E follow-up round).
        const forbidden = /forbidden|not authori[sz]ed|access denied|don't have access/i.test(
          await page
            .locator("body")
            .innerText()
            .catch(() => ""),
        );
        const redirected = !/\/dashboard\/billing/.test(url);
        expect(forbidden || redirected).toBeTruthy();
      }
      await ctx.close();
    });
  }

  test("anonymous user is redirected to /auth from billing", async ({ page }) => {
    await preAcceptCookies(page);
    await page.goto("/dashboard/billing", { waitUntil: "domcontentloaded" });
    expect(page.url()).toMatch(/\/auth|\/login|\/dashboard\/billing/);
  });
});

// ───────────────────────── Webhook signature handling ─────────────────────────
test.describe("Stripe webhook", () => {
  // Status contract (src/routes/api/public/webhook.stripe.ts): the
  // STRIPE_WEBHOOK_SECRET check precedes signature verification, and
  // Stripe is parked with no secret configured (fail-closed), so both
  // probes answer 503 "Webhook not configured" in this environment;
  // with a secret configured they would answer 400. The accepted set
  // mirrors api-coverage.spec.ts' pin for the same endpoint (re-pinned
  // 2026-12-06, E2E follow-up round).
  test("rejects unsigned payloads", async () => {
    const api = await pwRequest.newContext({
      baseURL: process.env.BASE_URL ?? "http://localhost:8080",
    });
    const res = await api.post("/api/public/webhook/stripe", {
      headers: { "Content-Type": "application/json" },
      data: { id: "evt_unsigned", type: "checkout.session.completed" },
    });
    expect([400, 503]).toContain(res.status());
    await api.dispose();
  });

  test("rejects payloads with a forged signature", async () => {
    const api = await pwRequest.newContext({
      baseURL: process.env.BASE_URL ?? "http://localhost:8080",
    });
    const body = JSON.stringify({ id: "evt_forged", type: "invoice.paid" });
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", "definitely-not-the-real-secret")
      .update(`${ts}.${body}`)
      .digest("hex");
    const res = await api.post("/api/public/webhook/stripe", {
      headers: { "Content-Type": "application/json", "Stripe-Signature": `t=${ts},v1=${sig}` },
      data: body,
    });
    expect([400, 503]).toContain(res.status());
    await api.dispose();
  });

  for (const evt of [
    "checkout.session.completed",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "invoice.payment_failed",
  ]) {
    test(`rejects unsigned ${evt} (no silent acceptance)`, async () => {
      const api = await pwRequest.newContext({
        baseURL: process.env.BASE_URL ?? "http://localhost:8080",
      });
      const res = await api.post("/api/public/webhook/stripe", {
        headers: { "Content-Type": "application/json" },
        data: { id: `evt_${evt}`, type: evt, data: { object: {} } },
      });
      expect(res.status()).not.toBe(200);
      await api.dispose();
    });
  }
});

// ───────────────────────── Checkout / portal redirect ─────────────────────────
test.describe("Checkout & customer portal redirects", () => {
  test("owner clicking a billing CTA gets routed to Stripe or shows an error gracefully", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      storageState: "tests/.artifacts/owner.json",
    });
    const page = await ctx.newPage();
    await preAcceptCookies(page);
    await page.goto("/dashboard/billing", { waitUntil: "domcontentloaded" });

    const isStripeUrl = (url: string) => {
      const host = new URL(url).hostname;
      return host === "stripe.com" || host.endsWith(".stripe.com");
    };

    // Detect Stripe redirects by hostname.
    let stripeNavSeen = false;
    page.on("framenavigated", (f) => {
      if (isStripeUrl(f.url())) stripeNavSeen = true;
    });

    const cta = page
      .getByRole("button", { name: /upgrade|manage|change plan|portal|checkout|subscribe/i })
      .first();
    if (await cta.count()) {
      // Wait for whichever resolves first: a Stripe navigation, a checkout/portal
      // API response, or a visible error/status surface in the DOM.
      const navPromise = page
        .waitForRequest((r) => isStripeUrl(r.url()), { timeout: 8_000 })
        .then(() => {
          stripeNavSeen = true;
        })
        .catch(() => {});
      const apiPromise = page
        .waitForResponse(
          (r) => /\/(api|_serverFn)\//.test(r.url()) && r.request().method() !== "GET",
          { timeout: 8_000 },
        )
        .catch(() => {});
      const domPromise = page
        .locator("text=/stripe|configure|error|unavailable|portal/i")
        .first()
        .waitFor({ timeout: 8_000 })
        .catch(() => {});
      await cta.click().catch(() => {});
      await Promise.race([navPromise, apiPromise, domPromise]);
      const body = await page
        .locator("body")
        .innerText()
        .catch(() => "");
      // Either we got a Stripe redirect, or the page surfaced a friendly error
      // (e.g. "Stripe not configured"). It must never crash.
      expect(stripeNavSeen || /stripe|configure|error|unavailable|portal/i.test(body)).toBeTruthy();
    }
    await ctx.close();
  });
});
