import { describe, it, expect } from "vitest";
import {
  BUILDER_THEMES,
  getBuilderTheme,
  applyThemeTokensToTree,
  instantiateThemeTree,
} from "@/lib/builder-themes";
import { BuilderTreeSchema, type BuilderTree } from "@/cms/blocks/builder-contract";
import type { Block } from "@/cms/blocks/registry";

describe("Step 117: Theme Presets v2 & §U5 Card Grammar", () => {
  describe("Theme Registry & Versioned Asset Contract", () => {
    it("provides versioned themes conforming to §U5 card grammar", () => {
      expect(BUILDER_THEMES.length).toBeGreaterThanOrEqual(3);

      for (const theme of BUILDER_THEMES) {
        expect(theme.key).toBeDefined();
        expect(theme.name).toBeDefined();
        expect(theme.industry).toBeDefined();
        expect(theme.tagline).toBeDefined();
        expect(theme.description).toBeDefined();
        expect(theme.version).toBeGreaterThanOrEqual(1);
        expect(["free", "pro"]).toContain(theme.tier);
        expect(theme.previewGradient).toBeDefined();
        expect(theme.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(theme.globalStyles).toBeDefined();
      }
    });

    it("retrieves theme by key", () => {
      const coaching = getBuilderTheme("coaching");
      expect(coaching).toBeDefined();
      expect(coaching?.name).toBe("Momentum Coaching");
      expect(coaching?.globalStyles.typography?.headingRole).toBe("display");

      const unknown = getBuilderTheme("non-existent-theme-xyz");
      expect(unknown).toBeUndefined();
    });
  });

  describe("Canonical BuilderTree Generation", () => {
    it("builds valid trees that strictly satisfy BuilderTreeSchema", () => {
      for (const theme of BUILDER_THEMES) {
        const tree = theme.buildTree("Test Company");
        const parsed = BuilderTreeSchema.parse(tree);

        expect(parsed.schema_version).toBe(1);
        expect(parsed.root.length).toBeGreaterThanOrEqual(1);
        expect(parsed.globalStyles).toBeDefined();

        // Verify all sections and columns have valid blocks
        for (const section of parsed.root) {
          expect(section.columns.length).toBeGreaterThanOrEqual(1);
          for (const col of section.columns) {
            expect(col.blocks.length).toBeGreaterThanOrEqual(1);
            for (const blk of col.blocks) {
              expect(blk.id).toBeDefined();
              expect(blk.type).toBeDefined();
            }
          }
        }
      }
    });
  });

  describe("Non-Destructive Token Mapping (applyThemeTokensToTree)", () => {
    it("applies theme globalStyles across a site without corrupting existing blocks or content", () => {
      const existingTree: BuilderTree = {
        schema_version: 1,
        globalStyles: {
          typography: {
            headingRole: "mono",
            headingColor: "coral",
            bodyRole: "mono",
            bodyColor: "subtle",
          },
          buttons: { bg: "coral", fg: "ink", radius: "sm", fontWeight: "bold" },
          layout: { containerWidth: "narrow", sectionGap: "xs" },
        },
        root: [
          {
            id: "sec-user-custom",
            template: "landing",
            columns: [
              {
                id: "col-user",
                width: 24,
                depth: 1,
                blocks: [
                  {
                    id: "blk-user-1",
                    type: "richText",
                    props: { body: "My customized irreplaceable article content." },
                    customClasses: ["special-article-wrap"],
                  },
                ],
              },
            ],
          },
        ],
      };

      const medspaTheme = getBuilderTheme("medspa")!;
      const updatedTree = applyThemeTokensToTree(existingTree, medspaTheme);

      // Global styles are mapped to theme
      expect(updatedTree.globalStyles?.buttons?.radius).toBe("pill");
      expect(updatedTree.globalStyles?.buttons?.bg).toBe("violet");
      expect(updatedTree.globalStyles?.layout?.sectionGap).toBe("xl");

      // Content blocks and structures are 100% preserved
      expect(updatedTree.root.length).toBe(1);
      expect(updatedTree.root[0].id).toBe("sec-user-custom");
      expect(updatedTree.root[0].columns[0].blocks[0].id).toBe("blk-user-1");
      expect(
        (updatedTree.root[0].columns[0].blocks[0] as Extract<Block, { type: "richText" }>).props
          .body,
      ).toBe("My customized irreplaceable article content.");
      expect(updatedTree.root[0].columns[0].blocks[0].customClasses).toContain(
        "special-article-wrap",
      );
    });
  });
});
