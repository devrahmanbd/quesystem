import { describe, it, expect } from "vitest";
import {
  evaluateBlockContrast,
  auditTreeContrast,
  COLOR_TOKEN_HEX_MAP,
} from "@/cms/builder/contrast-guard";
import { validatePublishPayload } from "@/lib/builder-publish.server";
import type { BuilderTree, StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 120: Contrast Guard & Accessibility Compliance", () => {
  describe("Color Token to Hex Resolution", () => {
    it("maps all palette tokens to valid sRGB hex strings (or null for transparent)", () => {
      for (const [token, hex] of Object.entries(COLOR_TOKEN_HEX_MAP)) {
        if (token === "transparent") {
          expect(hex).toBeNull();
        } else {
          expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
        }
      }
    });
  });

  describe("Block-Level Contrast Evaluation (evaluateBlockContrast)", () => {
    it("approves high-contrast ink on white canvas (clears 4.5:1 AA floor)", () => {
      const block: StyledBlock = {
        id: "blk-high-contrast",
        type: "richText",
        props: { body: "High contrast readable body copy" },
        style: {
          fg: "ink",
          bg: "bg",
        },
      };

      const result = evaluateBlockContrast(block);
      expect(result.passes).toBe(true);
      expect(result.ratio).toBeGreaterThanOrEqual(4.5);
      expect(result.warning).toBeUndefined();
    });

    it("evaluates large headings against the 3.0:1 AA floor", () => {
      const headingBlock: StyledBlock = {
        id: "blk-heading",
        type: "heading",
        props: { text: "Large Display Title", level: "h1" },
        style: {
          fontSize: "4xl",
          fg: "accent",
          bg: "bg",
        },
      };

      const result = evaluateBlockContrast(headingBlock);
      expect(result.isLargeText).toBe(true);
      expect(result.requiredRatio).toBe(3.0);
      expect(result.passes).toBe(true);
    });

    it("flags sub-AA contrast pairings with actionable warning", () => {
      // White text on light canvas background
      const subAaBlock: StyledBlock = {
        id: "blk-low-contrast",
        type: "richText",
        props: { body: "Hard to read" },
        style: {
          fg: "bg", // white
          bg: "bg-muted", // light gray (#F2F4F7)
        },
      };

      const result = evaluateBlockContrast(subAaBlock);
      expect(result.passes).toBe(false);
      expect(result.ratio).toBeLessThan(4.5);
      expect(result.warning).toContain("Sub-AA contrast");
    });
  });

  describe("Tree-Wide Contrast Audit & Publish Gate", () => {
    it("approves a clean tree with standard accessible contrast pairings", () => {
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
                    id: "h1",
                    type: "heading",
                    props: { text: "Accessible Headline", level: "h1" },
                    style: { fg: "ink", bg: "bg" },
                  },
                  {
                    id: "p1",
                    type: "richText",
                    props: { body: "Clear body copy" },
                    style: { fg: "fg-muted", bg: "bg" },
                  },
                ],
              },
            ],
          },
        ],
      };

      const audit = auditTreeContrast(tree);
      expect(audit.valid).toBe(true);
      expect(audit.violations).toHaveLength(0);

      const publishResult = validatePublishPayload(tree);
      expect(publishResult.ok).toBe(true);
    });

    it("detects sub-AA violations in tree and blocks publish per ACCESSIBILITY_TRUST_CONTRACT", () => {
      const invalidTree: BuilderTree = {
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
                    id: "blk-unreadable",
                    type: "richText",
                    props: { body: "Unreadable gray on white" },
                    style: {
                      fg: "bg-subtle", // light gray
                      bg: "bg", // white
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const audit = auditTreeContrast(invalidTree);
      expect(audit.valid).toBe(false);
      expect(audit.violations.length).toBeGreaterThanOrEqual(1);
      expect(audit.violations[0].blockId).toBe("blk-unreadable");

      // Server-side publish payload validator must reject this tree
      const publishResult = validatePublishPayload(invalidTree);
      expect(publishResult.ok).toBe(false);
      if (!publishResult.ok) {
        expect(publishResult.code).toBe("CONTRAST_VIOLATION");
        expect(publishResult.detail).toContain("Publish blocked: accessibility contrast failure");
      }
    });
  });
});
