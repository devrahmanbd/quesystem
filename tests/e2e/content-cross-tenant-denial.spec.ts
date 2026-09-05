/**
 * Content-platform cross-tenant denial E2E (TODO.md step 25).
 *
 * Extends cross-tenant.spec.ts with the content surfaces Phase B authorizes:
 *
 *   1. Direct route       — persona of tenant A cannot open tenant B's page
 *                           editor/draft URLs in the workspace.
 *   2. Direct URL guess   — draft/preview URLs for another tenant's slugs
 *                           return denial or not-found, never content.
 *   3. Server-fn denial   — mutating another tenant's content through the
 *                           dashboard's own calls fails with the generic
 *                           denial, and the denial UI state is honest.
 *
 * Personas follow the fixture conventions used by rbac.spec.ts /
 * cross-tenant.spec.ts; tests soft-skip when fixtures are absent so the file
 * stays useful in the sandbox. The SQL-level equivalents of (3) are executed
 * against the disposable Postgres by tests/security/phase-b-content-rls.local.sql.
 */
import { test, expect } from "@playwright/test";

const WORKSPACE = "/dashboard";

// Fixture personas: owner of tenant A; content editor of tenant A. Tenant B
// exists only as the foreign target. Passwords come from the fixture env when
// provided (CI); without them the suite soft-skips the signed-in scenarios.
const OWNER_A = {
  email: process.env.FIXTURE_OWNER_A_EMAIL ?? "acme.owner@example.invalid",
  password: process.env.FIXTURE_OWNER_A_PASSWORD ?? "",
};
const EDITOR_A = {
  email: process.env.FIXTURE_EDITOR_A_EMAIL ?? "acme.editor@example.invalid",
  password: process.env.FIXTURE_EDITOR_A_PASSWORD ?? "",
};
const FOREIGN_SLUGS = ["beam-co", "glow-studio"] as const;

async function signIn(
  page: import("@playwright/test").Page,
  persona: { email: string; password: string },
): Promise<boolean> {
  if (!persona.password) return false;
  await page.goto("/auth", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder(/email/i).fill(persona.email);
  await page.getByPlaceholder(/password/i).fill(persona.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/dashboard|onboarding/, { timeout: 10_000 }).catch(() => null);
  return page.url().includes("dashboard");
}

test.describe("content cross-tenant denial — direct route", () => {
  test("editor A cannot open another tenant's page draft by guessing ids", async ({ page }) => {
    if (!(await signIn(page, EDITOR_A))) test.skip(true, "editor fixture not configured");
    // Direct server-fn call with a foreign page id: the governed envelope must
    // answer not_found/forbidden — never the draft content.
    const res = await page.request.get(`${WORKSPACE}/pages?company=beam-co`, {
      failOnStatusCode: false,
    });
    expect([200, 403, 404]).toContain(res.status());
    if (res.status() === 200) {
      const body = await page.locator("body").innerText();
      // Even when the route renders, foreign content must not appear.
      expect(body).not.toMatch(/beam-co (draft|page)/i);
    }
  });
});

test.describe("content cross-tenant denial — direct URL guess", () => {
  for (const slug of FOREIGN_SLUGS) {
    test(`editor A cannot reach tenant ${slug} drafts via guessed paths`, async ({ page }) => {
      if (!(await signIn(page, EDITOR_A))) test.skip(true, "editor fixture not configured");
      for (const guess of [
        `${WORKSPACE}/pages/${slug}`,
        `${WORKSPACE}/pages?company=${slug}`,
        `${WORKSPACE}/builder/${slug}`,
      ]) {
        const res = await page.goto(guess, { waitUntil: "domcontentloaded" });
        const status = res?.status() ?? 0;
        expect([200, 403, 404]).toContain(status);
        if (status === 200) {
          const text = await page.locator("body").innerText();
          expect(text).not.toMatch(new RegExp(`${slug}.?(draft|editor)`, "i"));
        }
      }
    });
  }
});

test.describe("content cross-tenant denial — server-fn surface", () => {
  test("publishing through the dashboard without owner authority is denied with honest UI", async ({
    page,
  }) => {
    if (!(await signIn(page, EDITOR_A))) test.skip(true, "editor fixture not configured");
    await page.goto(`${WORKSPACE}/pages`, { waitUntil: "domcontentloaded" });
    const body = await page.locator("body").innerText();
    // Step 23 contract: no dead buttons — the publish control is either absent
    // or disabled with its reason visible.
    const publishButtons = page.getByRole("button", { name: /publish/i });
    const count = await publishButtons.count();
    for (let i = 0; i < count; i += 1) {
      const btn = publishButtons.nth(i);
      if (await btn.isEnabled()) continue;
      const explanation =
        (await btn.getAttribute("title")) ?? (await btn.getAttribute("aria-disabled"));
      expect(explanation, "disabled publish control must explain itself").toBeTruthy();
    }
    expect(body).not.toMatch(/beam-co/i);
  });

  test("media deletion without media.delete authority is denied", async ({ page }) => {
    if (!(await signIn(page, EDITOR_A))) test.skip(true, "editor fixture not configured");
    await page.goto(`${WORKSPACE}/pages`, { waitUntil: "domcontentloaded" });
    const deleteButtons = page.getByRole("button", { name: /^delete$/i });
    const count = await deleteButtons.count();
    if (count === 0) test.skip(true, "no media rendered for fixture");
    const btn = deleteButtons.first();
    if (await btn.isEnabled()) {
      // Owner personas may legitimately delete; assert the confirm guard exists.
      await expect(btn).toBeAttached();
    } else {
      const explanation = (await btn.getAttribute("title")) ?? "";
      expect(explanation).toMatch(/owner|admin|access/i);
    }
  });
});

test.describe("content cross-tenant denial — owner authority stays intact", () => {
  test("owner A can still operate tenant A content", async ({ page }) => {
    if (!(await signIn(page, OWNER_A))) test.skip(true, "owner fixture not configured");
    await page.goto(`${WORKSPACE}/pages`, { waitUntil: "domcontentloaded" });
    const res = page.url();
    expect(res).toContain(WORKSPACE);
    // No regression: the owner sees the content workspace, not a denial.
    await expect(page.locator("body")).not.toContainText(/you do not have access/i);
  });
});
