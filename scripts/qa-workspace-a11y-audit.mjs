import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:4173";
const storageState = process.env.QA_STORAGE_STATE ?? "tests/.artifacts/owner.json";
const outputPath = process.env.OUTPUT_PATH ?? "/tmp/que-workspace-a11y-audit.json";

const routes = [
  "/dashboard",
  "/dashboard/bookings",
  "/dashboard/calendar",
  "/dashboard/services",
  "/dashboard/staff",
  "/dashboard/customers",
  "/dashboard/analytics",
  "/dashboard/inbox",
  "/dashboard/notifications",
  "/dashboard/forms",
  "/dashboard/pages",
  "/dashboard/content",
  "/dashboard/cms",
  "/dashboard/media",
  "/dashboard/seo",
  "/dashboard/themes",
  "/dashboard/leads",
  "/dashboard/newsletter",
  "/dashboard/branding",
  "/dashboard/domain",
  "/dashboard/domains",
  "/dashboard/embed",
  "/dashboard/integrations",
  "/dashboard/integrations/status",
  "/dashboard/calendar-integrations",
  "/dashboard/payments",
  "/dashboard/billing",
  "/dashboard/security",
  "/dashboard/profile",
  "/dashboard/onboarding",
  "/dashboard/support",
];

const auditPage = async (page) =>
  page.evaluate(() => {
    const isVisible = (element) => {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const controls = [
      ...document.querySelectorAll("a[href], button, input, select, textarea, summary"),
    ]
      .filter(isVisible)
      .filter((element) => !element.closest("[inert], [aria-hidden='true']"));
    const missingNames = controls
      .filter((element) => {
        const tag = element.tagName.toLowerCase();
        if (tag === "a" && element.getAttribute("href")?.startsWith("#")) return false;
        if (
          tag === "input" &&
          ["hidden", "submit", "reset"].includes(element.getAttribute("type") ?? "")
        )
          return false;
        const labelledBy = (element.getAttribute("aria-labelledby") ?? "")
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
          .join(" ")
          .trim();
        const label = element.getAttribute("aria-label")?.trim() ?? labelledBy;
        const associated = element.id
          ? document.querySelector(`label[for="${CSS.escape(element.id)}"]`)?.textContent?.trim()
          : "";
        const text = element.textContent?.trim();
        const title = element.getAttribute("title")?.trim();
        return !(label || associated || text || title);
      })
      .map((element) => ({
        tag: element.tagName.toLowerCase(),
        type: element.getAttribute("type") ?? null,
        className: String(element.className).slice(0, 160),
      }));

    const lowOpacityText = [
      ...document.querySelectorAll(
        ".que-workspace p, .que-workspace span, .que-workspace label, .que-workspace small, .que-workspace input::placeholder",
      ),
    ]
      .filter((element) => isVisible(element))
      .map((element) => ({
        text: element.textContent?.trim().replace(/\s+/g, " ").slice(0, 90) ?? "",
        opacity: Number(window.getComputedStyle(element).opacity),
        color: window.getComputedStyle(element).color,
        className: String(element.className).slice(0, 160),
      }))
      .filter((item) => item.text.length > 0 && item.opacity > 0 && item.opacity < 0.75);

    return {
      title: document.title,
      landmarks: {
        main: document.querySelectorAll("main").length,
        navigation: document.querySelectorAll("nav, [role='navigation']").length,
        complementary: document.querySelectorAll("aside, [role='complementary']").length,
      },
      h1Count: [...document.querySelectorAll("h1")].filter(isVisible).length,
      focusableCount: controls.length,
      missingNames,
      lowOpacityText: lowOpacityText.slice(0, 30),
    };
  });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  storageState: path.resolve(storageState),
  colorScheme: "dark",
  reducedMotion: "reduce",
});
const report = {
  generatedAt: new Date().toISOString(),
  baseUrl,
  storageState,
  routes,
  results: [],
  blockers: [],
  limitations: [],
};

try {
  for (const route of routes) {
    const page = await context.newPage();
    const response = await page.goto(new URL(route, baseUrl).href, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(250);
    const currentUrl = page.url();
    const redirectedToAuth = /\/auth(?:\?|$)/.test(
      new URL(currentUrl).pathname + new URL(currentUrl).search,
    );
    const audit = await auditPage(page);
    const item = {
      route,
      status: response?.status() ?? null,
      currentPath: new URL(currentUrl).pathname,
      redirectedToAuth,
      audit,
    };
    report.results.push(item);
    if (redirectedToAuth)
      report.blockers.push({
        route,
        rule: "authenticated-session",
        detail: "Owner browser state did not authenticate against the audited base URL.",
      });
    if (!redirectedToAuth && audit.landmarks.main !== 1)
      report.blockers.push({
        route,
        rule: "main-landmark",
        detail: `Expected one main landmark; found ${audit.landmarks.main}`,
      });
    if (!redirectedToAuth && audit.missingNames.length)
      report.blockers.push({
        route,
        rule: "accessible-name",
        detail: `${audit.missingNames.length} visible control(s) lack a programmatic name.`,
      });
    await page.close();
  }
} finally {
  await browser.close();
}

if (report.results.every((item) => item.redirectedToAuth)) {
  report.limitations.push(
    "The supplied owner storage state is not valid for this base URL; authenticated workspace content was not inspected.",
  );
}

await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      outputPath,
      routes: report.results.length,
      blockers: report.blockers.length,
      limitations: report.limitations,
    },
    null,
    2,
  ),
);
process.exitCode = report.blockers.some((item) => item.rule !== "authenticated-session") ? 1 : 0;
