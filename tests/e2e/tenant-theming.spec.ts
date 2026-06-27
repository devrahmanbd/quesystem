/**
 * Tenant theming variables — cross-tenant assertions.
 *
 * Verifies BrandStyle remaps --primary, --ring, and --accent on the public
 * /u/$slug surface for multiple tenants AND that the values actually differ
 * between tenants (so a regression that hardcodes the design-system palette
 * or reuses one tenant's accent for all is caught).
 *
 * Seed accents (see 20260625063601_*.sql):
 *   acme-studio → #af3003 (also seeds a brand secondary via branding fields
 *                          may be null — only accent is asserted to differ)
 *   beam-co     → #1d4ed8
 */
import { test, expect, type Page } from "@playwright/test";
import { TENANT_A, TENANT_B } from "./fixtures/tenants";

interface BrandVars {
  primary: string;
  ring: string;
  accent: string;
  brandAccent: string;
}

async function readBrandVars(page: Page, slug: string): Promise<BrandVars> {
  await page.goto(`/u/${slug}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelector(".que-brand") !== null,
    undefined,
    { timeout: 15_000 },
  );
  return page.evaluate(() => {
    const el = document.querySelector(".que-brand") as HTMLElement | null;
    if (!el) throw new Error(".que-brand not found");
    const cs = getComputedStyle(el);
    const get = (k: string) => cs.getPropertyValue(k).trim().toLowerCase();
    return {
      primary: get("--primary"),
      ring: get("--ring"),
      accent: get("--accent"),
      brandAccent: get("--brand-accent"),
    };
  });
}

test.describe("Tenant theming — cross-tenant variable remap", () => {
  test(`${TENANT_A.slug} exposes seeded accent on --primary/--ring/--brand-accent`, async ({
    page,
  }) => {
    const v = await readBrandVars(page, TENANT_A.slug);
    expect(v.primary, "primary must be set").toBeTruthy();
    // Accent for tenant A is seeded as #af3003.
    expect(v.primary).toBe("#af3003");
    expect(v.ring).toBe("#af3003");
    expect(v.brandAccent).toBe("#af3003");
  });

  test(`${TENANT_B.slug} exposes seeded accent on --primary/--ring/--brand-accent`, async ({
    page,
  }) => {
    const v = await readBrandVars(page, TENANT_B.slug);
    expect(v.primary).toBe("#1d4ed8");
    expect(v.ring).toBe("#1d4ed8");
    expect(v.brandAccent).toBe("#1d4ed8");
  });

  test("theming variables differ across tenants (no cross-tenant bleed)", async ({
    browser,
  }) => {
    // Use isolated contexts so a cached style sheet from tenant A cannot
    // leak into tenant B's read.
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    try {
      const a = await readBrandVars(await ctxA.newPage(), TENANT_A.slug);
      const b = await readBrandVars(await ctxB.newPage(), TENANT_B.slug);
      expect(a.primary).not.toBe(b.primary);
      expect(a.ring).not.toBe(b.ring);
      expect(a.brandAccent).not.toBe(b.brandAccent);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
