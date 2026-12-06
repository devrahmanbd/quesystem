import { test, expect } from "@playwright/test";

/**
 * Verifies cookie-consent + auth-state are wired up consistently across all personas.
 * For each persona we assert:
 *   1. The cookie-consent banner does NOT block the first interactive action
 *      (either because storage was pre-seeded or because the persona is signed in).
 *   2. Auth state matches expectations (cookie + supabase localStorage key for signed-in
 *      personas; absent for anonymous visitor/bot).
 */

const COOKIE_KEY = "que_cookie_consent_v1";
const COOKIE_VALUE = JSON.stringify({
  necessary: true,
  analytics: false,
  marketing: false,
  ts: Date.now(),
});

type Persona = {
  name: string;
  storage?: string;
  expectSignedIn: boolean;
  userAgent?: string;
  landing: string;
};

const PERSONAS: Persona[] = [
  {
    name: "super_admin",
    storage: "tests/.artifacts/super.json",
    expectSignedIn: true,
    landing: "/admin",
  },
  {
    name: "owner",
    storage: "tests/.artifacts/owner.json",
    expectSignedIn: true,
    landing: "/dashboard",
  },
  {
    name: "staff",
    storage: "tests/.artifacts/staff.json",
    expectSignedIn: true,
    landing: "/dashboard",
  },
  {
    name: "customer",
    storage: "tests/.artifacts/customer.json",
    expectSignedIn: true,
    landing: "/account",
  },
  { name: "visitor", expectSignedIn: false, landing: "/" },
  {
    name: "bot",
    expectSignedIn: false,
    userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    landing: "/",
  },
];

for (const p of PERSONAS) {
  test(`auth-state: ${p.name} — cookie consent never blocks UI`, async ({ browser }) => {
    const ctx = await browser.newContext({
      storageState: p.storage,
      userAgent: p.userAgent,
    });
    await ctx.addInitScript(
      ([key, val]) => {
        try {
          localStorage.setItem(key, val);
        } catch {
          /* Storage may be unavailable (private mode / quota); the consent seed is best-effort. */
        }
      },
      [COOKIE_KEY, COOKIE_VALUE],
    );
    const page = await ctx.newPage();
    const res = await page.goto(p.landing, { waitUntil: "domcontentloaded" });
    expect(res?.status(), `status for ${p.landing}`).toBeLessThan(500);

    // Consent banner must be absent on every load when storage is seeded.
    const banner = page.getByRole("dialog", { name: /cookie/i });
    await expect(banner).toHaveCount(0, { timeout: 3_000 });

    // Auth state assertion via the supabase storage entry.
    const session = await page.evaluate(() => {
      const k = Object.keys(localStorage).find(
        (x) => x.startsWith("sb-") && x.endsWith("-auth-token"),
      );
      return k ? JSON.parse(localStorage.getItem(k) ?? "null") : null;
    });
    if (p.expectSignedIn) {
      expect(session, `${p.name} should have a session`).toBeTruthy();
      expect(session?.access_token, "access token present").toBeTruthy();
    } else {
      expect(session, `${p.name} must NOT have a session`).toBeFalsy();
    }
    await ctx.close();
  });
}
