import { describe, it, expect } from "vitest";
import {
  getOverrideOrigin,
  resolveResponsiveStyle,
  type DeviceMode,
} from "@/cms/builder/responsive-engine";
import { clearBlockResponsiveOverride } from "@/cms/builder/tree-ops";
import type { BuilderTree, StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 119: Responsive Controls UI & Inheritance Indicators", () => {
  describe("Inheritance Origin Tracking (getOverrideOrigin)", () => {
    it("identifies desktop styles as base definitions", () => {
      const responsive = {
        desktop: { padding: "xl", bg: "bg" },
        tablet: { padding: "md" },
        mobile: {},
      };

      expect(getOverrideOrigin("padding", responsive, "desktop")).toBe("local");
      expect(getOverrideOrigin("bg", responsive, "desktop")).toBe("local");
    });

    it("identifies tablet local overrides and inherited desktop values", () => {
      const responsive = {
        desktop: { padding: "xl", bg: "bg" },
        tablet: { padding: "md" },
      };

      expect(getOverrideOrigin("padding", responsive, "tablet")).toBe("local");
      expect(getOverrideOrigin("bg", responsive, "tablet")).toBe("inherited-desktop");
    });

    it("identifies mobile local overrides, inherited-tablet, and inherited-desktop values", () => {
      const responsive = {
        desktop: { padding: "xl", bg: "bg", color: "fg" },
        tablet: { padding: "md" },
        mobile: { bg: "bg-muted" },
      };

      // Local on mobile
      expect(getOverrideOrigin("bg", responsive, "mobile")).toBe("local");
      // Inherited from tablet
      expect(getOverrideOrigin("padding", responsive, "mobile")).toBe("inherited-tablet");
      // Inherited from desktop
      expect(getOverrideOrigin("color", responsive, "mobile")).toBe("inherited-desktop");
    });
  });

  describe("Responsive Style Cascading", () => {
    it("cascades values accurately across all 3 breakpoints", () => {
      const baseStyle = { fontSize: "4xl", textAlign: "left", padding: "2xl" };
      const responsive = {
        tablet: { fontSize: "2xl" },
        mobile: { textAlign: "center" },
      };

      const desktopStyle = resolveResponsiveStyle(baseStyle, responsive, "desktop");
      expect(desktopStyle.fontSize).toBe("4xl");
      expect(desktopStyle.textAlign).toBe("left");
      expect(desktopStyle.padding).toBe("2xl");

      const tabletStyle = resolveResponsiveStyle(baseStyle, responsive, "tablet");
      expect(tabletStyle.fontSize).toBe("2xl"); // overridden
      expect(tabletStyle.textAlign).toBe("left"); // inherited
      expect(tabletStyle.padding).toBe("2xl"); // inherited

      const mobileStyle = resolveResponsiveStyle(baseStyle, responsive, "mobile");
      expect(mobileStyle.fontSize).toBe("2xl"); // inherited from tablet
      expect(mobileStyle.textAlign).toBe("center"); // overridden on mobile
      expect(mobileStyle.padding).toBe("2xl"); // inherited from desktop
    });
  });

  describe("Clear Responsive Override Affordance", () => {
    it("clears a local override and immediately restores inherited cascade", () => {
      const tree: BuilderTree = {
        schema_version: 1,
        root: [
          {
            id: "sec-1",
            template: "landing",
            columns: [
              {
                id: "col-1",
                width: 24,
                depth: 1,
                blocks: [
                  {
                    id: "blk-cta-1",
                    type: "cta",
                    props: { title: "Join Today" },
                    style: { padding: "2xl", bg: "accent" },
                    responsive: {
                      tablet: { padding: "lg" },
                      mobile: { padding: "sm", bg: "bg-muted" },
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      // Clear mobile padding override
      const result = clearBlockResponsiveOverride(tree, "blk-cta-1", "mobile", "padding");
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const updatedTree = result.tree;
      const block = updatedTree.root[0].columns[0].blocks[0];

      // Mobile padding override is gone
      expect(block.responsive?.mobile?.padding).toBeUndefined();
      // Mobile bg override remains intact
      expect(block.responsive?.mobile?.bg).toBe("bg-muted");

      // Resolving mobile now inherits tablet's "lg" instead of "sm"
      const resolvedMobile = resolveResponsiveStyle(block.style, block.responsive, "mobile");
      expect(resolvedMobile.padding).toBe("lg");
      expect(resolvedMobile.bg).toBe("bg-muted");
    });
  });
});
