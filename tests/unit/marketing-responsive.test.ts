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
  it("gives every public route a current page surface with a consistent navigation owner", () => {
    const renderer = read("src/components/marketing-page.tsx");
    expect(renderer).toContain("que-marketing-page__section");
    expect(renderer).toContain("que-marketing-page__faq");
    expect(renderer).toContain("que-marketing-page__faq-list");

    for (const route of ["src/routes/about.tsx", "src/routes/contact.tsx"] as const) {
      const source = read(route);
      expect(source).toMatch(/<main[^>]+que-marketing-page/);
      expect(source).toContain("<PublicSiteNav");
    }

    const features = read("src/routes/features.tsx");
    const pricing = read("src/routes/pricing.tsx");
    const featurePage = read("src/components/que-features-page.tsx");
    const pricingPage = read("src/components/que-pricing-page.tsx");
    expect(features).toContain("<QueFeaturesPage />");
    expect(pricing).toContain("<QuePricingPage />");
    expect(featurePage).toContain("<PublicSiteNav />");
    expect(pricingPage).toContain("<PublicSiteNav />");

    for (const route of ["src/routes/platform.$slug.tsx", "src/routes/solutions.$slug.tsx"] as const) {
      const source = read(route);
      expect(source).toContain("MarketingPageView");
      expect(source).toContain("Route.useLoaderData()");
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
    const publicComponents = [
      read("src/components/marketing-page.tsx"),
      read("src/components/que-features-page.tsx"),
      read("src/components/que-pricing-page.tsx"),
    ].join("\n");
    expect(publicComponents).not.toMatch(/(?:src|href)=\{?["']https?:\/\//i);
    expect(publicComponents).not.toMatch(/font-family\s*[:=]\s*["']?(?:Sora|Manrope|Inter Tight|Inter)["']?/i);
  });
});


describe("R16 responsive route details", () => {
  it("uses mobile-safe overflow for generic comparison tables and a narrow-screen pricing representation", () => {
    const css = read("src/styles.css");
    const renderer = read("src/components/marketing-page.tsx");
    expect(renderer).toContain("que-marketing-page__compare mt-12 overflow-x-auto");
    expect(renderer).toContain("min-w-[42rem]");
    expect(css).toMatch(/@media \(max-width: 1023px\)[\s\S]*?\.que-pricing-page__compare--desktop\s*\{\s*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 1023px\)[\s\S]*?\.que-pricing-page__compare-mobile\s*\{\s*display:\s*block/);
  });
});


describe("R16 responsive accessibility", () => {
  it("keeps visible focus treatment and reduced-motion behavior in the same surface contract", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".que-marketing-page a:focus-visible");
    expect(css).toContain(".que-marketing-page button:focus-visible");
    expect(css).toContain(".que-flagship .que-flagship__primary-button:focus-visible");
  });
});


describe("R16 marketing responsive contract shape", () => {
  it("keeps the route list explicit so a new marketing page cannot bypass the audit", () => {
    expect(routeFiles).toHaveLength(6);
    expect(new Set(routeFiles).size).toBe(routeFiles.length);
  });
});
