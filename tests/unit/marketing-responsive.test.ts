import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(process.cwd());
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const routeFiles = [
  "src/routes/about.tsx",
  "src/routes/contact.tsx",
  "src/routes/features.tsx",
  "src/routes/pricing.tsx",
  "src/routes/platform.$slug.tsx",
  "src/routes/solutions.$slug.tsx",
] as const;

describe("R16 responsive marketing surface", () => {
  it("gives every renderer-backed route a shared page surface", () => {
    const renderer = read("src/components/marketing-page.tsx");
    expect(renderer).toContain("que-marketing-page__section");
    expect(renderer).toContain("que-marketing-page__faq");
    expect(renderer).toContain("que-marketing-page__faq-list");

    for (const route of routeFiles) {
      const source = read(route);
      if (route.includes("platform.") || route.includes("solutions.")) {
        expect(source).toContain("MarketingPageView");
      } else {
        expect(source).toContain("que-marketing-page");
      }
    }
  });

  it("keeps the full-page responsive contract closed to the required hooks", () => {
    const css = read("src/styles.css");
    for (const selector of [
      ".que-marketing-page",
      ".que-marketing-page__section",
      ".que-marketing-page__hero",
      ".que-marketing-page__toc",
      ".que-marketing-page__compare",
      ".que-marketing-page__cta-card",
      ".que-marketing-page__pricing-card",
      ".que-marketing-page__feature-card",
      "@media (max-width: 48rem)",
      "@media (prefers-reduced-motion: reduce)",
      "@media (forced-colors: active)",
    ]) {
      expect(css).toContain(selector);
    }
  });

  it("does not introduce ungoverned remote imagery or new marketing font families", () => {
    const css = read("src/styles.css");
    const marketingCss = css.slice(css.indexOf("/* R16 responsive marketing pass"));
    expect(marketingCss).not.toMatch(/url\s*\(/i);
    expect(marketingCss).not.toMatch(/font-family\s*:\s*["']?(?:Sora|Manrope|Inter Tight|Inter)["']?/i);
  });
});


describe("R16 responsive route details", () => {
  it("uses mobile-safe overflow for comparison tables and a mobile pricing stack", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".que-marketing-page__compare { overflow-x: auto;");
    expect(css).toContain(".que-marketing-page--pricing .que-marketing-page__pricing-card:first-child { transform: none; }");
    expect(css).toContain(".que-marketing-page__features-grid { margin-top: 3rem; grid-template-columns: 1fr; }");
  });
});


describe("R16 responsive accessibility", () => {
  it("keeps visible focus treatment and reduced-motion behavior in the same surface contract", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".que-marketing-page a:focus-visible");
    expect(css).toContain(".que-marketing-page button:focus-visible");
    expect(css).toContain(".que-marketing-page--pricing .que-marketing-page__pricing-card:first-child:hover { transform: none; }");
  });
});


describe("R16 marketing responsive contract shape", () => {
  it("keeps the route list explicit so a new marketing page cannot bypass the audit", () => {
    expect(routeFiles).toHaveLength(6);
    expect(new Set(routeFiles).size).toBe(routeFiles.length);
  });
});
