import { createClient } from "@supabase/supabase-js";
import { test, expect, type Page } from "@playwright/test";

/**
 * Per-tenant theme rendering. We assert that the per-tenant settings stored on
 * `companies` (accent_color, secondary_color, font_heading, font_body) are
 * actually injected by <BrandStyle/> onto the `.que-brand` scope and applied to
 * rendered DOM (heading typography, accent button color).
 *
 * Expectations are driven from the stored row itself (service-role read):
 * BrandStyle emits a CSS variable only for non-null fields, so a tenant
 * with only an accent stored must render exactly that accent and no
 * secondary/font variables. The previous hardcoded table described a
 * different seed (acme #0ea5e9/Playfair/Inter) than any environment
 * actually stores (acme #af3003, secondary/fonts NULL) and could never
 * pass; glow-studio / nahid exist in no seed and skip when absent.
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

type StoredTheme = {
  accent_color: string | null;
  secondary_color: string | null;
  font_heading: string | null;
  font_body: string | null;
};

async function storedTheme(slug: string): Promise<StoredTheme | null> {
  if (!SUPABASE_URL || !SERVICE_KEY) return null;
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin
    .from("companies")
    .select("accent_color, secondary_color, font_heading, font_body")
    .eq("slug", slug)
    .maybeSingle();
  if (error) return null;
  return (data as StoredTheme | null) ?? null;
}

const SLUGS = ["acme-studio", "beam-co", "glow-studio", "nahid"];

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

async function readScope(page: Page) {
  return page.evaluate(() => {
    const el = document.querySelector(".que-brand") as HTMLElement | null;
    if (!el) return null;
    const cs = getComputedStyle(el);
    const h1 = document.querySelector(".que-brand h1") as HTMLElement | null;
    const h1cs = h1 ? getComputedStyle(h1) : null;
    return {
      accent: cs.getPropertyValue("--brand-accent").trim(),
      secondary: cs.getPropertyValue("--brand-secondary").trim(),
      fontHeading: cs.getPropertyValue("--brand-font-heading").trim(),
      fontBody: cs.getPropertyValue("--brand-font-body").trim(),
      bodyFontFamily: cs.fontFamily,
      headingFontFamily: h1cs?.fontFamily ?? "",
      hasH1: !!h1,
    };
  });
}

for (const slug of SLUGS) {
  test(`tenant ${slug}: theme tokens, typography, and scope class render`, async ({ page }) => {
    const stored = await storedTheme(slug);
    test.skip(!stored, `${slug} not seeded in this environment`);
    if (!stored) return;

    const res = await page.goto(`/u/${slug}`, { waitUntil: "domcontentloaded" });
    test.skip(!res || res.status() >= 400, `${slug} not reachable`);

    // Scope class present (BrandStyle relies on it for selectors).
    await expect(page.locator(".que-brand").first()).toBeVisible();

    const data = await readScope(page);
    expect(data, "scope element present").not.toBeNull();
    if (!data) return;

    // CSS variables must match the values stored on the tenant; a null
    // stored field emits no variable at all.
    if (stored.accent_color) {
      expect(data.accent.toLowerCase(), `--brand-accent for ${slug}`).toBe(
        stored.accent_color.toLowerCase(),
      );
    } else {
      expect(data.accent, `--brand-accent unset for ${slug}`).toBe("");
    }
    if (stored.secondary_color) {
      expect(data.secondary.toLowerCase(), `--brand-secondary for ${slug}`).toBe(
        stored.secondary_color.toLowerCase(),
      );
    } else {
      expect(data.secondary, `--brand-secondary unset for ${slug}`).toBe("");
    }
    if (stored.font_heading) {
      expect(data.fontHeading, `--brand-font-heading for ${slug}`).toContain(stored.font_heading);
    } else {
      expect(data.fontHeading, `--brand-font-heading unset for ${slug}`).toBe("");
    }
    if (stored.font_body) {
      expect(data.fontBody, `--brand-font-body for ${slug}`).toContain(stored.font_body);
    } else {
      expect(data.fontBody, `--brand-font-body unset for ${slug}`).toBe("");
    }

    // Typography actually applied to rendered nodes, for stored fonts.
    if (stored.font_body) {
      expect(data.bodyFontFamily, `body font for ${slug}`).toContain(stored.font_body);
    }
    if (data.hasH1 && stored.font_heading) {
      expect(data.headingFontFamily, `heading font for ${slug}`).toContain(stored.font_heading);
    }
  });
}

test("themes differ across tenants (no leakage between navigations)", async ({ page }) => {
  const seen: Record<string, string> = {};
  for (const slug of SLUGS) {
    const stored = await storedTheme(slug);
    if (!stored?.accent_color) continue;
    const res = await page.goto(`/u/${slug}`, { waitUntil: "domcontentloaded" });
    if (!res || res.status() >= 400) continue;
    const data = await readScope(page);
    if (!data) continue;
    seen[slug] = data.accent.toLowerCase();
    expect(data.accent.toLowerCase()).toBe(stored.accent_color.toLowerCase());
  }
  const values = Object.values(seen);
  expect(values.length, "at least two seeded tenants expose an accent").toBeGreaterThan(1);
  expect(new Set(values).size, "each tenant exposes its own accent").toBe(values.length);
});

// Sanity: the hex→rgb helper is used by future visual diffs; keep exported via use.
test("accent hex parses to rgb triplet", () => {
  expect(hexToRgb("#0ea5e9")).toEqual([14, 165, 233]);
});
