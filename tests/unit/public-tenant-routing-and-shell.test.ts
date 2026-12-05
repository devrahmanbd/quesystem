/**
 * §189 & §190 Public tenant routing, parent-nested permalinks, trailing-slash
 * policy, honest 404, and TenantPublicShell active states + mobile accessibility.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  normalizePath,
  normalizeCanonicalUrl,
  isReservedTenantPath,
  buildPagePermalink,
  buildAllPagePermalinks,
  resolvePageByPermalink,
  type PageHierarchyItem,
} from "@/lib/public-permalinks";
import { isPathActive, resolveHref, type NavItem } from "@/components/public/tenant-public-shell";
import { buildDefault404Tree } from "@/lib/builder-404";
import { normalizeBuilderTree } from "@/lib/builder-normalize";

const ROOT = join(import.meta.dirname ?? __dirname, "..", "..");
function readSource(p: string): string {
  return readFileSync(join(ROOT, p), "utf8");
}

describe("Step 189: Trailing-slash policy & path normalization", () => {
  it("preserves root / as /", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("")).toBe("/");
  });

  it("normalizes sub-paths by stripping trailing slash", () => {
    expect(normalizePath("/u/aurastudio/")).toBe("/u/aurastudio");
    expect(normalizePath("/u/aurastudio/about/")).toBe("/u/aurastudio/about");
    expect(normalizePath("u/aurastudio/services/massage/")).toBe("/u/aurastudio/services/massage");
  });

  it("collapses multiple consecutive slashes", () => {
    expect(normalizePath("//u///aurastudio///about//")).toBe("/u/aurastudio/about");
  });

  it("builds clean canonical URLs with trailing-slash policy enforced", () => {
    expect(normalizeCanonicalUrl("https://que.qubickle.com", "/u/aura/")).toBe(
      "https://que.qubickle.com/u/aura",
    );
    expect(normalizeCanonicalUrl("https://aura.com/", "/services/massage/")).toBe(
      "https://aura.com/services/massage",
    );
    expect(normalizeCanonicalUrl("https://aura.com", "/")).toBe("https://aura.com/");
  });

  it("router config declares trailingSlash never", () => {
    const routerSrc = readSource("src/router.tsx");
    expect(routerSrc).toMatch(/trailingSlash:\s*"never"/);
  });
});

describe("Step 189: Reserved public route collision protection", () => {
  it("guards system reserved sub-routes", () => {
    expect(isReservedTenantPath("book")).toBe(true);
    expect(isReservedTenantPath("/book/")).toBe(true);
    expect(isReservedTenantPath("blog")).toBe(true);
    expect(isReservedTenantPath("blog/some-article")).toBe(true);
    expect(isReservedTenantPath("account")).toBe(true);
    expect(isReservedTenantPath("login")).toBe(true);
    expect(isReservedTenantPath("booking")).toBe(true);
    expect(isReservedTenantPath("feed")).toBe(true);
    expect(isReservedTenantPath("rss")).toBe(true);
    expect(isReservedTenantPath("sitemap")).toBe(true);
    expect(isReservedTenantPath("404")).toBe(true);
    expect(isReservedTenantPath("api")).toBe(true);
  });

  it("allows standard content page slugs", () => {
    expect(isReservedTenantPath("about")).toBe(false);
    expect(isReservedTenantPath("services")).toBe(false);
    expect(isReservedTenantPath("services/massage")).toBe(false);
    expect(isReservedTenantPath("our-team")).toBe(false);
    expect(isReservedTenantPath("contact")).toBe(false);
  });
});

describe("Step 189: Parent-nested permalinks engine", () => {
  const samplePages: PageHierarchyItem[] = [
    { id: "p1", slug: "about", parent_id: null, title: "About Us" },
    { id: "p2", slug: "team", parent_id: "p1", title: "Our Team" },
    { id: "p3", slug: "leadership", parent_id: "p2", title: "Leadership" },
    { id: "p4", slug: "services", parent_id: null, title: "Services" },
    { id: "p5", slug: "massage", parent_id: "p4", title: "Massage Therapy" },
  ];

  it("constructs flat and parent-nested permalinks correctly", () => {
    const pagesById = new Map(samplePages.map((p) => [p.id, p]));
    expect(buildPagePermalink("p1", pagesById)).toBe("about");
    expect(buildPagePermalink("p2", pagesById)).toBe("about/team");
    expect(buildPagePermalink("p3", pagesById)).toBe("about/team/leadership");
    expect(buildPagePermalink("p5", pagesById)).toBe("services/massage");
  });

  it("computes all page permalinks in a single pass", () => {
    const permalinks = buildAllPagePermalinks(samplePages);
    expect(permalinks.get("p1")).toBe("about");
    expect(permalinks.get("p2")).toBe("about/team");
    expect(permalinks.get("p3")).toBe("about/team/leadership");
    expect(permalinks.get("p4")).toBe("services");
    expect(permalinks.get("p5")).toBe("services/massage");
  });

  it("resolves exact parent-nested path matches", () => {
    const res = resolvePageByPermalink("about/team/leadership", samplePages);
    expect(res).not.toBeNull();
    expect(res?.page.id).toBe("p3");
    expect(res?.isExactMatch).toBe(true);
    expect(res?.canonicalPermalink).toBe("about/team/leadership");
    expect(res?.breadcrumbs).toHaveLength(3);
    expect(res?.breadcrumbs[0].slug).toBe("about");
    expect(res?.breadcrumbs[1].slug).toBe("team");
    expect(res?.breadcrumbs[2].slug).toBe("leadership");
  });

  it("detects when a child page is requested via bare slug and supplies canonical permalink", () => {
    const res = resolvePageByPermalink("massage", samplePages);
    expect(res).not.toBeNull();
    expect(res?.page.id).toBe("p5");
    expect(res?.isExactMatch).toBe(false);
    expect(res?.canonicalPermalink).toBe("services/massage");
    expect(res?.breadcrumbs).toHaveLength(2);
    expect(res?.breadcrumbs[0].slug).toBe("services");
    expect(res?.breadcrumbs[1].slug).toBe("massage");
  });

  it("prevents infinite loops when a cyclic hierarchy is encountered", () => {
    const cyclicPages: PageHierarchyItem[] = [
      { id: "c1", slug: "node-a", parent_id: "c2" },
      { id: "c2", slug: "node-b", parent_id: "c1" },
    ];
    const permalinks = buildAllPagePermalinks(cyclicPages);
    expect(permalinks.size).toBe(2);
    // Should terminate gracefully without crashing
    expect(permalinks.get("c1")).toBeDefined();
  });
});

describe("Step 189: Honest 404 & editable 404 builder tree", () => {
  it("builds a valid default 404 tree conforming to the builder contract", () => {
    const tree = buildDefault404Tree("Aura Sanctuary");
    expect(tree.schema_version).toBe(1);
    expect(tree.seo.noIndex).toBe(true);
    expect(tree.seo.title).toContain("Page Not Found (404)");
    expect(tree.seo.title).toContain("Aura Sanctuary");

    const blocks = normalizeBuilderTree(tree);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks[0].type).toBe("hero");
    expect(blocks[0].props.title).toBe("Page Not Found");
  });
});

describe("Step 190: TenantPublicShell active states and navigation resolution", () => {
  const companySlug = "aurastudio";

  it("resolves various navigation target types correctly", () => {
    expect(
      resolveHref(
        { id: "1", label: "Home", targetType: "page", targetId: "home", position: 1 },
        companySlug,
      ),
    ).toBe("/u/aurastudio");
    expect(
      resolveHref(
        { id: "2", label: "About", targetType: "page", targetId: "about", position: 2 },
        companySlug,
      ),
    ).toBe("/u/aurastudio/about");
    expect(
      resolveHref({ id: "3", label: "Blog", targetType: "blog", position: 3 }, companySlug),
    ).toBe("/u/aurastudio/blog");
    expect(
      resolveHref({ id: "4", label: "Book", targetType: "book", position: 4 }, companySlug),
    ).toBe("/u/aurastudio/book");
    expect(
      resolveHref(
        { id: "5", label: "External", targetType: "url", href: "https://example.com", position: 5 },
        companySlug,
      ),
    ).toBe("https://example.com");
  });

  it("accurately computes active states for home and child routes without false positives", () => {
    // Home route
    expect(isPathActive("/u/aurastudio", "/u/aurastudio", companySlug)).toBe(true);
    expect(isPathActive("/u/aurastudio", "/u/aurastudio/", companySlug)).toBe(true);
    // Home link MUST NOT be active on sub-pages!
    expect(isPathActive("/u/aurastudio", "/u/aurastudio/about", companySlug)).toBe(false);
    expect(isPathActive("/u/aurastudio", "/u/aurastudio/services/massage", companySlug)).toBe(
      false,
    );

    // Exact sub-page
    expect(isPathActive("/u/aurastudio/about", "/u/aurastudio/about", companySlug)).toBe(true);
    expect(isPathActive("/u/aurastudio/about", "/u/aurastudio/services", companySlug)).toBe(false);

    // Parent item in hierarchy: active when on child page
    expect(
      isPathActive("/u/aurastudio/services", "/u/aurastudio/services/massage", companySlug),
    ).toBe(true);
    // Sibling item: not active
    expect(
      isPathActive("/u/aurastudio/services", "/u/aurastudio/services-overview", companySlug),
    ).toBe(false);

    // Blog
    expect(isPathActive("/u/aurastudio/blog", "/u/aurastudio/blog", companySlug)).toBe(true);
    expect(
      isPathActive("/u/aurastudio/blog", "/u/aurastudio/blog/how-to-meditate", companySlug),
    ).toBe(true);

    // Book
    expect(isPathActive("/u/aurastudio/book", "/u/aurastudio/book", companySlug)).toBe(true);
  });
});

describe("Step 190: Shell integration across all public tenant routes", () => {
  const publicTenantRoutes = [
    "src/routes/u.$slug.index.tsx",
    "src/routes/u.$slug.$pageSlug.tsx",
    "src/routes/u.$slug.$.tsx",
    "src/routes/u.$slug.blog.index.tsx",
    "src/routes/u.$slug.blog.$postSlug.tsx",
    "src/routes/u.$slug.book.tsx",
  ];

  it("every public tenant route imports and renders TenantPublicShell", () => {
    for (const routePath of publicTenantRoutes) {
      const content = readSource(routePath);
      expect(content).toContain("TenantPublicShell");
      expect(content).toContain("<TenantPublicShell");
    }
  });

  it("TenantPublicShell component provides accessible mobile navigation with keyboard handling", () => {
    const shellSrc = readSource("src/components/public/tenant-public-shell.tsx");
    // ARIA controls & expanded
    expect(shellSrc).toContain("aria-expanded={mobileOpen}");
    expect(shellSrc).toContain('aria-controls="mobile-nav"');
    expect(shellSrc).toContain('id="mobile-nav"');
    // Escape key handling
    expect(shellSrc).toContain('"Escape"');
    // Tab key focus trap
    expect(shellSrc).toContain('"Tab"');
    // Body scroll lock
    expect(shellSrc).toContain('document.body.style.overflow = "hidden"');
  });
});
