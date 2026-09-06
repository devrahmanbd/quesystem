import { describe, it, expect } from "vitest";
import {
  blockRegistry,
  BlockSchema,
  BlockStyleSchema,
  ColorTokenSchema,
  SpacingTokenSchema,
  RadiusTokenSchema,
  ShadowTokenSchema,
  BLOCK_CATEGORY_ORDER,
} from "../../src/cms/blocks/registry";
import {
  BuilderTreeSchema,
  BUILDER_TREE_SCHEMA_VERSION,
  MAX_BUILDER_TREE_BYTES,
  BLOCK_KINDS,
} from "../../src/cms/blocks/builder-contract";
import { parseBuilderTree } from "../../src/lib/builder-validation";

/**
 * Widget registry contract (TODO.md step 77, 2026-09-04):
 * closed vocabulary, category+icon assignment, style-token set, and the
 * design-token / category invariants the §U4 panel relies on.
 */

describe("widget registry — closed vocabulary (TODO.md step 77)", () => {
  it("keeps the closed set within the §U4 budget (10–25 widgets)", () => {
    expect(BLOCK_KINDS.length).toBeGreaterThanOrEqual(10);
    expect(BLOCK_KINDS.length).toBeLessThanOrEqual(25);
  });

  it("blockRegistry keys match BLOCK_KINDS exactly", () => {
    expect(new Set(Object.keys(blockRegistry))).toEqual(new Set(BLOCK_KINDS));
  });

  it("every entry declares schema, description, default, category, and icon", () => {
    for (const [name, entry] of Object.entries(blockRegistry)) {
      expect(entry.schema, `${name} schema`).toBeDefined();
      expect(typeof entry.description).toBe("string");
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.default).toBeDefined();
      expect((entry as { category?: string }).category).toBeDefined();
      expect((entry as { icon?: string }).icon).toBeDefined();
    }
  });

  it("every entry's category belongs to the closed panel set", () => {
    const allowed = new Set(BLOCK_CATEGORY_ORDER);
    for (const [name, entry] of Object.entries(blockRegistry)) {
      expect(allowed.has((entry as { category: string }).category), name).toBe(true);
    }
  });

  it("no widget declares arbitrary HTML / script support", () => {
    // The discriminated union is the closed set; if a `dangerousHtml` or
    // `script` block ever appears here this test fails before code review.
    for (const kind of BLOCK_KINDS) {
      expect(kind.toLowerCase()).not.toMatch(/html|script|javascript/);
    }
  });
});

describe("block style schema (TODO.md step 77)", () => {
  it("color tokens are closed at the panel palette", () => {
    for (const v of ColorTokenSchema.options) {
      expect(typeof v).toBe("string");
    }
    expect(ColorTokenSchema.safeParse("neon").success).toBe(false);
    expect(ColorTokenSchema.safeParse("fg").success).toBe(true);
  });

  it("spacing tokens are a closed ladder", () => {
    expect(SpacingTokenSchema.options.length).toBeGreaterThanOrEqual(5);
    expect(SpacingTokenSchema.safeParse("huge").success).toBe(false);
  });

  it("radius and shadow are closed at the design system bounds", () => {
    for (const v of RadiusTokenSchema.options) expect(typeof v).toBe("string");
    for (const v of ShadowTokenSchema.options) expect(typeof v).toBe("string");
    expect(RadiusTokenSchema.safeParse("pill").success).toBe(true);
    expect(ShadowTokenSchema.safeParse("huge").success).toBe(false);
  });

  it("a full BlockStyle accepts every closed token once", () => {
    const ok = BlockStyleSchema.safeParse({
      bg: "bg",
      fg: "fg",
      padding: "md",
      margin: "lg",
      radius: "pill",
      shadow: "md",
      align: "center",
    });
    expect(ok.success).toBe(true);
  });
});

describe("builder validator (TODO.md step 79) — re-asserts at the contract surface", () => {
  it("rejects oversized payloads with the named reason", async () => {
    const blob = {
      schema_version: 1,
      root: [
        {
          id: "s",
          template: "blank" as const,
          columns: [
            {
              id: "c",
              width: 24,
              depth: 1,
              blocks: [{ id: "b", type: "hero" as const, props: { title: "x" } }],
            },
          ],
        },
      ],
    };
    blob.root[0].columns[0].blocks[0].props.title = "x".repeat(400_000);
    const r = await parseBuilderTree(blob, {
      maxSupportedVersion: BUILDER_TREE_SCHEMA_VERSION,
      actorId: "u",
      tenantId: "t",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("size-cap");
  });

  it("MAX_BUILDER_TREE_BYTES is 256 KB", () => {
    expect(MAX_BUILDER_TREE_BYTES).toBe(256 * 1024);
  });

  it("BuilderTreeSchema accepts a minimal valid tree", () => {
    const ok = BuilderTreeSchema.safeParse({
      schema_version: 1,
      root: [
        {
          id: "s1",
          template: "blank" as const,
          columns: [
            {
              id: "c1",
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: "b1",
                  type: "hero" as const,
                  props: { title: "Hello" },
                  style: { fg: "fg", shadow: "md" },
                  responsive: { mobile: { padding: "sm" } },
                },
              ],
            },
          ],
        },
      ],
    });
    expect(ok.success).toBe(true);
  });

  it("rejects an unknown block kind through the discriminated union", () => {
    const bad = {
      schema_version: 1,
      root: [
        {
          id: "s1",
          template: "blank" as const,
          columns: [
            {
              id: "c1",
              width: 24,
              depth: 1,
              blocks: [{ id: "b1", type: "arbitraryHtml" as const, props: {} }],
            },
          ],
        },
      ],
    };
    const ok = BuilderTreeSchema.safeParse(bad);
    expect(ok.success).toBe(false);
  });
});
