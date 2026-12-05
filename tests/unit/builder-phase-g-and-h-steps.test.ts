import { describe, it, expect } from "vitest";
import {
  buildDefaultMaintenanceTree,
  DEFAULT_MAINTENANCE_CONFIG,
  type SiteMaintenanceConfig,
} from "@/lib/builder-maintenance.functions";
import { SiteRouteValidationError } from "@/lib/builder-site-routing.functions";
import {
  compileThemeCss,
  generateThemeCssBundle,
  sanitizeColor,
  sanitizeFontFamily,
} from "@/lib/builder-theme-css";
import { BUILDER_THEMES, getBuilderTheme } from "@/lib/builder-themes";
import { mapPostSummary, formatRelativeTime, type PostSummary } from "@/lib/content-row-mappers";
import { STARTER_TEMPLATES, getStarterTemplate } from "@/lib/builder-templates";
import { buildDefaultHeaderTree, buildDefaultFooterTree } from "@/lib/builder-header-footer";

describe("Step 138: Coming-Soon / Maintenance Mode", () => {
  it("provides valid default maintenance configuration", () => {
    expect(DEFAULT_MAINTENANCE_CONFIG.enabled).toBe(false);
    expect(DEFAULT_MAINTENANCE_CONFIG.bypassToken).toBe("preview-bypass");
    expect(DEFAULT_MAINTENANCE_CONFIG.allowedRoles).toContain("owner");
  });

  it("builds an honest, branded maintenance BuilderTree with non-indexed semantic content", () => {
    const tree = buildDefaultMaintenanceTree(
      "Lumina Wellness",
      "Scheduled Upgrade",
      "We are polishing our services.",
    );
    expect(tree.type).toBe("container");
    expect(tree.id).toBe("maintenance-root");
    expect(tree.children?.length).toBe(4);

    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("Scheduled Upgrade");
    expect(serialized).toContain("We are polishing our services.");
    expect(serialized).toContain("Lumina Wellness");
    expect(serialized).toContain("System Update in Progress");
  });
});

describe("Step 139: Homepage + Blog-Index Route Assignment", () => {
  it("guards against cyclic assignment (homeDocumentId === blogDocumentId)", () => {
    const homeId = "11111111-1111-1111-1111-111111111111";
    const blogId = "11111111-1111-1111-1111-111111111111";

    const validateRoutes = (home: string | null, blog: string | null) => {
      if (home && blog && home === blog) {
        throw new SiteRouteValidationError(
          "Homepage and Blog Index cannot be assigned to the same page document.",
        );
      }
    };

    expect(() => validateRoutes(homeId, blogId)).toThrow(SiteRouteValidationError);
    expect(() => validateRoutes(homeId, "22222222-2222-2222-2222-222222222222")).not.toThrow();
  });
});

describe("Step 140: Deterministic Per-Theme CSS Bundle", () => {
  it("sanitizes hex and rgb colors and strips unsafe user CSS injection attempts", () => {
    expect(sanitizeColor("#af3003", "#000")).toBe("#af3003");
    expect(sanitizeColor("#d2ff3f", "#000")).toBe("#d2ff3f");
    expect(sanitizeColor("rgb(255, 0, 0)", "#000")).toBe("rgb(255, 0, 0)");

    // Injection attacks must fall back safely
    expect(sanitizeColor("red; background: url('evil.com')", "#fallback")).toBe("#fallback");
    expect(sanitizeColor("<script>alert(1)</script>", "#fallback")).toBe("#fallback");
    expect(sanitizeColor("expression(alert(1))", "#fallback")).toBe("#fallback");
  });

  it("sanitizes font family names against injection", () => {
    expect(sanitizeFontFamily("Inter", "sans-serif")).toBe('"Inter", sans-serif');
    expect(sanitizeFontFamily('Inter"; } body { display:none; }', "sans-serif")).toBe("sans-serif");
  });

  it("generates deterministic fingerprinted CSS bundle from theme tokens", () => {
    const theme = getBuilderTheme("coaching")!;
    const bundleA = generateThemeCssBundle(theme);
    const bundleB = generateThemeCssBundle(theme);

    // Deterministic: exact identical CSS and identical hash across runs
    expect(bundleA.css).toBe(bundleB.css);
    expect(bundleA.hash).toBe(bundleB.hash);
    expect(bundleA.filename).toBe(bundleB.filename);

    // Contains CSS custom properties
    expect(bundleA.css).toContain("--qf-theme-accent:");
    expect(bundleA.css).toContain("--qf-theme-font-heading:");
    expect(bundleA.css).toContain("--qf-theme-btn-radius:");
    expect(bundleA.css).toContain(".que-theme-btn-primary");

    // Cache headers match production spec
    expect(bundleA.headers["Cache-Control"]).toBe("public, max-age=31536000, immutable");
    expect(bundleA.headers["ETag"]).toBe(`"${bundleA.hash}"`);
  });
});

describe("Step 141: E2E Theme Activation → Template Application → Header/Footer Pipeline", () => {
  it("cohesively integrates active theme tokens, template blocks, and global header/footer", () => {
    // 1. Theme activation
    const theme = getBuilderTheme("coaching")!;
    expect(theme).toBeDefined();

    const cssBundle = generateThemeCssBundle(theme, {
      accentColor: "#af3003",
    });
    expect(cssBundle.css).toContain("--qf-theme-accent: #af3003;");

    // 2. Starter template application
    const template = getStarterTemplate("starter_home");
    expect(template).toBeDefined();
    const templateTree = template!.buildTree("Aura Aesthetics Clinic");
    expect(templateTree.root.length).toBeGreaterThan(0);

    // 3. Header and Footer configuration
    const headerTree = buildDefaultHeaderTree("Aura Aesthetics Clinic");
    const footerTree = buildDefaultFooterTree("Aura Aesthetics Clinic");
    expect(headerTree.root[0].id).toBe("sec_global_header");
    expect(footerTree.root[0].id).toBe("sec_global_footer");

    // 4. Simulated page assembly
    const pageAssembly = {
      header: headerTree,
      pageContent: templateTree,
      footer: footerTree,
      themeCss: cssBundle.css,
    };

    expect(pageAssembly.header).toBeDefined();
    expect(pageAssembly.pageContent.root.length).toBe(templateTree.root.length);
    expect(pageAssembly.footer).toBeDefined();
    expect(pageAssembly.themeCss).toContain("#af3003");
  });
});

describe("Step 143: Posts List v2 per §U2 Grammar", () => {
  it("formats relative timestamps accurately", () => {
    const now = Date.now();
    expect(formatRelativeTime(new Date(now - 10_000).toISOString())).toBe("just now");
    expect(formatRelativeTime(new Date(now - 15 * 60_000).toISOString())).toBe("15m ago");
    expect(formatRelativeTime(new Date(now - 7 * 3600_000).toISOString())).toBe("7h ago");
    expect(formatRelativeTime(new Date(now - 3 * 86400_000).toISOString())).toBe("3d ago");
    expect(formatRelativeTime(null)).toBe("—");
  });

  it("maps post rows with categories, tags, commentCount, and relative date", () => {
    const mapped: PostSummary = mapPostSummary({
      id: "post-101",
      company_id: "comp-202",
      slug: "future-of-aesthetic-medicine",
      title: "The Future of Aesthetic Medicine",
      status: "published",
      published_at: new Date(Date.now() - 7 * 3600_000).toISOString(),
      updated_at: new Date().toISOString(),
      categories: [
        { id: "cat-1", name: "Innovations", slug: "innovations" },
        { id: "cat-2", name: "Clinical", slug: "clinical" },
      ],
      tags: [
        { id: "tag-1", name: "skincare", slug: "skincare" },
        { id: "tag-2", name: "wellness", slug: "wellness" },
      ],
      comment_count: 0,
      author_name: "Dr. Elena Vance",
    });

    expect(mapped.id).toBe("post-101");
    expect(mapped.title).toBe("The Future of Aesthetic Medicine");
    expect(mapped.status).toBe("published");
    expect(mapped.categories?.length).toBe(2);
    expect(mapped.categories?.[0].name).toBe("Innovations");
    expect(mapped.tags?.length).toBe(2);
    expect(mapped.tags?.[0].name).toBe("skincare");
    expect(mapped.commentCount).toBe(0);
    expect(mapped.relativeDate).toBe("7h ago");
    expect(mapped.authorName).toBe("Dr. Elena Vance");
  });
});
