import { describe, it, expect } from "vitest";
import {
  buildDefaultHeaderTree,
  buildDefaultFooterTree,
  HeaderConfigSchema,
  FooterConfigSchema,
} from "@/lib/builder-header-footer";
import { BuilderTreeSchema } from "@/cms/blocks/builder-contract";
import { mapNavMenu, mapNavMenuItem } from "@/lib/content-row-mappers";
import { BUILDER_THEMES, getBuilderTheme } from "@/lib/builder-themes";
import { buildFaviconChain, resolveSocialShareImage } from "@/lib/builder-site-identity";
import { buildDefault404Tree } from "@/lib/builder-404";
import { ASSET_POLICY_VERSION } from "@/lib/asset-policy";

describe("Step 132: Header & Footer Builder Documents", () => {
  it("generates valid default header BuilderTree adhering to contract", () => {
    const headerTree = buildDefaultHeaderTree("Radiance Aesthetics");
    const parsed = BuilderTreeSchema.safeParse(headerTree);
    expect(parsed.success).toBe(true);
    expect(headerTree.root.length).toBe(1);
    expect(headerTree.root[0].id).toBe("sec_global_header");
    expect(JSON.stringify(headerTree)).toContain("Radiance Aesthetics");
  });

  it("generates valid default footer BuilderTree adhering to contract", () => {
    const footerTree = buildDefaultFooterTree("Radiance Aesthetics");
    const parsed = BuilderTreeSchema.safeParse(footerTree);
    expect(parsed.success).toBe(true);
    expect(footerTree.root.length).toBe(1);
    expect(footerTree.root[0].id).toBe("sec_global_footer");
    expect(JSON.stringify(footerTree)).toContain("Radiance Aesthetics");
    expect(JSON.stringify(footerTree)).toContain("Powered by Que");
  });

  it("validates header and footer configuration schemas", () => {
    const header = HeaderConfigSchema.parse({
      logoText: "Aura Clinic",
      sticky: true,
      ctaLabel: "Book Now",
    });
    expect(header.sticky).toBe(true);
    expect(header.menuSlug).toBe("main");

    const footer = FooterConfigSchema.parse({
      companyName: "Aura Clinic",
      columns: [
        {
          title: "Quick Links",
          links: [{ label: "Services", href: "/services" }],
        },
      ],
    });
    expect(footer.columns.length).toBe(1);
  });
});

describe("Step 133: Nav-Menu Data Mappers & Hierarchies", () => {
  it("maps nav_menus rows safely", () => {
    const mapped = mapNavMenu({
      id: "11111111-1111-1111-1111-111111111111",
      company_id: "22222222-2222-2222-2222-222222222222",
      name: "Primary Header",
      slug: "primary-header",
    });
    expect(mapped.name).toBe("Primary Header");
    expect(mapped.slug).toBe("primary-header");
  });

  it("maps nav_menu_items rows safely with nesting and target type", () => {
    const mapped = mapNavMenuItem({
      id: "33333333-3333-3333-3333-333333333333",
      menu_id: "11111111-1111-1111-1111-111111111111",
      label: "Facial Treatments",
      target_type: "page",
      target_id: "44444444-4444-4444-4444-444444444444",
      parent_id: "55555555-5555-5555-5555-555555555555",
      position: 2,
    });
    expect(mapped.label).toBe("Facial Treatments");
    expect(mapped.targetType).toBe("page");
    expect(mapped.parentId).toBe("55555555-5555-5555-5555-555555555555");
    expect(mapped.position).toBe(2);
  });
});

describe("Step 134 & 135: Theme Manager & Brand Sync", () => {
  it("provides versioned themes with design tokens", () => {
    expect(BUILDER_THEMES.length).toBeGreaterThanOrEqual(3);
    for (const theme of BUILDER_THEMES) {
      expect(theme.version).toBeGreaterThanOrEqual(1);
      expect(theme.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.globalStyles).toBeDefined();
    }
  });

  it("retrieves theme by key", () => {
    const coaching = getBuilderTheme("coaching");
    expect(coaching).toBeDefined();
    expect(coaching?.name).toBe("Momentum Coaching");
  });
});

describe("Step 136: Site Identity Defaults per ASSET_POLICY_VERSION 2.3.0", () => {
  it("generates full favicon chain including dark-mode-aware SVGs and PNGs", () => {
    expect(ASSET_POLICY_VERSION).toBe("2.3.0");
    const chain = buildFaviconChain();
    expect(chain.length).toBe(4);

    const svgIcon = chain.find((l) => l.type === "image/svg+xml");
    expect(svgIcon?.href).toBe("/favicon.svg");

    const lightPng = chain.find((l) => l.media?.includes("light"));
    expect(lightPng?.href).toBe("/favicon-32.png");

    const darkPng = chain.find((l) => l.media?.includes("dark"));
    expect(darkPng?.href).toBe("/favicon-32-dark.png");

    const appleIcon = chain.find((l) => l.rel === "apple-touch-icon");
    expect(appleIcon?.href).toBe("/apple-touch-icon.png");
  });

  it("respects custom tenant favicon override when provided", () => {
    const custom = buildFaviconChain("https://cdn.example.com/custom-favicon.ico");
    expect(custom.length).toBe(2);
    expect(custom[0].href).toBe("https://cdn.example.com/custom-favicon.ico");
  });

  it("resolves absolute social share OG image with origin fallback", () => {
    const absolute = resolveSocialShareImage(
      "/uploads/banner.jpg",
      null,
      "https://clinic.qubickle.com",
    );
    expect(absolute).toBe("https://clinic.qubickle.com/uploads/banner.jpg");

    const defaultFallback = resolveSocialShareImage(null, null, "https://clinic.qubickle.com");
    expect(defaultFallback).toBe("https://clinic.qubickle.com/og-que.png");
  });
});

describe("Step 137: Editable 404 Page Builder Document", () => {
  it("generates valid fallback 404 BuilderTree conforming to schema", () => {
    const tree = buildDefault404Tree("Aura Sanctuary");
    const parsed = BuilderTreeSchema.safeParse(tree);
    expect(parsed.success).toBe(true);
    expect(tree.seo?.noIndex).toBe(true);
    expect(tree.seo?.title).toContain("404");
    expect(JSON.stringify(tree)).toContain("Page Not Found");
  });
});
