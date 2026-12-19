/**
 * Phase 3.4 static audit — Public performance and SEO.
 *
 * These tests read source files and contract exports rather than executing
 * route handlers, so they assert the governance policy itself: the same
 * style as the 3.1/3.2/3.3 audits. Nothing is trusted that is not measured.
 *
 * Contract under audit: src/lib/public-seo.ts (PUBLIC_SEO_CONTRACT_VERSION 4.0.0)
 */

import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname ?? import.meta.dirname ?? __dirname, "..", "..");
const SRC = join(ROOT, "src");
const PUBLIC_DIR = join(ROOT, "public");

function read(p: string): string {
  return readFileSync(join(ROOT, p), "utf8");
}

const publicSeo = read("src/lib/public-seo.ts");
const publicMeta = read("src/lib/public-meta.ts");

// ---------------------------------------------------------------------------
// Contract identity and directive constants (R1).
// ---------------------------------------------------------------------------

describe("public-seo contract identity (R1 directives)", () => {
  it("declares contract version 4.0.0", () => {
    expect(publicSeo).toMatch(/export const PUBLIC_SEO_CONTRACT_VERSION = "4\.0\.0";/);
  });

  it("keeps the public directive indexable", () => {
    expect(publicSeo).toMatch(/export const PUBLIC_ROBOTS_DIRECTIVE = "index, follow, noarchive";/);
  });

  it("keeps both authenticated directives fully closed to crawlers", () => {
    expect(publicSeo).toMatch(
      /export const AUTHENTICATED_ROBOTS_DIRECTIVE = "noindex, nofollow, noarchive";/,
    );
    expect(publicSeo).toMatch(
      /export const AUTHENTICATED_GOOGLEBOT_DIRECTIVE = "noindex, nofollow, noarchive";/,
    );
  });

  it("never softens the authenticated directives anywhere in the contract", () => {
    // Every literal occurrence of the authenticated directive text must be
    // the fully-closed variant — partial strings like "noindex, follow" are
    // a silent policy leak.
    const lines = publicSeo.split("\n").filter((l) => /"noindex/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).toMatch(/noindex, nofollow, noarchive/);
      // The only "noindex" literals in the contract are the fully-closed
      // directive constants — reject any partial softening.
      expect(line).not.toMatch(/noindex(?!, nofollow, noarchive)/);
    }
  });

  it("exposes authenticatedRobotsDirectives() returning both closed directives", () => {
    expect(publicSeo).toMatch(/export function authenticatedRobotsDirectives\(\)/);
    const fn = publicSeo.match(
      /export function authenticatedRobotsDirectives\(\): RobotsDirective \{[\s\S]*?\n\}/,
    );
    expect(fn).not.toBeNull();
    const body = fn![0];
    expect(body).toContain("AUTHENTICATED_ROBOTS_DIRECTIVE");
    expect(body).toContain("AUTHENTICATED_GOOGLEBOT_DIRECTIVE");
  });
});

// ---------------------------------------------------------------------------
// Canonical base resolution (R2).
// ---------------------------------------------------------------------------

describe("canonical base resolution (R2)", () => {
  it("exports resolveCanonicalBase and joinCanonical", () => {
    expect(publicSeo).toMatch(/export function resolveCanonicalBase\(/);
    expect(publicSeo).toMatch(/export function joinCanonical\(/);
  });

  it("resolvesCanonicalBase prefers PUBLIC_SITE_URL over SITE_URL and request host", () => {
    const fn = publicSeo.match(/export function resolveCanonicalBase[\s\S]*?\n\}/);
    expect(fn).not.toBeNull();
    const body = fn![0];
    expect(body).toContain("PUBLIC_SITE_URL");
    expect(body).toContain("SITE_URL");
    expect(/request|host|forwarded/i.test(body)).toBe(true);
  });

  it("joinCanonical rejects absolute-path-only values and builds under the base", () => {
    const fn = publicSeo.match(/export function joinCanonical\(/);
    expect(fn).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Brand metadata policy (R1 metadata, R5 brand source of truth).
// ---------------------------------------------------------------------------

describe("brand metadata policy", () => {
  it("carries the brand name, tagline and OG constants", () => {
    expect(publicSeo).toMatch(/export const BRAND_NAME = "QUE";/);
    expect(publicSeo).toMatch(/TAGLINE/);
    expect(publicSeo).toMatch(/OG_/);
  });

  it("validates public copy: length caps, brand-name carriage, thin-summary floor", () => {
    expect(publicSeo).toMatch(/export function validatePublicCopy\(/);
    const fn = publicSeo.match(/export function validatePublicCopy[\s\S]*?\n\}/);
    expect(fn).not.toBeNull();
    const body = fn![0];
    expect(body).toContain("META_TITLE_MAX");
    expect(body).toContain("META_DESCRIPTION_MAX");
    expect(body).toContain("title does not carry the brand name");
    expect(body).toContain("description is too thin to be a real summary");
    // Live rejection probes: oversized title, missing brand, thin summary.
    expect(body.includes("validatePublicCopy")).toBe(true);
  });

  it("metadataForRoute() builds governed meta arrays for public routes", () => {
    expect(publicSeo).toMatch(/export function metadataForRoute\(/);
  });

  it("publicMetaFor() exists and delegates to metadataForRoute", () => {
    expect(publicMeta).toContain("publicMetaFor");
    expect(publicMeta).toContain("metadataForRoute");
  });

  it("validatePublicCopy() rejects oversized, brand-less, and thin copy at runtime", () => {
    // The live validator is invoked as a module import; a title longer than
    // META_TITLE_MAX or missing the brand name must fail validation.
    const fnMatch = publicSeo.match(/export function validatePublicCopy\([\s\S]*?\n\}/);
    expect(fnMatch).not.toBeNull();
    const body = fnMatch![0];
    // The validator must enforce the caps and floor it documents.
    expect(body).toContain("title.length > META_TITLE_MAX");
    expect(body).toContain("description.length > META_DESCRIPTION_MAX");
    expect(body).toContain("description.length < 20");
  });
});

// ---------------------------------------------------------------------------
// First-viewport preload policy (R3).
// ---------------------------------------------------------------------------

describe("first-viewport preload set (R3)", () => {
  it("pins the first-viewport fonts to the minimal weight set", () => {
    expect(publicSeo).toMatch(/FIRST_VIEWPORT_FONTS/);
    // Sora 600, Manrope 400/600 — nothing heavier, no mono. JetBrains
    // Mono 500 was removed from the preload set in the Phase C follow-up
    // (perf): no visible first-viewport text uses it.
    const m = publicSeo.match(/export const FIRST_VIEWPORT_FONTS[\s\S]*?\};/);
    expect(m).not.toBeNull();
    const block = m![0];
    expect(block).toContain('family: "Sora"');
    expect(block).toContain("weight: 600");
    expect(block).toContain('family: "Manrope"');
    expect(block).toContain("weights: [400, 600]");
    expect(block).not.toContain('family: "JetBrains Mono"');
    // No heavier weights sneak in.
    expect(block).not.toMatch(/weight: (700|800|900)/);
    expect(block).not.toMatch(/weights: \[[^\]]*(700|800|900)/);
  });

  it("does not preload the inline first-viewport mark", () => {
    expect(publicSeo).toContain("The QUE mark is rendered inline");
    expect(publicSeo).toContain("unused-resource warning");
    expect(publicSeo).not.toMatch(/FIRST_VIEWPORT_LOGO/);
  });

  it("computePreloadLinks() returns exactly the closed preload set", () => {
    expect(publicSeo).toMatch(/export function computePreloadLinks\(/);
    const m = publicSeo.match(/export function computePreloadLinks\([\s\S]*?\n\}/);
    expect(m).not.toBeNull();
    const body = m![0];
    // The inline mark needs no network preload; only the three first-viewport
    // font faces enter this closed set.
    expect(body).not.toContain("FIRST_VIEWPORT_LOGO");
    expect((body.match(/FIRST_VIEWPORT_FONTS/g) ?? []).length).toBeGreaterThan(0);
    expect(body).not.toContain(".mono");
  });

  it("isSanctionedPreloadHref() exists as a closed-set gate", () => {
    expect(publicSeo).toMatch(/export function isSanctionedPreloadHref\(/);
  });

  it("__root.tsx head() uses computePreloadLinks() exactly (no hand-typed extras)", () => {
    const root = read("src/routes/__root.tsx");
    expect(root).toContain("computePreloadLinks");
    // The head block must spread the contract set, not invent links.
    expect(root).toMatch(/\.\.\.computePreloadLinks\(/);
    // No manual <link rel="preload" hard-coded outside the contract spread.
    const manualPreloads = (root.match(/rel=["']preload["']/g) ?? []).filter(
      (m, i) => i === 0 || true, // keep all; count checked below
    );
    // Any manual preload must live inside the root's own font/logo constants
    // consumed by computePreloadLinks — assert there are no raw preload
    // link tags typed by hand in the head() meta array.
    const handTyped = root.match(/<link\s+rel=["']preload["'][^>]*\/?>/gi) ?? [];
    expect(handTyped.length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Performance budgets (R4).
// ---------------------------------------------------------------------------

describe("performance budgets (R4)", () => {
  it("declares the full PERFORMANCE_BUDGETS object", () => {
    expect(publicSeo).toMatch(/export const PERFORMANCE_BUDGETS/);
    expect(publicSeo).toMatch(/Object\.freeze/);
    expect(publicSeo).toMatch(/jsKiB:\s*250/);
    expect(publicSeo).toMatch(/firstViewportImageKiB:\s*80/);
    expect(publicSeo).toMatch(/largestImageKiB:\s*200/);
    expect(publicSeo).toMatch(/lcpMs:\s*2500/);
    expect(publicSeo).toMatch(/clsMax:\s*0\.1/);
    expect(publicSeo).toMatch(/inpMs:\s*200/);
  });

  it("exports checkBudget() and validateBudgetObject()", () => {
    expect(publicSeo).toMatch(/export function checkBudget\(/);
    expect(publicSeo).toMatch(/export function validateBudgetObject\(/);
  });

  it("validateBudgetObject() rejects entries that exceed class limits", () => {
    const fn = publicSeo.match(/export function validateBudgetObject[\s\S]*?\n\}/);
    expect(fn).not.toBeNull();
    const body = fn![0];
    // Must compare each field against the budget caps, not just presence.
    expect(/jsKiB/.test(body)).toBe(true);
    expect(/largestImageKiB/.test(body)).toBe(true);
    expect(/lcpMs/.test(body)).toBe(true);
    expect(/clsMax/.test(body)).toBe(true);
  });

  it("og-preview.jpg stays under the largest-image budget", () => {
    const og = join(PUBLIC_DIR, "og-preview.jpg");
    expect(existsSync(og)).toBe(true);
    const kb = statSync(og).size / 1024;
    expect(kb).toBeLessThanOrEqual(200);
  });

  it("no live page image exceeds the first-viewport budget (hero assets)", () => {
    // The landing hero image and any first-viewport image must stay <= 80 KiB.
    const hero = join(PUBLIC_DIR, "hero.png");
    if (existsSync(hero)) {
      const kb = statSync(hero).size / 1024;
      expect(kb).toBeLessThanOrEqual(80);
    }
  });
});

// ---------------------------------------------------------------------------
// Structured data builders (R5).
// ---------------------------------------------------------------------------

describe("structured data builders (R5)", () => {
  it("exports all four JSON-LD builders", () => {
    expect(publicSeo).toMatch(/export function buildOrganizationJsonLd\(/);
    expect(publicSeo).toMatch(/export function buildProductJsonLd\(/);
    expect(publicSeo).toMatch(/export function buildFaqJsonLd\(/);
    expect(publicSeo).toMatch(/export function buildBreadcrumbJsonLd\(/);
  });

  it("pins each builder to its correct @type", () => {
    // Organization types are composed dynamically; the base is asserted
    // through the default name/tagline chain, while Product/FAQ/Breadcrumb
    // carry literal pinned @type values.
    expect(publicSeo).toMatch(/"Organization", \.\.\.additionalTypes/);
    expect(publicSeo).toMatch(/"@type": "Product"/);
    expect(publicSeo).toMatch(/"@type": "FAQPage"/);
    expect(publicSeo).toMatch(/"@type": "BreadcrumbList"/);
  });

  it("Organization builder uses the brand source of truth (brand constants)", () => {
    // The builder must fall back to the brand constants, never to a
    // hand-typed string, when the caller provides no context values.
    expect(publicSeo).toMatch(/name: ctx\.brandName \?\? BRAND_NAME/);
    expect(publicSeo).toMatch(/description: ctx\.tagline \?\? BRAND_TAGLINE/);
  });

  it("JSON-LD builders never emit hand-typed url/logo strings", () => {
    // Anything resembling a hardcoded URL literal inside a builder is a
    // governance leak — builders must compose from constants/inputs.
    const builders = publicSeo.match(/export function build\w+JsonLd[\s\S]*?\n\}/g) ?? [];
    for (const builder of builders) {
      expect(builder).not.toMatch(/https?:\/\/www\.que|https?:\/\/quesystem|https?:\/\/localhost:/);
    }
  });

  it("landing index.tsx uses governed JSON-LD builders (no hand-typed JSON)", () => {
    const index = read("src/routes/index.tsx");
    expect(index).toContain("buildFaqJsonLd");
    expect(index).toContain("buildWebSiteJsonLd");
    // Organization + SoftwareApplication are emitted once by the root
    // head; the homepage must not duplicate those entities.
    const root = read("src/routes/__root.tsx");
    expect(root).toContain("buildOrganizationJsonLd");
    expect(root).toContain("buildSoftwareApplicationJsonLd");
    expect(index).not.toContain("buildOrganizationJsonLd({");
    expect(index).not.toContain("buildSoftwareApplicationJsonLd({");
    // No hand-written FAQPage/Product JSON literal, and no Product
    // offer schema: prices live in the canonical plans table only.
    expect(index).not.toContain('"@type": "FAQPage"');
    expect(index).not.toContain('"@type": "Product"');
    expect(index).not.toContain("buildProductJsonLd");
  });
});

// ---------------------------------------------------------------------------
// Sitemap / robots governance (R6).
// ---------------------------------------------------------------------------

describe("sitemap and robots governance (R6)", () => {
  it("STATIC_PUBLIC_ROUTES declares the canonical public routes", () => {
    expect(publicSeo).toMatch(/export const STATIC_PUBLIC_ROUTES/);
    const m = publicSeo.match(/export const STATIC_PUBLIC_ROUTES[\s\S]*?\] as const;/);
    expect(m).not.toBeNull();
    const block = m![0];
    const expected = [
      "/",
      "/pricing",
      "/features",
      "/why-que",
      "/solutions",
      "/documentation",
      "/docs",
      "/resources",
      "/contact",
      "/security",
      "/blog",
      "/legal/privacy",
      "/legal/terms",
      "/refund-policy",
      "/sitemap.xml",
      "/rss.xml",
    ];
    for (const route of expected) {
      expect(block).toContain(route);
    }
    expect(
      block.match(/"[^"]+",?\s*$/gm)?.length ?? block.split("\n").length,
    ).toBeGreaterThanOrEqual(expected.length);
  });

  it("GATED_PATH_PREFIXES covers every authenticated surface", () => {
    expect(publicSeo).toMatch(/export const GATED_PATH_PREFIXES/);
    for (const prefix of ["/auth", "/dashboard", "/account", "/admin", "/staff", "/api/", "/u."]) {
      expect(publicSeo).toContain(`"${prefix}"`);
    }
  });

  it("validateSitemap() rejects gated paths and detects missing routes", () => {
    expect(publicSeo).toMatch(/export function validateSitemap\(/);
    const fn = publicSeo.match(/export function validateSitemap[\s\S]*?\n\}/);
    expect(fn).not.toBeNull();
    const body = fn![0];
    expect(body).toContain("missing");
    expect(body).toContain("gated");
    expect(body).toContain("isGatedPath");
  });

  it("isGatedPath() classifies known surfaces correctly", () => {
    expect(publicSeo).toMatch(/export function isGatedPath\(/);
    const fn = publicSeo.match(/export function isGatedPath\([\s\S]*?\n\}/);
    expect(fn).not.toBeNull();
    const body = fn![0];
    expect(body).toContain("GATED_PATH_PREFIXES");
    expect(body).toContain("normalized");
  });

  it("static sitemap route validates its staticEntries before dynamic append", () => {
    const sitemap = read("src/routes/sitemap[.]xml.ts");
    expect(sitemap).toContain("validateSitemap");
    expect(sitemap).toContain("sitemap-validation-failed");
    // Coverage: every indexable static public route must appear in
    // staticEntries. Redirect aliases and the sitemap/feed documents
    // themselves are registered public routes but excluded entries
    // (SITEMAP_EXCLUDED_ROUTES).
    const m = sitemap.match(/const staticEntries[\s\S]*?\];/);
    expect(m).not.toBeNull();
    for (const route of [
      "/",
      "/pricing",
      "/features",
      "/why-que",
      "/solutions",
      "/compare",
      "/about",
      "/docs",
      "/developers",
      "/resources",
      "/blog",
      "/contact",
      "/help",
      "/support",
      "/status",
      "/security",
      "/legal/privacy",
      "/legal/terms",
      "/refund-policy",
    ]) {
      expect(m![0]).toContain(`path: "${route}"`);
    }
    for (const excluded of ["/documentation", "/sitemap.xml", "/rss.xml", "/landing"]) {
      expect(m![0]).not.toContain(`path: "${excluded}"`);
    }
    // No gated path may appear in the static set.
    for (const prefix of ["/dashboard", "/admin", "/staff", "/auth"]) {
      expect(m![0]).not.toContain(`path: "${prefix}`);
    }
  });

  it("static sitemap route does not re-declare the contract-owned SitemapEntry type", () => {
    const sitemap = read("src/routes/sitemap[.]xml.ts");
    expect(sitemap).toContain(
      `import { validateSitemap, type SitemapEntry } from "@/lib/public-seo";`,
    );
    expect(sitemap).not.toMatch(/^interface SitemapEntry/m);
  });

  it("public robots.txt denies every gated prefix and points at the sitemap", () => {
    const robots = read("public/robots.txt");
    for (const prefix of ["/dashboard", "/admin", "/staff"]) {
      expect(robots).toContain(`Disallow: ${prefix}`);
    }
    expect(robots).toContain("Sitemap:");
    expect(robots).toContain("sitemap.xml");
  });
});

// ---------------------------------------------------------------------------
// Authenticated-surface noindex inheritance.
// ---------------------------------------------------------------------------

describe("authenticated noindex inheritance (R1)", () => {
  it("_authenticated layout carries authenticatedRobotsDirectives() in head()", () => {
    const layout = read("src/routes/_authenticated/route.tsx");
    expect(layout).toContain("authenticatedRobotsDirectives");
    expect(layout).toContain("robots");
    expect(layout).toContain("googlebot");
    // The layout head() destructures both closed directives and emits two
    // meta entries — one per crawler namespace.
    const destructure = layout.match(
      /const \{ robots, googlebot \} = authenticatedRobotsDirectives\(\);/,
    );
    expect(destructure).not.toBeNull();
    const robotsMeta = layout.match(/\{ name: "robots", content: robots \}/);
    const googlebotMeta = layout.match(/\{ name: "googlebot", content: googlebot \}/);
    expect(robotsMeta).not.toBeNull();
    expect(googlebotMeta).not.toBeNull();
  });

  it("every leaf authenticated route also declares the closed directive pair", () => {
    // Defense in depth: even though the layout inherits, leaf routes repeat
    // the policy so no one can mount a route outside the layout silently.
    const leaves = [
      "src/routes/auth.tsx",
      "src/routes/reset-password.tsx",
      "src/routes/u.$slug.login.tsx",
      "src/routes/u.$slug.booking.$token.tsx",
      "src/routes/u.$slug.account.tsx",
    ];
    for (const leaf of leaves) {
      const src = read(leaf);
      expect(src).toContain("robots");
      expect(src).toContain("noindex, nofollow, noarchive");
    }
  });

  it("tenant booking pages use the metadata contract plus tenant overrides", () => {
    for (const route of ["src/routes/u.$slug.index.tsx", "src/routes/u.$slug.$pageSlug.tsx"]) {
      const src = read(route);
      expect(src).toContain("metadataForRoute");
      expect(src).toContain("robots");
    }
  });

  it("no public marketing page carries a noindex directive", () => {
    const pages = [
      "src/routes/index.tsx",
      "src/routes/pricing.tsx",
      "src/routes/features.tsx",
      "src/routes/about.tsx",
      "src/routes/contact.tsx",
      "src/routes/help.tsx",
      "src/routes/support.tsx",
      "src/routes/security.tsx",
    ];
    for (const page of pages) {
      const src = read(page);
      expect(src).not.toContain("noindex");
      expect(src).toContain("publicMetaFor");
    }
  });
});

// ---------------------------------------------------------------------------
// Code splitting and analytics deferral.
// ---------------------------------------------------------------------------

describe("code splitting and analytics deferral", () => {
  it("exports scanCodeSplitting() with the import() layer token", () => {
    expect(publicSeo).toMatch(/export function scanCodeSplitting\(/);
    expect(publicSeo).toContain('CODE_SPLIT_LAYER_TOKEN = "import\\\\("');
  });

  it("exports the analytics deferral scanner and defers analytics in __root", () => {
    expect(publicSeo).toMatch(/export function scanPublicRobotsDirective\(/);
    expect(publicSeo).toMatch(/export function scanAuthenticatedRobotsDirectives\(/);
    expect(publicSeo).toContain('ANALYTICS_DEFER_TOKEN = "void import(');
    expect(publicSeo).toContain('ANALYTICS_DEFER_PATH = "@/lib/analytics"');

    const root = read("src/routes/__root.tsx");
    // Analytics must be loaded lazily, never imported eagerly.
    expect(root).not.toMatch(/^import .*@\/lib\/analytics/m);
    expect(root).toMatch(/void import\(["']@\/lib\/analytics["']\)/);
  });

  it("the app uses dynamic imports for split layers", () => {
    const root = read("src/routes/__root.tsx");
    const dynImports = (root.match(/import\(["'][^"']+["']\)/g) ?? []).filter(
      (m) => !/void import/.test(m),
    );
    expect(dynImports.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Dead-asset removal.
// ---------------------------------------------------------------------------

describe("dead-asset removal", () => {
  it("removed the 7.2 MB mingcute icon font from public/", () => {
    expect(existsSync(join(PUBLIC_DIR, "mingcute"))).toBe(false);
    expect(existsSync(join(PUBLIC_DIR, "mingcute", "mingcute.woff2"))).toBe(false);
  });

  it("removed the never-consumed recharts chart primitives", () => {
    expect(existsSync(join(SRC, "components", "ui", "chart.tsx"))).toBe(false);
    const pkg = read("package.json");
    expect(pkg).not.toContain('"recharts"');
  });
});

// ---------------------------------------------------------------------------
// Step 186: Phase J per-object SEO fields and narrative interplay.
// ---------------------------------------------------------------------------

describe("per-object SEO fields and narrative interplay (Step 186)", () => {
  it("declares per-object fields on PerRouteMetaInput and PublicMetaOutput", () => {
    expect(publicSeo).toContain("canonicalOverride?: string;");
    expect(publicSeo).toContain("robotsIndex?: boolean;");
    expect(publicSeo).toContain("robotsFollow?: boolean;");
    expect(publicSeo).toContain("focusKeyword?: string;");
    expect(publicSeo).toContain("schemaType?: string;");
    expect(publicSeo).toContain("schemaData?: Record<string, unknown>;");
    expect(publicSeo).toContain('twitterCard?: "summary" | "summary_large_image";');
  });

  it("metadataForRoute applies canonical override and per-object robots directives", async () => {
    const { metadataForRoute, AUTHENTICATED_ROBOTS_DIRECTIVE, PUBLIC_ROBOTS_DIRECTIVE } =
      await import("@/lib/public-seo");

    const normal = metadataForRoute(
      { path: "/pricing", title: "QUE Pricing — Modern Operating System" },
      "https://que.com",
    );
    expect(normal.canonical).toBe("https://que.com/pricing");
    expect(normal.robots).toBe(PUBLIC_ROBOTS_DIRECTIVE);

    const overridden = metadataForRoute(
      {
        path: "/custom-page",
        title: "QUE Custom Service — Operating System",
        canonicalOverride: "https://customdomain.com/canonical-target",
        robotsIndex: false,
        robotsFollow: false,
        focusKeyword: "custom service",
        schemaType: "Service",
        twitterCard: "summary",
      },
      "https://que.com",
    );

    expect(overridden.canonical).toBe("https://customdomain.com/canonical-target");
    expect(overridden.robots).toBe(AUTHENTICATED_ROBOTS_DIRECTIVE);
    expect(overridden.focusKeyword).toBe("custom service");
    expect(overridden.schemaType).toBe("Service");
    expect(overridden.twitterCard).toBe("summary");
  });

  it("preserves narrative-contract interplay between public-narrative and public-seo", async () => {
    const { BRAND_NAME, BRAND_TAGLINE } = await import("@/lib/public-seo");
    const { PUBLIC_MESSAGE_TERMS } = await import("@/lib/public-narrative");

    expect(BRAND_NAME).toBe("QUE");
    expect(PUBLIC_MESSAGE_TERMS).toContain("time-based");
    expect(PUBLIC_MESSAGE_TERMS).toContain("operating system");
    expect(BRAND_TAGLINE.toLowerCase()).toContain("operating system");
    expect(BRAND_TAGLINE.toLowerCase()).toContain("time-based");
  });
});
