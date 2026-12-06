import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const routes = [
  "/",
  "/features",
  "/why-que",
  "/pricing",
  "/solutions",
  "/solutions/clinics-medspas",
  "/solutions/studios-salons",
  "/solutions/multi-location-teams",
  "/platform/booking-engine",
  "/platform/payments",
  "/platform/integrations",
  "/platform/analytics",
  "/resources",
  "/security",
  "/contact",
  "/blog",
  "/docs",
  "/documentation",
  "/legal/privacy",
  "/legal/terms",
  "/refund-policy",
];

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop-small", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 900 },
];

const baseUrl = process.env.BASE_URL ?? "http://localhost:4321";
const outputPath = process.env.A11Y_REPORT_PATH ?? "/tmp/que-public-a11y-audit.json";

const browser = await chromium.launch({ headless: true });
const report = {
  generatedAt: new Date().toISOString(),
  baseUrl,
  routes,
  viewports: viewports.map(({ name }) => name),
  results: [],
  contrast: [],
  blockers: [],
  advisories: [],
};

function cssEscape(value) {
  return value.replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1");
}

for (const viewport of viewports) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await context.addInitScript(() => {
    localStorage.setItem(
      "que_cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
    );
  });

  for (const route of routes) {
    const page = await context.newPage();
    const runtimeFailures = [];
    page.on("pageerror", (error) => runtimeFailures.push(`uncaught: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") runtimeFailures.push(`console: ${message.text()}`);
    });

    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
    const audit = await page.evaluate(() => {
      const text = (element) =>
        (element?.innerText || element?.getAttribute("aria-label") || "")
          .replace(/\s+/g, " ")
          .trim();
      const isHidden = (element) => {
        for (
          let current = element;
          current instanceof HTMLElement;
          current = current.parentElement
        ) {
          const style = getComputedStyle(current);
          if (
            current.hidden ||
            current.inert ||
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.contentVisibility === "hidden"
          ) {
            return true;
          }
        }
        return false;
      };
      const isFocusable = (element) => {
        if (isHidden(element) || element.hasAttribute("disabled")) return false;
        const tag = element.tagName.toLowerCase();
        return (
          element.tabIndex >= 0 &&
          (tag === "a" ||
            tag === "button" ||
            tag === "input" ||
            tag === "select" ||
            tag === "textarea" ||
            element.hasAttribute("contenteditable"))
        );
      };
      const accessibleName = (element) => {
        const labelledBy = element.getAttribute("aria-labelledby");
        if (labelledBy) {
          const joined = labelledBy
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent || "")
            .join(" ")
            .trim();
          if (joined) return joined;
        }
        const labelled = element.getAttribute("aria-label");
        if (labelled?.trim()) return labelled.trim();
        if (element.id) {
          const label = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
          if (label?.textContent?.trim()) return label.textContent.trim();
        }
        const nestedLabel = element.closest("label");
        if (nestedLabel?.textContent?.trim()) return nestedLabel.textContent.trim();
        const alt = element.querySelector("img[alt]")?.getAttribute("alt");
        if (alt?.trim()) return alt.trim();
        return text(element);
      };

      const problems = [];
      const titles = document.title.trim();
      const mains = Array.from(document.querySelectorAll("main"));
      const headers = Array.from(document.querySelectorAll("header"));
      const footers = Array.from(document.querySelectorAll("footer"));
      const h1s = Array.from(document.querySelectorAll("h1")).filter(
        (heading) => !isHidden(heading),
      );
      if (!titles) problems.push({ rule: "page-title", detail: "Document title is empty" });
      if (mains.length !== 1)
        problems.push({
          rule: "main-landmark",
          detail: `Expected one main landmark; found ${mains.length}`,
        });
      if (!headers.length)
        problems.push({ rule: "banner-landmark", detail: "Header landmark missing" });
      if (!footers.length)
        problems.push({ rule: "contentinfo-landmark", detail: "Footer landmark missing" });
      if (h1s.length !== 1)
        problems.push({
          rule: "page-heading",
          detail: `Expected one visible h1; found ${h1s.length}`,
        });

      for (const image of Array.from(document.images)) {
        if (!image.hasAttribute("alt"))
          problems.push({
            rule: "image-alt",
            detail: `Image missing alt: ${image.currentSrc || image.src}`,
          });
      }
      for (const control of Array.from(
        document.querySelectorAll("button, input, select, textarea"),
      )) {
        if (isHidden(control) || control.getAttribute("type") === "hidden") continue;
        if (!accessibleName(control))
          problems.push({
            rule: "control-name",
            detail: `Unnamed ${control.tagName.toLowerCase()}: ${control.outerHTML.slice(0, 180)}`,
          });
        if (
          control.matches("input[placeholder], textarea[placeholder]") &&
          !accessibleName(control)
        ) {
          problems.push({
            rule: "placeholder-only-label",
            detail: `Placeholder used without a programmatic label: ${control.outerHTML.slice(0, 180)}`,
          });
        }
      }
      for (const link of Array.from(document.querySelectorAll("a"))) {
        if (isHidden(link) || !link.getAttribute("href")) continue;
        if (!accessibleName(link))
          problems.push({
            rule: "link-name",
            detail: `Unnamed link: ${link.outerHTML.slice(0, 180)}`,
          });
      }
      for (const controlled of Array.from(document.querySelectorAll("[aria-controls]"))) {
        const target = controlled.getAttribute("aria-controls");
        if (target && !document.getElementById(target))
          problems.push({ rule: "aria-controls", detail: `Missing controlled target: ${target}` });
      }
      for (const focusable of Array.from(
        document.querySelectorAll("a, button, input, select, textarea, [contenteditable='true']"),
      )) {
        if (isFocusable(focusable) && focusable.closest("[aria-hidden='true']")) {
          problems.push({
            rule: "focusable-hidden",
            detail: `Focusable element inside aria-hidden subtree: ${focusable.outerHTML.slice(0, 180)}`,
          });
        }
      }

      const skipLink = Array.from(document.querySelectorAll("a[href^='#']")).find((link) =>
        /skip/i.test(accessibleName(link)),
      );
      const skipTarget = skipLink?.getAttribute("href")?.slice(1);
      if (!skipLink || !skipTarget || !document.getElementById(skipTarget)) {
        problems.push({
          rule: "skip-link",
          detail: "No valid keyboard skip link to an in-page target",
        });
      }

      return {
        title: titles,
        landmarkCounts: { main: mains.length, header: headers.length, footer: footers.length },
        h1Count: h1s.length,
        problems,
        skip: skipLink
          ? { selector: skipLink.className, target: skipTarget, text: accessibleName(skipLink) }
          : null,
        focusableCount: Array.from(
          document.querySelectorAll("a, button, input, select, textarea, [contenteditable='true']"),
        ).filter(isFocusable).length,
      };
    });

    await page.locator("body").focus();
    await page.keyboard.press("Tab");
    const initialKeyboardTarget = await page.evaluate(() => ({
      tag: document.activeElement?.tagName.toLowerCase() || "none",
      text: (
        document.activeElement?.getAttribute("aria-label") ||
        document.activeElement?.textContent ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80),
    }));

    const keyboardProblems = [];
    if (!/skip/i.test(initialKeyboardTarget.text || "")) {
      keyboardProblems.push(
        `First keyboard target is not the skip link: ${initialKeyboardTarget.text || "none"}`,
      );
    } else {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(100);
      const skipActivation = await page.evaluate(() => ({
        activeId: document.activeElement?.id || "",
        activeTag: document.activeElement?.tagName.toLowerCase() || "",
        hash: window.location.hash,
      }));
      if (skipActivation.activeId !== "que-main-content" || skipActivation.activeTag !== "main") {
        keyboardProblems.push(
          `Skip link did not move keyboard focus to main content: ${JSON.stringify(skipActivation)}`,
        );
      }
    }

    const keyboard = [];
    await page.locator("body").focus();
    for (let index = 0; index < 16; index += 1) {
      await page.keyboard.press("Tab");
      keyboard.push(
        await page.evaluate(() => {
          const active = document.activeElement;
          const style = active instanceof HTMLElement ? getComputedStyle(active) : null;
          const rect = active instanceof HTMLElement ? active.getBoundingClientRect() : null;
          return {
            tag: active?.tagName.toLowerCase() || "none",
            text: (active?.getAttribute("aria-label") || active?.textContent || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 80),
            id: active?.id || "",
            visible: Boolean(rect && rect.width > 0 && rect.height > 0),
            focusIndicator: Boolean(
              style &&
              (style.outlineStyle !== "none" ||
                style.boxShadow !== "none" ||
                style.textDecorationLine.includes("underline")),
            ),
          };
        }),
      );
    }
    if (keyboard.some((item) => item.tag === "body" || item.tag === "html" || item.tag === "none"))
      keyboardProblems.push(
        "Focus was lost from an interactive element during initial Tab traversal",
      );
    if (keyboard.some((item) => item.visible && !item.focusIndicator))
      keyboardProblems.push(
        "At least one visible keyboard target has no detectable focus indicator",
      );

    const item = {
      viewport: viewport.name,
      route,
      status: response?.status() ?? null,
      audit,
      keyboard,
      keyboardProblems,
      runtimeFailures,
    };
    report.results.push(item);
    for (const problem of audit.problems)
      report.blockers.push({ viewport: viewport.name, route, ...problem });
    for (const problem of keyboardProblems)
      report.blockers.push({
        viewport: viewport.name,
        route,
        rule: "keyboard-navigation",
        detail: problem,
      });
    for (const failure of runtimeFailures)
      report.blockers.push({ viewport: viewport.name, route, rule: "runtime", detail: failure });
    await page.close();
  }
  await context.close();
}

const contrastTargets = [
  { route: "/", selector: ".que-site-nav__cta", label: "Global Start with QUE CTA" },
  { route: "/", selector: ".que-site-nav__mobile-cta", label: "Mobile Start with QUE CTA" },
  {
    route: "/platform/booking-engine",
    selector: ".que-booking-page__link",
    label: "Booking-engine inline link",
  },
  {
    route: "/why-que",
    selector: ".que-why-page__control-link",
    label: "Why QUE self-hosting link",
  },
  { route: "/docs", selector: ".que-docs-page__card-cta", label: "Documentation card action" },
  { route: "/blog", selector: ".que-journal__read-more", label: "Journal read-more link" },
  {
    route: "/solutions",
    selector: ".que-solutions-page__resource-links a",
    label: "Solutions resource card link",
  },
];

for (const viewport of viewports) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await context.addInitScript(() =>
    localStorage.setItem(
      "que_cookie_consent_v1",
      JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
    ),
  );
  for (const target of contrastTargets) {
    const page = await context.newPage();
    await page.goto(`${baseUrl}${target.route}`, { waitUntil: "networkidle" });
    const measurement = await page
      .locator(target.selector)
      .first()
      .evaluate((element) => {
        const parse = (value) => {
          const values = value.match(/[\d.]+/g)?.map(Number);
          return values && values.length >= 3
            ? { r: values[0], g: values[1], b: values[2], a: values[3] ?? 1 }
            : null;
        };
        const blend = (foreground, background) => ({
          r: foreground.r * foreground.a + background.r * (1 - foreground.a),
          g: foreground.g * foreground.a + background.g * (1 - foreground.a),
          b: foreground.b * foreground.a + background.b * (1 - foreground.a),
          a: 1,
        });
        const findBackground = (node) => {
          let value = { r: 255, g: 255, b: 255, a: 1 };
          const path = [];
          for (let current = node; current; current = current.parentElement) path.unshift(current);
          for (const current of path) {
            const color = parse(getComputedStyle(current).backgroundColor);
            if (color && color.a > 0) value = blend(color, value);
          }
          return value;
        };
        const linear = (channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        };
        const luminance = (color) =>
          0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
        const foregroundRaw = parse(getComputedStyle(element).color);
        const background = findBackground(element);
        const foreground = foregroundRaw?.a < 1 ? blend(foregroundRaw, background) : foregroundRaw;
        const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
          (a, b) => b - a,
        );
        const ratio = (lighter + 0.05) / (darker + 0.05);
        return {
          text: (element.textContent || element.getAttribute("aria-label") || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 96),
          foreground: getComputedStyle(element).color,
          background: `rgb(${Math.round(background.r)}, ${Math.round(background.g)}, ${Math.round(background.b)})`,
          ratio: Number(ratio.toFixed(2)),
          aa: ratio >= 4.5,
          aaa: ratio >= 7,
        };
      })
      .catch(() => null);
    if (measurement)
      report.contrast.push({
        viewport: viewport.name,
        route: target.route,
        label: target.label,
        selector: target.selector,
        ...measurement,
      });
    else
      report.advisories.push({
        viewport: viewport.name,
        route: target.route,
        rule: "contrast-target",
        detail: `Target not rendered for ${target.label}`,
      });
    await page.close();
  }
  await context.close();
}

await browser.close();
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      outputPath,
      results: report.results.length,
      contrast: report.contrast.length,
      blockers: report.blockers.length,
      advisories: report.advisories.length,
    },
    null,
    2,
  ),
);
if (report.blockers.length) process.exitCode = 1;
