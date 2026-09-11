import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(process.cwd());
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

/**
 * 19+ Public surfaces audited for responsiveness, 16px gaps, and cheerful anti-slop design
 */
const PUBLIC_PAGES = [
  // 1. Flagship Landing
  { route: "src/routes/index.tsx", component: "src/components/que-flagship-landing.tsx" },
  // 2. Pricing
  { route: "src/routes/pricing.tsx", component: "src/components/que-pricing-page.tsx" },
  // 3. Features
  { route: "src/routes/features.tsx", component: "src/components/que-features-page.tsx" },
  // 4. Why QUE
  { route: "src/routes/why-que.tsx", component: "src/components/que-why-page.tsx" },
  // 5. Solutions Index
  { route: "src/routes/solutions.index.tsx", component: "src/components/que-solutions-page.tsx" },
  // 6. Solutions Slug
  { route: "src/routes/solutions.$slug.tsx", component: "src/components/marketing-page.tsx" },
  // 7. Platform Slug
  { route: "src/routes/platform.$slug.tsx", component: "src/components/marketing-page.tsx" },
  // 8. About
  { route: "src/routes/about.tsx", component: "src/components/marketing-page.tsx" },
  // 9. Contact
  { route: "src/routes/contact.tsx", component: "src/components/marketing-page.tsx" },
  // 10. Developers
  { route: "src/routes/developers.tsx", component: "src/routes/developers.tsx" },
  // 11. Security & Trust
  { route: "src/routes/security.tsx", component: "src/components/governed-phase-10-trust-page.tsx" },
  // 12. Resources Library
  { route: "src/routes/resources.tsx", component: "src/routes/resources.tsx" },
  // 13. Documentation Index & Slug
  { route: "src/routes/docs.index.tsx", component: "src/components/que-docs-app.tsx" },
  { route: "src/routes/docs.$slug.tsx", component: "src/components/que-docs-app.tsx" },
  // 14. Blog & Editorial
  { route: "src/routes/blog.tsx", component: "src/routes/blog.tsx" },
  { route: "src/routes/blog.$slug.tsx", component: "src/routes/blog.$slug.tsx" },
  // 15. Help & Support
  { route: "src/routes/help.tsx", component: "src/routes/help.tsx" },
  // 16. Platform Status
  { route: "src/routes/status.tsx", component: "src/routes/status.tsx" },
  // 17. Refund Policy
  { route: "src/routes/refund-policy.tsx", component: "src/routes/refund-policy.tsx" },
  // 18. Legal (Privacy & Terms)
  { route: "src/routes/legal.privacy.tsx", component: "src/routes/legal.privacy.tsx" },
  { route: "src/routes/legal.terms.tsx", component: "src/routes/legal.terms.tsx" },
  // 19. Authentication
  { route: "src/routes/auth.tsx", component: "src/routes/auth.tsx" },
  // 20. Customer Booking Engine
  { route: "src/routes/u.$slug.book.tsx", component: "src/routes/u.$slug.book.tsx" },
] as const;

describe("Public Pages — 19+ Surface Completeness & Responsiveness Contract", () => {
  it("verifies that all 19+ public route and component files exist and are populated", () => {
    expect(PUBLIC_PAGES.length).toBeGreaterThanOrEqual(19);

    for (const page of PUBLIC_PAGES) {
      expect(existsSync(resolve(root, page.route))).toBe(true);
      expect(existsSync(resolve(root, page.component))).toBe(true);

      const routeContent = read(page.route);
      expect(routeContent.length).toBeGreaterThan(100);
    }
  });

  it("enforces 16px responsive gap floor (1rem / 16px / gap-4) on mobile layouts in styles.css", () => {
    const css = read("src/styles.css");

    // Key mobile layout containers must enforce 16px floor
    expect(css).toMatch(/@media\s*\(max-width:\s*(?:640px|768px)\)\s*\{[\s\S]*?\.que-flagship__chain\s*\{[\s\S]*?gap:\s*1rem/);
    expect(css).toMatch(/@media\s*\(max-width:\s*(?:640px|768px)\)\s*\{[\s\S]*?\.que-pricing-page__shapes\s*\{[\s\S]*?gap:\s*1rem/);
    expect(css).toMatch(/@media\s*\(max-width:\s*(?:640px|768px)\)\s*\{[\s\S]*?\.que-journal__grid\s*\{[\s\S]*?gap:\s*1rem/);
    expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.que-docs-page__paths\s*\{[\s\S]*?gap:\s*16px/);
    expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.que-docs-page__cards\s*\{[\s\S]*?gap:\s*16px/);
    expect(css).toMatch(/@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.que-docs-page__neighbors\s*\{[\s\S]*?gap:\s*16px/);
  });

  it("enforces 16px gap floor (gap-4 / space-y-4) across interactive UI components", () => {
    const marketing = read("src/components/marketing-page.tsx");
    expect(marketing).toContain("gap-4 sm:gap-6 md:grid-cols-2");
    expect(marketing).toContain("gap-4 md:grid-cols-6");

    const auth = read("src/routes/auth.tsx");
    expect(auth).toContain("space-y-4");
    expect(auth).toContain("grid gap-4");

    const booker = read("src/routes/u.$slug.book.tsx");
    expect(booker).toContain("grid gap-4");

    const developers = read("src/routes/developers.tsx");
    expect(developers).toContain("gap-4");
  });

  it("enforces WCAG 2.5.8 touch target floor (min-height >= 44px) on primary actions", () => {
    const css = read("src/styles.css");

    // CSS button classes have min-height >= 44px (48px or 44px)
    expect(css).toMatch(/\.que-flagship__primary-button\s*\{[\s\S]*?min-height:\s*(?:44px|46px|48px)/);
    expect(css).toMatch(/\.que-flagship__secondary-button\s*\{[\s\S]*?min-height:\s*(?:44px|46px|48px)/);
    expect(css).toMatch(/\.que-journal__cta\s*\{[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/\.que-journal__topic\s*\{[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/\.que-journal__type-chip\s*\{[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/\.que-docs-page__drawer-toggle\s*\{[\s\S]*?min-height:\s*44px/);

    // Marketing page primary CTA enforces min-h-[46px]
    const marketing = read("src/components/marketing-page.tsx");
    expect(marketing).toContain("min-h-[46px]");

    // Auth actions enforce min-h-[44px] or min-h-[46px]
    const auth = read("src/routes/auth.tsx");
    expect(auth).toContain("min-h-[46px]");
    expect(auth).toContain("min-h-[44px]");

    // Status action buttons enforce min-h-[44px]
    const status = read("src/routes/status.tsx");
    expect(status).toContain("min-h-[44px]");
  });

  it("guarantees horizontal overflow safety (overflow-x-auto) on tables and code blocks", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".que-docs-page__table-scroll");
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain(".que-journal__topic-row");
    expect(css).toContain("overflow-x: auto");

    const marketing = read("src/components/marketing-page.tsx");
    expect(marketing).toContain("overflow-x-auto");

    const developers = read("src/routes/developers.tsx");
    expect(developers).toContain("overflow-x-auto");
  });
});

describe("Anti-Slop & Cheerful Design Verification", () => {
  it("contains cheerful color tokens and active tactile spring physics", () => {
    const css = read("src/styles.css");

    // Cheerful tokens defined in CSS root/theme
    expect(css).toContain("--qf-emerald");
    expect(css).toContain("--qf-acid");
    expect(css).toContain("--qf-amber");

    // Tactile spring hover/active transforms
    expect(css).toContain("scale(0.97)");
    expect(css).toContain("cubic-bezier(0.34, 1.56, 0.64, 1)");

    // Cheerful mint and forest highlight on comparison tables
    expect(css).toContain("rgba(236, 253, 245, 0.6)");
    expect(css).toContain("#047857");
  });

  it("verifies standard motion is enabled on the flagship landing route", () => {
    const index = read("src/routes/index.tsx");
    expect(index).toContain('data-motion="standard"');
    expect(index).toContain('data-transparency="standard"');
  });

  it("verifies live operational beacon on status page", () => {
    const status = read("src/routes/status.tsx");
    expect(status).toContain("animate-ping");
    expect(status).toContain("All Systems Operational");
    expect(status).toContain("Verified Operational");
  });

  it("complies with public narrative contract (no unapproved CTA strings)", () => {
    const marketing = read("src/components/marketing-page.tsx");
    expect(marketing).toContain("Start with QUE");

    const index = read("src/routes/index.tsx");
    expect(index).not.toContain("99.999% uptime guaranteed");
  });

  it("enforces single primary accent discipline and eliminates rogue rose accents in public navigation", () => {
    const css = read("src/styles.css");

    // Nav bar uses Electric Blue for primary action, eyebrow, and badges
    expect(css).toContain(".que-site-nav__eyebrow {\n  color: #1877F2;");
    expect(css).toContain(".que-site-nav__mega-item em {\n  padding: 2px 7px;\n  border-radius: 999px;\n  color: #1877F2;");
    expect(css).toContain(".que-site-nav__mega-item small {\n  max-width: 220px;\n  color: #334155;");

    // Hero gradient does not contain pink background
    expect(css).not.toContain("background: linear-gradient(180deg, #FFFFFF 0%, #FAFBFD 60%, #FFF5F6 100%)");
    expect(css).toContain("linear-gradient(180deg, #FFFFFF 0%, #FAFBFD 60%, #F0F7FF 100%)");
  });

  it("enforces typography discipline without rogue serif fallbacks in prose or why page", () => {
    const css = read("src/styles.css");

    // Headings lock to Sora
    expect(css).toContain('.doc-prose h4 {\n  font-family: var(--font-display, "Sora", sans-serif);');
    expect(css).not.toContain("ui-serif, Georgia, serif");
  });
});
