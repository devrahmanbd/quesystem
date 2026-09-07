import React from "react";
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import {
  resolveResponsiveStyle,
  getOverrideOrigin,
  setResponsiveOverride,
  clearResponsiveOverride,
  isElementVisibleOnDevice,
  updateElementVisibility,
  validateAnchor,
  validateLink,
  validateVideoUrl,
  DEVICE_CONFIGS,
} from "@/cms/builder/responsive-engine";
import {
  updateBlockAdvanced,
  updateBlockVisibility,
  updateBlockResponsiveStyle,
  clearBlockResponsiveOverride,
} from "@/cms/builder/tree-ops";
import { HeroProps, CTAProps, RichTextProps } from "@/cms/blocks/registry";
import type { BuilderTree, ResponsiveOverrides, StyledBlock } from "@/cms/blocks/builder-contract";
import { BUILDER_TREE_SCHEMA_VERSION } from "@/cms/blocks/builder-contract";
import { BlockRenderer, type TenantData } from "@/cms/renderer";

describe("Step 90: Widget content props & validation", () => {
  it("validateLink distinguishes internal, external, and rejects dangerous protocols", () => {
    // Internal paths
    expect(validateLink("/about").type).toBe("internal");
    expect(validateLink("#team").type).toBe("internal");
    expect(validateLink("contact").sanitized).toBe("/contact");

    // External valid URLs
    const ext = validateLink("https://qubickle.com/services");
    expect(ext.ok).toBe(true);
    expect(ext.type).toBe("external");

    // XSS / Malicious protocols (Step 99 guard)
    expect(validateLink("javascript:alert(1)").ok).toBe(false);
    expect(validateLink("JAVASCRIPT:alert(1)").ok).toBe(false);
    expect(validateLink("data:text/html;base64,...").ok).toBe(false);
    expect(validateLink("vbscript:msgbox(1)").ok).toBe(false);
  });

  it("validateVideoUrl identifies YouTube, Vimeo, and direct MP4 streams", () => {
    // YouTube
    const yt1 = validateVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(yt1.ok).toBe(true);
    expect(yt1.provider).toBe("youtube");
    expect(yt1.embedUrl).toContain("dQw4w9WgXcQ");

    const yt2 = validateVideoUrl("https://youtu.be/dQw4w9WgXcQ");
    expect(yt2.ok).toBe(true);
    expect(yt2.provider).toBe("youtube");

    // Vimeo
    const vimeo = validateVideoUrl("https://vimeo.com/76979871");
    expect(vimeo.ok).toBe(true);
    expect(vimeo.provider).toBe("vimeo");
    expect(vimeo.embedUrl).toContain("76979871");

    // Direct MP4
    const mp4 = validateVideoUrl("https://example.com/videos/demo.mp4");
    expect(mp4.ok).toBe(true);
    expect(mp4.provider).toBe("direct");

    // Invalid string
    const invalid = validateVideoUrl("not a valid video url");
    expect(invalid.ok).toBe(false);
  });

  it("validateAnchor sanitizes and checks CSS anchor strings", () => {
    expect(validateAnchor("#contact-us").sanitized).toBe("contact-us");
    expect(validateAnchor("section_1").sanitized).toBe("section_1");
    expect(validateAnchor("").ok).toBe(true);
  });

  it("HeroProps accepts headingLevel, linkTarget, imageAlt, and videoUrl", () => {
    const validHero = HeroProps.parse({
      title: "Main Title",
      headingLevel: "h1",
      linkTarget: "_blank",
      imageUrl: "https://example.com/img.jpg",
      imageAlt: "A scenic clinic view",
      videoUrl: "https://youtu.be/dQw4w9WgXcQ",
    });
    expect(validHero.headingLevel).toBe("h1");
    expect(validHero.linkTarget).toBe("_blank");
    expect(validHero.imageAlt).toBe("A scenic clinic view");
  });

  it("CTAProps accepts headingLevel and linkTarget", () => {
    const validCTA = CTAProps.parse({
      title: "Schedule Consultation",
      headingLevel: "h3",
      ctaLabel: "Book Now",
      ctaHref: "/book",
      linkTarget: "_self",
    });
    expect(validCTA.headingLevel).toBe("h3");
    expect(validCTA.ctaLabel).toBe("Book Now");
  });

  it("RichTextProps accepts body and format", () => {
    const validRich = RichTextProps.parse({
      body: "Welcome to QUE.",
      format: "markdown",
    });
    expect(validRich.format).toBe("markdown");
  });
});

describe("Step 91: Advanced settings & device visibility", () => {
  it("isElementVisibleOnDevice checks hideOnDesktop, hideOnTablet, hideOnMobile", () => {
    const hiddenOnMobile: ResponsiveOverrides = {
      visibility: { hideOnMobile: true },
    };
    expect(isElementVisibleOnDevice(hiddenOnMobile, "desktop")).toBe(true);
    expect(isElementVisibleOnDevice(hiddenOnMobile, "tablet")).toBe(true);
    expect(isElementVisibleOnDevice(hiddenOnMobile, "mobile")).toBe(false);

    const hiddenOnDesktop: ResponsiveOverrides = {
      visibility: { hideOnDesktop: true },
    };
    expect(isElementVisibleOnDevice(hiddenOnDesktop, "desktop")).toBe(false);
    expect(isElementVisibleOnDevice(hiddenOnDesktop, "tablet")).toBe(true);
    expect(isElementVisibleOnDevice(hiddenOnDesktop, "mobile")).toBe(true);
  });

  it("updateElementVisibility toggles visibility flags immutably", () => {
    const initial: ResponsiveOverrides = {};
    const updated = updateElementVisibility(initial, "mobile", true);
    expect(updated.visibility?.hideOnMobile).toBe(true);
    expect(initial.visibility).toBeUndefined(); // immutability
  });

  it("updateBlockAdvanced updates anchor, customClasses, and motionPreset", () => {
    const tree: BuilderTree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      root: [
        {
          id: "sec_1",
          template: "blank",
          columns: [
            {
              id: "col_1",
              width: 24,
              depth: 1,
              blocks: [{ id: "b1", type: "hero", props: { title: "Title" } }],
            },
          ],
        },
      ],
    };

    const res = updateBlockAdvanced(tree, "b1", {
      anchor: "hero-section",
      customClasses: ["card-glass", "text-glow"],
      motionPreset: "workspace-route-enter",
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const block = res.tree.root[0].columns[0].blocks[0] as StyledBlock;
    expect(block.anchor).toBe("hero-section");
    expect(block.customClasses).toEqual(["card-glass", "text-glow"]);
    expect(block.motionPreset).toBe("workspace-route-enter");
  });

  it("updateBlockVisibility toggles block visibility on a specific device breakpoint", () => {
    const tree: BuilderTree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      root: [
        {
          id: "sec_1",
          template: "blank",
          columns: [
            {
              id: "col_1",
              width: 24,
              depth: 1,
              blocks: [{ id: "b1", type: "hero", props: { title: "Title" } }],
            },
          ],
        },
      ],
    };

    const res = updateBlockVisibility(tree, "b1", "tablet", true);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const block = res.tree.root[0].columns[0].blocks[0] as StyledBlock;
    expect(block.responsive?.visibility?.hideOnTablet).toBe(true);
    expect(isElementVisibleOnDevice(block.responsive, "tablet")).toBe(false);
    expect(isElementVisibleOnDevice(block.responsive, "desktop")).toBe(true);
  });
});

describe("Steps 93 & 94: Responsive device preview & breakpoint inheritance cascade", () => {
  it("DEVICE_CONFIGS defines standard breakpoints for Desktop, Tablet, and Mobile", () => {
    expect(DEVICE_CONFIGS.desktop.maxWidthPx).toBeNull();
    expect(DEVICE_CONFIGS.tablet.maxWidthPx).toBe(1024);
    expect(DEVICE_CONFIGS.mobile.maxWidthPx).toBe(390);
  });

  it("resolveResponsiveStyle cascades Desktop -> Tablet -> Mobile", () => {
    const baseStyle = { fontSize: "24px", color: "#111111", padding: "16px" };
    const overrides: ResponsiveOverrides = {
      desktop: { color: "#222222" }, // overrides base color
      tablet: { fontSize: "20px" },    // overrides font size on tablet
      mobile: { padding: "8px" },      // overrides padding on mobile
    };

    // 1. Desktop: baseStyle + desktop overrides
    const desktopStyle = resolveResponsiveStyle(baseStyle, overrides, "desktop");
    expect(desktopStyle.fontSize).toBe("24px");
    expect(desktopStyle.color).toBe("#222222");
    expect(desktopStyle.padding).toBe("16px");

    // 2. Tablet: inherits Desktop, applies tablet override (fontSize -> 20px)
    const tabletStyle = resolveResponsiveStyle(baseStyle, overrides, "tablet");
    expect(tabletStyle.fontSize).toBe("20px");
    expect(tabletStyle.color).toBe("#222222"); // inherited from desktop
    expect(tabletStyle.padding).toBe("16px");  // inherited from desktop

    // 3. Mobile: inherits Tablet (which inherited Desktop), applies mobile override (padding -> 8px)
    const mobileStyle = resolveResponsiveStyle(baseStyle, overrides, "mobile");
    expect(mobileStyle.fontSize).toBe("20px"); // inherited from tablet!
    expect(mobileStyle.color).toBe("#222222"); // inherited from desktop!
    expect(mobileStyle.padding).toBe("8px");   // local mobile override
  });

  it("getOverrideOrigin accurately traces where a style value comes from", () => {
    const overrides: ResponsiveOverrides = {
      desktop: { color: "blue" },
      tablet: { fontSize: "18px" },
      mobile: { padding: "4px" },
    };

    // On Desktop
    expect(getOverrideOrigin("color", overrides, "desktop")).toBe("local");
    expect(getOverrideOrigin("fontSize", overrides, "desktop")).toBe("default");

    // On Tablet
    expect(getOverrideOrigin("fontSize", overrides, "tablet")).toBe("local");
    expect(getOverrideOrigin("color", overrides, "tablet")).toBe("inherited-desktop");

    // On Mobile
    expect(getOverrideOrigin("padding", overrides, "mobile")).toBe("local");
    expect(getOverrideOrigin("fontSize", overrides, "mobile")).toBe("inherited-tablet");
    expect(getOverrideOrigin("color", overrides, "mobile")).toBe("inherited-desktop");
    expect(getOverrideOrigin("lineHeight", overrides, "mobile")).toBe("default");
  });

  it("clearResponsiveOverride reverts mobile to tablet/desktop value", () => {
    const overrides: ResponsiveOverrides = {
      tablet: { fontSize: "18px" },
      mobile: { fontSize: "14px" },
    };

    expect(resolveResponsiveStyle({}, overrides, "mobile").fontSize).toBe("14px");

    const cleared = clearResponsiveOverride(overrides, "mobile", "fontSize");
    expect(cleared.mobile?.fontSize).toBeUndefined();

    // Now mobile inherits tablet value!
    expect(resolveResponsiveStyle({}, cleared, "mobile").fontSize).toBe("18px");
  });

  it("updateBlockResponsiveStyle and clearBlockResponsiveOverride tree ops work immutably", () => {
    const tree: BuilderTree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      root: [
        {
          id: "sec_1",
          template: "blank",
          columns: [
            {
              id: "col_1",
              width: 24,
              depth: 1,
              blocks: [{ id: "b1", type: "hero", props: { title: "Title" } }],
            },
          ],
        },
      ],
    };

    const resSet = updateBlockResponsiveStyle(tree, "b1", "mobile", "fontSize", "14px");
    expect(resSet.ok).toBe(true);
    if (!resSet.ok) return;

    const blockAfterSet = resSet.tree.root[0].columns[0].blocks[0] as StyledBlock;
    expect(blockAfterSet.responsive?.mobile?.fontSize).toBe("14px");

    const resClear = clearBlockResponsiveOverride(resSet.tree, "b1", "mobile", "fontSize");
    expect(resClear.ok).toBe(true);
    if (!resClear.ok) return;

    const blockAfterClear = resClear.tree.root[0].columns[0].blocks[0] as StyledBlock;
    expect(blockAfterClear.responsive?.mobile?.fontSize).toBeUndefined();
  });
});

describe("Step 95: SSR-safe deterministic builder & renderer load", () => {
  const tenant: TenantData = {
    company: { id: "c1", name: "Acme Clinic", slug: "acme", accent_color: "#6fd8ff" },
    services: [],
    staff: [],
    gallery: [],
  };

  it("BlockRenderer renders deterministically to static HTML without throwing or window access", () => {
    const blocks: StyledBlock[] = [
      {
        id: "hero_1",
        type: "hero",
        props: {
          title: "Premium Aesthetics",
          eyebrow: "Welcome",
          headingLevel: "h1",
          ctaLabel: "Book Now",
          ctaHref: "/book",
        },
        anchor: "intro",
      },
      {
        id: "rich_1",
        type: "richText",
        props: { body: "Clinical excellence meets bespoke comfort." },
      },
      {
        id: "cta_1",
        type: "cta",
        props: {
          title: "Ready to start?",
          headingLevel: "h2",
          ctaLabel: "Schedule Visit",
          ctaHref: "/book",
        },
      },
    ];

    const html = renderToString(React.createElement(BlockRenderer, { blocks, tenant }));
    expect(html).toContain("Premium Aesthetics");
    expect(html).toContain("Clinical excellence meets bespoke comfort.");
    expect(html).toContain("Ready to start?");
    expect(html).toContain("Book Now");
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(100);
  });

  it("Multiple SSR renders produce byte-identical markup (no hydration drift)", () => {
    const blocks: StyledBlock[] = [
      {
        id: "hero_1",
        type: "hero",
        props: { title: "Deterministic Render", eyebrow: "Step 95" },
      },
    ];

    const html1 = renderToString(React.createElement(BlockRenderer, { blocks, tenant }));
    const html2 = renderToString(React.createElement(BlockRenderer, { blocks, tenant }));
    expect(html1).toBe(html2);
  });
});
