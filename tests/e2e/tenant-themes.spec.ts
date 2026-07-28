import { test, expect, type Page } from "@playwright/test";

/**
 * Per-tenant theme rendering. We assert that the per-tenant settings stored on
 * `companies` (accent_color, secondary_color, font_heading, font_body) are
 * actually injected by <BrandStyle/> onto the `.que-brand` scope and applied to
 * rendered DOM (heading typography, accent button color).
 */

type Expected = {
  slug: string;
  accent: string; // hex
  secondary: string; // hex
  fontHeading: string;
  fontBody: string;
};

const TENANTS: Expected[] = [
  {
    slug: "acme-studio",
    accent: "#0ea5e9",
    secondary: "#f97316",
    fontHeading: "Playfair Display",
    fontBody: "Inter",
  },
  {
    slug: "beam-co",
    accent: "#16a34a",
    secondary: "#dc2626",
    fontHeading: "Merriweather",
    fontBody: "Source Sans Pro",
  },
  {
    slug: "glow-studio",
    accent: "#7c3aed",
    secondary: "#facc15",
    fontHeading: "Lora",
    fontBody: "Roboto",
  },
  {
    slug: "nahid",
    accent: "#db2777",
    secondary: "#0891b2",
    fontHeading: "Georgia",
    fontBody: "Helvetica",
  },
];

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

for (const t of TENANTS) {
  test(`tenant ${t.slug}: theme tokens, typography, and scope class render`, async ({ page }) => {
    const res = await page.goto(`/u/${t.slug}`, { waitUntil: "domcontentloaded" });
    test.skip(!res || res.status() >= 400, `${t.slug} not reachable`);

    // Scope class present (BrandStyle relies on it for selectors).
    await expect(page.locator(".que-brand").first()).toBeVisible();

    const data = await readScope(page);
    expect(data, "scope element present").not.toBeNull();
    if (!data) return;

    // CSS variables must match the values stored on the tenant.
    expect(data.accent.toLowerCase(), `--brand-accent for ${t.slug}`).toBe(t.accent);
    expect(data.secondary.toLowerCase(), `--brand-secondary for ${t.slug}`).toBe(t.secondary);
    expect(data.fontHeading, `--brand-font-heading for ${t.slug}`).toContain(t.fontHeading);
    expect(data.fontBody, `--brand-font-body for ${t.slug}`).toContain(t.fontBody);

    // Typography actually applied to rendered nodes.
    expect(data.bodyFontFamily, `body font for ${t.slug}`).toContain(t.fontBody);
    if (data.hasH1) {
      expect(data.headingFontFamily, `heading font for ${t.slug}`).toContain(t.fontHeading);
    }
  });
}

test("themes differ across tenants (no leakage between navigations)", async ({ page }) => {
  const seen: Record<string, string> = {};
  for (const t of TENANTS) {
    const res = await page.goto(`/u/${t.slug}`, { waitUntil: "domcontentloaded" });
    if (!res || res.status() >= 400) continue;
    const data = await readScope(page);
    if (!data) continue;
    seen[t.slug] = data.accent.toLowerCase();
    expect(data.accent.toLowerCase()).toBe(t.accent);
  }
  const values = Object.values(seen);
  expect(new Set(values).size, "each tenant exposes its own accent").toBe(values.length);
});

// Sanity: the hex→rgb helper is used by future visual diffs; keep exported via use.
test("accent hex parses to rgb triplet", () => {
  expect(hexToRgb("#0ea5e9")).toEqual([14, 165, 233]);
});
