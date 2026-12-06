import { describe, it, expect } from "vitest";
import { migrateBuilderTree, CURRENT_BUILDER_SCHEMA_VERSION } from "@/cms/builder/schema-migrator";
import { BuilderTreeSchema } from "@/cms/blocks/builder-contract";

describe("Step 121: Block-Schema Migration Chain", () => {
  describe("Transformer Chain (v1 -> v2)", () => {
    it("upgrades a v1 tree to v2 and backfills globalStyles and structural defaults", () => {
      const v1Tree = {
        schema_version: 1,
        root: [
          {
            id: "sec-legacy",
            columns: [
              {
                id: "col-legacy",
                blocks: [
                  {
                    id: "blk-1",
                    type: "heading",
                    props: { text: "Legacy Document" },
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = migrateBuilderTree(v1Tree);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.upgraded).toBe(true);
        expect(result.fromVersion).toBe(1);
        expect(result.toVersion).toBe(CURRENT_BUILDER_SCHEMA_VERSION);
        expect(result.tree.schema_version).toBe(CURRENT_BUILDER_SCHEMA_VERSION);

        // Check backfilled globalStyles
        expect(result.tree.globalStyles).toBeDefined();
        expect(result.tree.globalStyles?.typography?.headingRole).toBe("display");

        // Check normalized column width/depth
        expect(result.tree.root[0].columns[0].width).toBe(24);
        expect(result.tree.root[0].columns[0].depth).toBe(1);

        // Verify valid against BuilderTreeSchema
        expect(BuilderTreeSchema.safeParse(result.tree).success).toBe(true);
      }
    });

    it("leaves an already migrated v2 tree untouched and idempotent", () => {
      const v2Tree = {
        schema_version: CURRENT_BUILDER_SCHEMA_VERSION,
        globalStyles: {
          typography: {
            headingRole: "mono",
            headingColor: "coral",
            bodyRole: "mono",
            bodyColor: "subtle",
          },
          buttons: { bg: "accent", fg: "bg", radius: "pill", fontWeight: "bold" },
          layout: { containerWidth: "narrow", sectionGap: "lg" },
        },
        root: [
          {
            id: "sec-v2",
            template: "landing",
            containerWidth: "narrow",
            gap: "lg",
            verticalAlign: "center",
            columns: [
              {
                id: "col-v2",
                width: 24,
                depth: 1,
                verticalAlign: "center",
                blocks: [
                  {
                    id: "blk-v2-1",
                    type: "button",
                    props: { label: "Click", href: "/test" },
                  },
                ],
              },
            ],
          },
        ],
      };

      const result1 = migrateBuilderTree(v2Tree);
      expect(result1.ok).toBe(true);
      if (result1.ok) {
        expect(result1.upgraded).toBe(false);
        expect(result1.fromVersion).toBe(CURRENT_BUILDER_SCHEMA_VERSION);

        // Second pass is strictly idempotent
        const result2 = migrateBuilderTree(result1.tree);
        expect(result2.ok).toBe(true);
        if (result2.ok) {
          expect(result2.upgraded).toBe(false);
          expect(result2.tree).toEqual(result1.tree);
        }
      }
    });
  });

  describe("Fail-Safe Read-Only Mode for Future Versions", () => {
    it("fails safe to read-only when encountering an unknown future schema version", () => {
      const futureTree = {
        schema_version: 99,
        root: [],
        futureFeatureFlag: true,
      };

      const result = migrateBuilderTree(futureTree);
      expect(result.ok).toBe(false);
      expect(result.readOnly).toBe(true);
      expect(result.fromVersion).toBe(99);
      expect(result.reason).toContain("newer than the editor's supported version");
    });

    it("rejects non-object or null input safely", () => {
      expect(migrateBuilderTree(null).ok).toBe(false);
      expect(migrateBuilderTree("invalid string").ok).toBe(false);
      expect(migrateBuilderTree(123).ok).toBe(false);
    });
  });
});
