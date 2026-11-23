/**
 * Workspace Design contract — computed-style gate (browser half).
 *
 * Reads the browser's COMPUTED styles from the live render and asserts
 * them against the contract. This is the half the static tests cannot do:
 * a rule can be authored correctly and still lose a specificity fight or
 * be overridden by a later layer — only getComputedStyle() sees the
 * winner. Companion: tests/unit/design-contract-computed.test.ts, which
 * audits the authored stylesheets (no competing values at source).
 *
 * What it proves: on the rendered pages, the canonical values win — the
 * action blue is #2F6BFF (not the old #2459F3), the hairline is #DCE5F1,
 * H1 is Sora 30/700, the active nav has one blue cue, times are mono
 * 14/500, panels carry no resting shadow, and the Bookings KPI strip is
 * gone. What it does NOT prove: every page at every viewport (it covers
 * Today, Bookings, Customers at desktop + 390px), or non-visual behaviour.
 *
 * Runs against BASE_URL (default http://localhost:8080). Against staging
 * it needs STAGING_OWNER_EMAIL / STAGING_OWNER_PASSWORD; when staging is
 * the target and the credentials are absent — or the server is
 * unreachable — the file skips cleanly instead of failing. Local runs
 * use the repo's documented seed owner (owner-a@test.lovable.dev).
 */
import { test, expect, type Page } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:8080";
const IS_STAGING = /staging\.qubickle\.com/.test(BASE_URL);
const EMAIL =
  process.env.STAGING_OWNER_EMAIL ??
  process.env.E2E_OWNER_EMAIL ??
  (IS_STAGING ? "" : "owner-a@test.lovable.dev");
const PASSWORD =
  process.env.STAGING_OWNER_PASSWORD ??
  process.env.E2E_OWNER_PASSWORD ??
  (IS_STAGING ? "" : "Test1234!");
const STATE_PATH = "tests/.artifacts/design-contract-owner.json";

/** Canonical contract values as the browser reports them. */
const ACTION = "rgb(47, 107, 255)"; // #2F6BFF
const ACTION_SOFT = "rgb(234, 240, 255)"; // #EAF0FF
const HAIRLINE = "rgb(220, 229, 241)"; // #DCE5F1
const CANVAS = "rgb(247, 249, 252)"; // #F7F9FC
const INK = "rgb(7, 17, 31)"; // #07111F

async function signIn(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "que_cookie_consent_v1",
        JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
      );
    } catch {
      // Storage can be unavailable in hardened contexts; the app must still be testable.
    }
  });
  await page.goto("/auth");
  // /auth is an entry chooser ("Create your account" / "Sign in"), not
  // the form itself — the form appears after the Sign in button, as the
  // dashboard harness signs in (qa/today-shots.mjs). Robust type
  // selectors: the form fields carry no associated <label>.
  await page.getByRole("button", { name: /^sign in$/i }).first().click();
  await page.locator('input[type="email"]').first().fill(EMAIL);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.locator('form button[type="submit"]').first().click();
  await page.waitForURL(/\/(dashboard|admin)/, { timeout: 30_000 });
}

test.describe.serial("design contract — computed styles", () => {
  test.beforeAll(async () => {
    test.skip(!EMAIL || !PASSWORD, "owner credentials absent for this target");
    try {
      const res = await fetch(`${BASE_URL}/api/public/healthz`, {
        signal: AbortSignal.timeout(5_000),
      });
      test.skip(!res.ok, `server at ${BASE_URL} is not healthy (healthz ${res.status})`);
    } catch {
      test.skip(true, `server at ${BASE_URL} is unreachable`);
    }
  });

  test("sign in as owner", async ({ page, context }) => {
    await signIn(page);
    await context.storageState({ path: STATE_PATH });
  });

  test("canonical tokens win on the workspace root", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE_PATH });
    const page = await ctx.newPage();
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.locator(".que-workspace").first().waitFor({ timeout: 15_000 });
    const vars = await page.evaluate(() => {
      const el = document.querySelector(".que-workspace") as HTMLElement;
      const cs = getComputedStyle(el);
      return {
        action: cs.getPropertyValue("--que-action").trim(),
        hairline: cs.getPropertyValue("--que-hairline").trim(),
        canvas: cs.getPropertyValue("--que-canvas").trim(),
        ink: cs.getPropertyValue("--que-ink").trim(),
      };
    });
    expect(vars.action.toLowerCase()).toBe("#2f6bff");
    expect(vars.hairline.toLowerCase()).toBe("#dce5f1");
    expect(vars.canvas.toLowerCase()).toBe("#f7f9fc");
    expect(vars.ink.toLowerCase()).toBe("#07111f");
    await ctx.close();
  });

  test("Today header, nav, and primary action match the contract", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE_PATH });
    const page = await ctx.newPage();
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.locator(".que-workspace").first().waitFor({ timeout: 15_000 });

    const h1 = page.locator(".ws-page-header h1").first();
    await expect(h1).toBeVisible();
    const h1Style = await h1.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { size: cs.fontSize, weight: cs.fontWeight, family: cs.fontFamily, color: cs.color };
    });
    expect(h1Style.size).toBe("30px");
    expect(h1Style.weight).toBe("700");
    expect(h1Style.family).toContain("Sora");
    expect(h1Style.color).toBe(INK);

    const activeNav = page.locator(".workspace-sidebar-v2__route.is-active").first();
    await expect(activeNav).toBeVisible();
    const navStyle = await activeNav.evaluate((el) => {
      const cs = getComputedStyle(el);
      const before = getComputedStyle(el, "::before");
      const after = getComputedStyle(el, "::after");
      return {
        background: cs.backgroundColor,
        color: cs.color,
        weight: cs.fontWeight,
        size: cs.fontSize,
        beforeBackground: before.backgroundColor,
        beforeWidth: before.width,
        afterContent: after.content,
      };
    });
    expect(navStyle.background).toBe(ACTION_SOFT);
    expect(navStyle.color).toBe(ACTION);
    expect(navStyle.weight).toBe("600");
    expect(navStyle.size).toBe("14px");
    expect(navStyle.beforeBackground).toBe(ACTION);
    expect(navStyle.beforeWidth).toBe("3px");
    expect(navStyle.afterContent).toBe("none");

    const inactiveNav = page.locator(".workspace-sidebar-v2__route:not(.is-active)").first();
    const inactiveColor = await inactiveNav.evaluate((el) => getComputedStyle(el).color);
    expect(inactiveColor).toBe(INK);

    // The primary action is a Link (role "link"), not a <button>.
    const cta = page.getByRole("link", { name: /new booking/i }).first();
    await expect(cta).toBeVisible();
    const ctaStyle = await cta.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        background: cs.backgroundColor,
        color: cs.color,
        weight: cs.fontWeight,
        size: cs.fontSize,
        radius: cs.borderRadius,
        shadow: cs.boxShadow,
      };
    });
    expect(ctaStyle.background).toBe(ACTION);
    expect(ctaStyle.color).toBe("rgb(255, 255, 255)");
    expect(ctaStyle.weight).toBe("600");
    expect(ctaStyle.size).toBe("14px");
    expect(ctaStyle.radius).toBe("8px");
    expect(ctaStyle.shadow).toBe("none");

    const panel = page.locator(".workspace-panel").first();
    if (await panel.count()) {
      expect(await panel.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
    }
    await ctx.close();
  });

  test("schedule blocks render mono 14/500 times on a day with bookings", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE_PATH });
    const page = await ctx.newPage();
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.locator(".que-workspace").first().waitFor({ timeout: 15_000 });
    // Step forward day by day (at most a week) until the schedule shows
    // blocks — the run date itself may be a non-working day.
    for (let step = 0; step < 7; step += 1) {
      if ((await page.locator(".today-schedule__block-time").count()) > 0) break;
      await page.getByRole("button", { name: "Next day" }).click();
      await page.waitForTimeout(800);
    }
    const blockTime = page.locator(".today-schedule__block-time").first();
    await expect(blockTime).toBeVisible({ timeout: 15_000 });
    const timeStyle = await blockTime.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { family: cs.fontFamily, size: cs.fontSize, weight: cs.fontWeight };
    });
    expect(timeStyle.family).toContain("JetBrains Mono");
    expect(timeStyle.size).toBe("14px");
    expect(timeStyle.weight).toBe("500");

    const blockName = page.locator(".today-schedule__block-name").first();
    const nameStyle = await blockName.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { family: cs.fontFamily, size: cs.fontSize, weight: cs.fontWeight };
    });
    expect(nameStyle.family).toContain("Manrope");
    expect(nameStyle.size).toBe("16px");
    expect(nameStyle.weight).toBe("600");

    // The caption names the business timezone once, plainly.
    const caption = await page.locator(".today-schedule__caption").first().innerText();
    expect(caption).toContain("All times are shown in the business's local time (");
    await ctx.close();
  });

  test("Bookings has a summary line, no KPI strip, 24-hour mono times", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE_PATH });
    const page = await ctx.newPage();
    await page.goto("/dashboard/bookings", { waitUntil: "domcontentloaded" });
    await page.locator(".que-workspace").first().waitFor({ timeout: 15_000 });
    expect(await page.locator(".ws-kpi-strip").count()).toBe(0);
    const summary = page.locator(".workspace-booking-summary-line").first();
    await expect(summary).toBeVisible();
    const countStyle = await page
      .locator(".workspace-booking-summary-line__count")
      .first()
      .evaluate((el) => {
        const cs = getComputedStyle(el);
        return { family: cs.fontFamily, size: cs.fontSize, weight: cs.fontWeight };
      });
    expect(countStyle.family).toContain("JetBrains Mono");
    expect(countStyle.size).toBe("14px");
    expect(countStyle.weight).toBe("500");
    // 24-hour When column: a time like "14:00" with no AM/PM marker.
    const when = page.locator(".workspace-booking-table tbody tr td").first();
    if ((await when.count()) > 0) {
      const whenStyle = await when.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { family: cs.fontFamily, size: cs.fontSize, text: (el as HTMLElement).innerText };
      });
      expect(whenStyle.family).toContain("JetBrains Mono");
      expect(whenStyle.size).toBe("14px");
      expect(whenStyle.text).not.toMatch(/AM|PM/i);
    }
    await ctx.close();
  });

  test("Customers has no duplicated eyebrow", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: STATE_PATH });
    const page = await ctx.newPage();
    await page.goto("/dashboard/customers", { waitUntil: "domcontentloaded" });
    await page.locator(".que-workspace").first().waitFor({ timeout: 15_000 });
    expect(await page.locator(".workspace-module-header__eyebrow").count()).toBe(0);
    await expect(page.locator(".workspace-module-header__title").first()).toContainText("Customers");
    await ctx.close();
  });

  test("no horizontal overflow at 390px", async ({ browser }) => {
    const ctx = await browser.newContext({
      storageState: STATE_PATH,
      viewport: { width: 390, height: 844 },
    });
    const page = await ctx.newPage();
    for (const route of ["/dashboard", "/dashboard/bookings"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.locator(".que-workspace").first().waitFor({ timeout: 15_000 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow on ${route}`).toBe(0);
    }
    await ctx.close();
  });
});
