/**
 * BrandStyle coverage + cross-tenant isolation.
 *
 * 1. Asserts the per-tenant <BrandStyle> (the `.que-brand` scope with the
 *    `--brand-accent` CSS variable injected by `src/routes/u.$slug.tsx`)
 *    renders on every public child route:
 *      - /u/$slug                (index)
 *      - /u/$slug/book           (booking flow)
 *      - /u/$slug/booking/$token (confirmation; uses a sentinel token)
 *      - /u/$slug/account        (customer portal — unauth redirect still
 *                                 renders inside the tenant layout)
 *      - /u/$slug/login          (tenant-scoped login)
 *      - /u/$slug/$pageSlug      (CMS child page — uses a likely-missing
 *                                 slug; route renders 404 INSIDE the
 *                                 tenant layout, so BrandStyle must apply)
 *
 * 2. Loads two tenants in PARALLEL browser contexts (separate tabs/origins
 *    of localStorage + style cache) and verifies their accent CSS vars do
 *    not bleed into each other.
 */
import { test, expect, type Page } from "@playwright/test";
import { TENANT_A, TENANT_B } from "./fixtures/tenants";

const CHILD_PATHS = (slug: string) => [
  { name: "index", path: `/u/${slug}` },
  { name: "book", path: `/u/${slug}/book` },
  { name: "booking/$token", path: `/u/${slug}/booking/preview-nonexistent-token` },
  { name: "account", path: `/u/${slug}/account` },
  { name: "login", path: `/u/${slug}/login` },
  { name: "$pageSlug", path: `/u/${slug}/__brandstyle_probe__` },
];

async function readAccent(page: Page): Promise<string | null> {
  await page.waitForFunction(
    () => document.querySelector(".que-brand") !== null,
    undefined,
    { timeout: 15_000 },
  );
  return page.evaluate(() => {
    const el = document.querySelector(".que-brand") as HTMLElement | null;
    if (!el) return null;
    return getComputedStyle(el).getPropertyValue("--brand-accent").trim().toLowerCase() || null;
  });
}

test.describe("BrandStyle renders on every /u/$slug child route", () => {
  for (const { name, path } of CHILD_PATHS(TENANT_A.slug)) {
    test(`tenant A → ${name}`, async ({ page }) => {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      const accent = await readAccent(page);
      expect(accent, `BrandStyle must inject --brand-accent on ${path}`).toBe("#af3003");
    });
  }
});

test("two tenants in parallel contexts do not bleed CSS variables", async ({ browser }) => {
  const [ctxA, ctxB] = await Promise.all([browser.newContext(), browser.newContext()]);
  try {
    const [pageA, pageB] = await Promise.all([ctxA.newPage(), ctxB.newPage()]);
    // Load both in parallel — simulates two tabs open simultaneously.
    await Promise.all([
      pageA.goto(`/u/${TENANT_A.slug}`, { waitUntil: "domcontentloaded" }),
      pageB.goto(`/u/${TENANT_B.slug}`, { waitUntil: "domcontentloaded" }),
    ]);
    const [accentA, accentB] = await Promise.all([readAccent(pageA), readAccent(pageB)]);
    expect(accentA).toBe("#af3003");
    expect(accentB).toBe("#1d4ed8");
    expect(accentA).not.toBe(accentB);

    // Navigate A to another page on the same tenant — must keep tenant A's
    // accent (no leak from B's parallel context).
    await pageA.goto(`/u/${TENANT_A.slug}/book`, { waitUntil: "domcontentloaded" });
    expect(await readAccent(pageA)).toBe("#af3003");

    // And re-check B is still B.
    expect(await readAccent(pageB)).toBe("#1d4ed8");
  } finally {
    await Promise.all([ctxA.close(), ctxB.close()]);
  }
});
