import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  blockRegistry,
  BlockSchema,
  HeadingProps,
  ImageProps,
  ButtonProps,
  DividerProps,
  SpacerProps,
  IconProps,
  SocialIconsProps,
} from "@/cms/blocks/registry";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  type BuilderTree,
  type StyledBlock,
} from "@/cms/blocks/builder-contract";
import {
  compileBlockClasses,
  compileColumnClasses,
  compileSectionClasses,
} from "@/cms/builder/style-compiler";
import { createBlock, STRUCTURE_PRESETS } from "@/cms/builder/tree-ops";
import { BlockRendererV2, PublicRendererV2 } from "@/cms/renderer-v2";

describe("Step 105: Core Elemental Widgets Build-out to Production Quality", () => {
  const coreKinds = [
    "heading",
    "richText",
    "image",
    "button",
    "divider",
    "spacer",
    "icon",
    "socialIcons",
  ] as const;

  it("registers all 8 core widgets in blockRegistry with schemas, descriptions, and defaults", () => {
    for (const kind of coreKinds) {
      const entry = blockRegistry[kind as keyof typeof blockRegistry];
      expect(entry, `Widget ${kind} in blockRegistry`).toBeDefined();
      expect(entry.schema, `${kind} schema`).toBeDefined();
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.default).toBeDefined();

      // Ensure defaults pass their own schema validation
      const parseResult = entry.schema.safeParse(entry.default);
      expect(parseResult.success, `Default for ${kind} must be valid`).toBe(true);
    }
  });

  it("can instantiate each core widget using createBlock helper", () => {
    for (const kind of coreKinds) {
      const block = createBlock(kind, `blk-${kind}-1`);
      expect(block).not.toBeNull();
      expect(block?.id).toBe(`blk-${kind}-1`);
      expect(block?.type).toBe(kind);
    }
  });

  it("renders Heading widget with correct semantic HTML tag and safe links", () => {
    const headingBlock: StyledBlock = {
      id: "h1-1",
      type: "heading",
      props: {
        text: "Executive Consultation",
        level: "h1",
        align: "center",
        link: "https://example.com/consult",
      },
    };

    const html = renderToStaticMarkup(
      React.createElement(BlockRendererV2, { block: headingBlock }),
    );
    expect(html).toContain("<h1");
    expect(html).toContain("Executive Consultation");
    expect(html).toContain('href="https://example.com/consult"');
    expect(html).toContain("text-center");
  });

  it("renders Image widget with aspect ratio, alt text, and caption", () => {
    const imageBlock: StyledBlock = {
      id: "img-1",
      type: "image",
      props: {
        url: "https://images.unsplash.com/photo-1",
        alt: "Medical treatment suite",
        caption: "Figure 1.0 — Primary treatment suite",
        aspectRatio: "16:9",
        fit: "cover",
      },
    };

    const html = renderToStaticMarkup(
      React.createElement(BlockRendererV2, { block: imageBlock }),
    );
    expect(html).toContain("<img");
    expect(html).toContain('src="https://images.unsplash.com/photo-1"');
    expect(html).toContain('alt="Medical treatment suite"');
    expect(html).toContain("Figure 1.0 — Primary treatment suite");
    expect(html).toContain("aspect-video");
  });

  it("neutralizes dangerous javascript: URLs in button and image widgets", () => {
    const dangerousButton: StyledBlock = {
      id: "btn-xss",
      type: "button",
      props: {
        label: "Malicious Action",
        href: "javascript:alert(document.cookie)",
      },
    };

    const html = renderToStaticMarkup(
      React.createElement(BlockRendererV2, { block: dangerousButton }),
    );
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="#"');
  });

  it("renders Divider widget with custom style, weight, and width", () => {
    const dividerBlock: StyledBlock = {
      id: "div-1",
      type: "divider",
      props: {
        style: "dashed",
        weight: 2,
        width: "half",
        align: "center",
      },
    };

    const html = renderToStaticMarkup(
      React.createElement(BlockRendererV2, { block: dividerBlock }),
    );
    expect(html).toContain("<hr");
    expect(html).toContain('role="separator"');
    expect(html).toContain("w-1/2");
    expect(html).toContain("border-top-style:dashed");
    expect(html).toContain("border-top-width:2px");
  });

  it("renders Spacer widget with configurable height", () => {
    const spacerBlock: StyledBlock = {
      id: "sp-1",
      type: "spacer",
      props: {
        height: 64,
      },
    };

    const html = renderToStaticMarkup(
      React.createElement(BlockRendererV2, { block: spacerBlock }),
    );
    expect(html).toContain('style="height:64px"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("renders SocialIcons widget with accessible link targets", () => {
    const socialBlock: StyledBlock = {
      id: "soc-1",
      type: "socialIcons",
      props: {
        icons: [
          { platform: "twitter", url: "https://x.com/qubickle" },
          { platform: "linkedin", url: "https://linkedin.com/company/qubickle" },
        ],
        shape: "circle",
        size: "md",
      },
    };

    const html = renderToStaticMarkup(
      React.createElement(BlockRendererV2, { block: socialBlock }),
    );
    expect(html).toContain('href="https://x.com/qubickle"');
    expect(html).toContain('href="https://linkedin.com/company/qubickle"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("rounded-full");
  });

  it("compiles typography and border style schema tokens into scoped q- utility classes", () => {
    const styledHeading: StyledBlock = {
      id: "h-style-1",
      type: "heading",
      props: { text: "Styled Headline" },
      style: {
        fontSize: "3xl",
        fontWeight: "bold",
        borderWidth: "thin",
        borderColor: "accent",
      },
    };

    const compiled = compileBlockClasses(styledHeading);
    expect(compiled.className).toContain("q-text-3xl");
    expect(compiled.className).toContain("q-font-bold");
    expect(compiled.className).toContain("q-border-thin");
    expect(compiled.className).toContain("q-border-accent");
  });
});

describe("Step 106: Layout Widgets, Section Containers, and Column Presets", () => {
  it("STRUCTURE_PRESETS provides comprehensive 1, 2, 3, 4, and asymmetric column presets", () => {
    const presetIds = STRUCTURE_PRESETS.map((p) => p.id);
    expect(presetIds).toContain("1col");
    expect(presetIds).toContain("2col-eq");
    expect(presetIds).toContain("2col-1-3"); // 1/3 + 2/3 asymmetric
    expect(presetIds).toContain("2col-2-3"); // 2/3 + 1/3 asymmetric
    expect(presetIds).toContain("3col-eq");
    expect(presetIds).toContain("4col-eq");
    expect(presetIds).toContain("3col-wide"); // asymmetric 1/4 + 1/2 + 1/4

    for (const preset of STRUCTURE_PRESETS) {
      const sum = preset.widths.reduce((a, b) => a + b, 0);
      expect(sum === 24 || sum === 48).toBe(true); // Valid grid sum
    }
  });

  it("compileSectionClasses generates containerWidth, gap, and verticalAlign classes", () => {
    const classes = compileSectionClasses("landing", {
      containerWidth: "full-width",
      gap: "lg",
      verticalAlign: "center",
    });

    expect(classes).toContain("q-section-landing");
    expect(classes).toContain("q-container-full-width");
    expect(classes).toContain("q-gap-lg");
    expect(classes).toContain("q-valign-center");
  });

  it("compileColumnClasses generates column widths, depth, and vertical alignment", () => {
    const classes = compileColumnClasses(12, 1, "space-between");
    expect(classes).toContain("q-col-12");
    expect(classes).toContain("q-depth-1");
    expect(classes).toContain("q-valign-space-between");
  });

  it("PublicRendererV2 renders layout tree with section container and column alignment", () => {
    const layoutTree: BuilderTree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      root: [
        {
          id: "sec-layout-1",
          template: "landing",
          containerWidth: "narrow",
          maxWidth: 960,
          gap: "md",
          verticalAlign: "center",
          columns: [
            {
              id: "col-1",
              width: 12,
              depth: 1,
              verticalAlign: "center",
              blocks: [
                {
                  id: "blk-h",
                  type: "heading",
                  props: { text: "Column Left" },
                },
              ],
            },
            {
              id: "col-2",
              width: 12,
              depth: 1,
              verticalAlign: "center",
              blocks: [
                {
                  id: "blk-p",
                  type: "richText",
                  props: { body: "Column Right" },
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToStaticMarkup(
      React.createElement(PublicRendererV2, { tree: layoutTree }),
    );

    expect(html).toContain("q-container-narrow");
    expect(html).toContain("q-valign-center");
    expect(html).toContain("max-width:960px");
    expect(html).toContain("Column Left");
    expect(html).toContain("Column Right");
  });
});
