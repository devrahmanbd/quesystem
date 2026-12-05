import { describe, it, expect } from "vitest";
import {
  emptyBuilderTree,
  newElementId,
  flatBlocksToTree,
  treeToPersistedBlocks,
  normalizeForEditor,
  serializeForSave,
} from "../../src/lib/builder-normalize";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  MAX_BUILDER_TREE_BYTES,
  BLOCK_KINDS,
  type BuilderTree,
} from "../../src/cms/blocks/builder-contract";
import {
  findElement,
  elementTrail,
  flattenStructure,
  createBlock,
  insertBlock,
  removeBlock,
  addSection,
  selectableIds,
  BUILDER_WIDGET_LABELS,
  // Steps 83–89
  moveBlock,
  moveBlockKeyboard,
  STRUCTURE_PRESETS,
  addSectionWithLayout,
  duplicateBlock,
  duplicateSection,
  copyElement,
  pasteElement,
  updateBlockProp,
  updateBlockStyle,
} from "../../src/cms/builder/tree-ops";
import type { Block } from "../../src/cms/blocks/registry";

describe("builder editor data flow (TODO.md step 80)", () => {
  it("emptyBuilderTree returns canonical empty document", () => {
    const tree = emptyBuilderTree();
    expect(tree.schema_version).toBe(BUILDER_TREE_SCHEMA_VERSION);
    expect(tree.root).toEqual([]);
  });

  it("newElementId produces unique IDs with designated prefixes", () => {
    const secId = newElementId("sec");
    const colId = newElementId("col");
    const elId = newElementId("el");

    expect(secId.startsWith("sec_")).toBe(true);
    expect(colId.startsWith("col_")).toBe(true);
    expect(elId.startsWith("el_")).toBe(true);
    expect(secId).not.toBe(newElementId("sec"));
  });

  it("flatBlocksToTree wraps flat Block[] into 1-section 1-column tree", () => {
    const blocks: Block[] = [
      { id: "b1", type: "hero", props: { title: "Welcome" } },
      { id: "b2", type: "richText", props: { body: "Hello world" } },
    ];
    const tree = flatBlocksToTree(blocks);
    expect(tree.schema_version).toBe(BUILDER_TREE_SCHEMA_VERSION);
    expect(tree.root.length).toBe(1);
    expect(tree.root[0].columns.length).toBe(1);
    expect(tree.root[0].columns[0].blocks.length).toBe(2);
    expect(tree.root[0].columns[0].blocks[0].id).toBe("b1");
    expect(tree.root[0].columns[0].blocks[0].type).toBe("hero");
    expect(tree.root[0].columns[0].blocks[1].id).toBe("b2");
  });

  it("treeToPersistedBlocks flattens tree and detects invalid blocks", () => {
    const tree: BuilderTree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      root: [
        {
          id: "s1",
          template: "blank",
          columns: [
            {
              id: "c1",
              width: 24,
              depth: 1,
              blocks: [
                { id: "b1", type: "hero", props: { title: "Good" } },
                { id: "b2", type: "invalid_widget" as unknown as Block["type"], props: {} },
              ],
            },
          ],
        },
      ],
    };

    const { blocks, dropped } = treeToPersistedBlocks(tree);
    expect(blocks.length).toBe(1);
    expect(blocks[0].id).toBe("b1");
    expect(dropped).toEqual(["b2"]);
  });

  it("normalizeForEditor accepts legacy flat blocks and dedupes colliding IDs", () => {
    const rawBlocks = [
      { id: "dup", type: "hero", props: { title: "First" } },
      { id: "dup", type: "cta", props: { title: "Second", ctaLabel: "Go", ctaHref: "#" } },
    ];
    const res = normalizeForEditor(rawBlocks);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.source).toBe("flat-blocks");
    const blocks = res.tree.root[0].columns[0].blocks;
    expect(blocks.length).toBe(2);
    expect(blocks[0].id).toBe("dup");
    expect(blocks[1].id).not.toBe("dup"); // duplicate deduped
  });

  it("normalizeForEditor accepts valid BuilderTree envelope", () => {
    const rawTree: BuilderTree = {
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
              blocks: [{ id: "el_1", type: "faq", props: { items: [{ q: "Q?", a: "A!" }] } }],
            },
          ],
        },
      ],
      seo: { title: "Test Page" },
    };

    const res = normalizeForEditor(rawTree);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.source).toBe("tree");
    expect(res.tree.root.length).toBe(1);
    expect(res.tree.seo?.title).toBe("Test Page");
  });

  it("normalizeForEditor rejects size-cap breach (> 256 KB)", () => {
    const giant = {
      schema_version: 1,
      root: [
        {
          id: "s1",
          template: "blank",
          columns: [
            {
              id: "c1",
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: "b1",
                  type: "richText",
                  props: { body: "x".repeat(300_000) },
                },
              ],
            },
          ],
        },
      ],
    };

    const res = normalizeForEditor(giant);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("size-cap");
    }
  });

  it("normalizeForEditor rejects invalid envelope", () => {
    const res = normalizeForEditor("not-an-object");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("invalid-envelope");
    }
  });

  it("normalizeForEditor rejects newer schema version", () => {
    const res = normalizeForEditor({
      schema_version: BUILDER_TREE_SCHEMA_VERSION + 1,
      root: [],
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("unknown-version");
    }
  });

  it("serializeForSave flattens valid tree and extracts SEO", () => {
    const tree: BuilderTree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      root: [
        {
          id: "s1",
          template: "blank",
          columns: [
            {
              id: "c1",
              width: 24,
              depth: 1,
              blocks: [{ id: "b1", type: "hero", props: { title: "Published" } }],
            },
          ],
        },
      ],
      seo: { title: "SEO Title", description: "Desc" },
    };

    const res = serializeForSave(tree);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.payload.blocks.length).toBe(1);
    expect(res.payload.blocks[0].type).toBe("hero");
    expect(res.payload.seo.title).toBe("SEO Title");
    expect(res.payload.bytes).toBeGreaterThan(0);
  });

  it("serializeForSave fails closed on malformed blocks (no silent drop on save)", () => {
    const tree = {
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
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
                { id: "b1", type: "hero" as const, props: { title: "OK" } },
                { id: "b2", type: "unregistered_kind", props: {} },
              ],
            },
          ],
        },
      ],
    };

    const res = serializeForSave(tree as unknown as BuilderTree);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("malformed-tree");
    }
  });
});

describe("builder element model & tree-ops (TODO.md step 82, §U4)", () => {
  const sampleTree: BuilderTree = {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    root: [
      {
        id: "sec_hero",
        template: "blank",
        columns: [
          {
            id: "col_main",
            width: 24,
            depth: 1,
            blocks: [
              { id: "el_hero", type: "hero", props: { title: "Hero title" } },
              { id: "el_cta", type: "cta", props: { title: "CTA title", ctaLabel: "Click" } },
            ],
          },
        ],
      },
    ],
  };

  it("findElement resolves section, column, and block with correct breadcrumbs", () => {
    // 1. Section
    const secLookup = findElement(sampleTree, "sec_hero");
    expect(secLookup.found).toBe(true);
    if (secLookup.found) {
      expect(secLookup.kind).toBe("section");
      expect(secLookup.breadcrumbs.map((b) => b.label)).toEqual(["Section 1"]);
    }

    // 2. Column
    const colLookup = findElement(sampleTree, "col_main");
    expect(colLookup.found).toBe(true);
    if (colLookup.found) {
      expect(colLookup.kind).toBe("column");
      expect(colLookup.breadcrumbs.map((b) => b.label)).toEqual(["Section 1", "Column 1"]);
    }

    // 3. Block
    const blockLookup = findElement(sampleTree, "el_hero");
    expect(blockLookup.found).toBe(true);
    if (blockLookup.found) {
      expect(blockLookup.kind).toBe("block");
      expect(blockLookup.breadcrumbs.map((b) => b.label)).toEqual([
        "Section 1",
        "Column 1",
        "Hero",
      ]);
      expect(blockLookup.location).toEqual({ sectionIndex: 0, columnIndex: 0, blockIndex: 0 });
    }

    // 4. Non-existent
    const missing = findElement(sampleTree, "unknown_id");
    expect(missing.found).toBe(false);
  });

  it("elementTrail mirrors breadcrumb trail Section › Column › Element", () => {
    const trail = elementTrail(sampleTree, "el_cta");
    expect(trail.map((t) => t.label)).toEqual(["Section 1", "Column 1", "CTA"]);
  });

  it("flattenStructure returns depth-annotated items for Structure navigator", () => {
    const flat = flattenStructure(sampleTree);
    expect(flat).toEqual([
      { ref: { id: "sec_hero", kind: "section", label: "Section 1" }, depth: 0 },
      { ref: { id: "col_main", kind: "column", label: "Column 1" }, depth: 1 },
      { ref: { id: "el_hero", kind: "block", label: "Hero" }, depth: 2 },
      { ref: { id: "el_cta", kind: "block", label: "CTA" }, depth: 2 },
    ]);
  });

  it("selectableIds lists all navigable ids in document order", () => {
    const ids = selectableIds(sampleTree);
    expect(ids).toEqual(["sec_hero", "col_main", "el_hero", "el_cta"]);
  });

  it("createBlock creates valid blocks for every registered kind", () => {
    for (const kind of BLOCK_KINDS) {
      const block = createBlock(kind, `test_${kind}`);
      expect(block).not.toBeNull();
      expect(block?.id).toBe(`test_${kind}`);
      expect(block?.type).toBe(kind);
      expect(block?.props).toBeDefined();
    }
  });

  it("insertBlock immutably appends a block to the target column", () => {
    const newBlock = createBlock("faq", "el_faq");
    expect(newBlock).not.toBeNull();
    if (!newBlock) return;

    const res = insertBlock(sampleTree, "col_main", newBlock);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const colBlocks = res.tree.root[0].columns[0].blocks;
    expect(colBlocks.length).toBe(3);
    expect(colBlocks[2].id).toBe("el_faq");
    expect(sampleTree.root[0].columns[0].blocks.length).toBe(2); // immutability preserved
  });

  it("removeBlock removes block immutably and preserves container", () => {
    const resBlock = removeBlock(sampleTree, "el_cta");
    expect(resBlock.ok).toBe(true);
    if (resBlock.ok) {
      expect(resBlock.tree.root[0].columns[0].blocks.map((b) => b.id)).toEqual(["el_hero"]);
      expect(sampleTree.root[0].columns[0].blocks.length).toBe(2); // immutability preserved
    }
  });

  it("addSection appends a blank section with one column", () => {
    const res = addSection(sampleTree, "sec_new", "col_new");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root.length).toBe(2);
    expect(res.tree.root[1].id).toBe("sec_new");
    expect(res.tree.root[1].template).toBe("blank");
    expect(res.tree.root[1].columns.length).toBe(1);
    expect(res.tree.root[1].columns[0].id).toBe("col_new");
    expect(res.tree.root[1].columns[0].blocks.length).toBe(0);
    expect(sampleTree.root.length).toBe(1); // immutability
  });

  it("BUILDER_WIDGET_LABELS covers all BLOCK_KINDS", () => {
    for (const kind of BLOCK_KINDS) {
      expect(BUILDER_WIDGET_LABELS[kind]).toBeDefined();
      expect(BUILDER_WIDGET_LABELS[kind].length).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Steps 83–89: new ops
// ─────────────────────────────────────────────────────────────────────────────

describe("builder tree-ops steps 83–89", () => {
  /** Two-column tree fixture for reorder/copy/paste tests. */
  const twoColTree: BuilderTree = {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    root: [
      {
        id: "sec_1",
        template: "blank",
        columns: [
          {
            id: "col_a",
            width: 12,
            depth: 1,
            blocks: [
              { id: "el_1", type: "hero", props: { title: "H1" } },
              { id: "el_2", type: "richText", props: { body: "Body" } },
            ],
          },
          {
            id: "col_b",
            width: 12,
            depth: 1,
            blocks: [
              { id: "el_3", type: "cta", props: { title: "CTA", ctaLabel: "Go", ctaHref: "#" } },
            ],
          },
        ],
      },
    ],
  };

  // ── Step 84: moveBlock ────────────────────────────────────────────────────

  it("moveBlock moves el_2 from col_a to col_b at index 0 immutably", () => {
    const res = moveBlock(twoColTree, "el_2", "col_b", 0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const colA = res.tree.root[0].columns[0];
    const colB = res.tree.root[0].columns[1];
    expect(colA.blocks.map((b) => b.id)).toEqual(["el_1"]);
    expect(colB.blocks.map((b) => b.id)).toEqual(["el_2", "el_3"]);
    // Immutability.
    expect(twoColTree.root[0].columns[0].blocks.length).toBe(2);
  });

  it("moveBlock returns not-found for unknown block", () => {
    const res = moveBlock(twoColTree, "unknown_id", "col_b", 0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not-found");
  });

  // ── Step 84: moveBlockKeyboard ────────────────────────────────────────────

  it("moveBlockKeyboard up moves el_2 before el_1", () => {
    const res = moveBlockKeyboard(twoColTree, "el_2", "up");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root[0].columns[0].blocks.map((b) => b.id)).toEqual(["el_2", "el_1"]);
  });

  it("moveBlockKeyboard up on first element returns invalid", () => {
    const res = moveBlockKeyboard(twoColTree, "el_1", "up");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  it("moveBlockKeyboard down moves el_1 after el_2", () => {
    const res = moveBlockKeyboard(twoColTree, "el_1", "down");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root[0].columns[0].blocks.map((b) => b.id)).toEqual(["el_2", "el_1"]);
  });

  it("moveBlockKeyboard right moves el_2 to col_b", () => {
    const res = moveBlockKeyboard(twoColTree, "el_2", "right");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root[0].columns[0].blocks.length).toBe(1);
    expect(res.tree.root[0].columns[1].blocks.length).toBe(2);
  });

  it("moveBlockKeyboard left on leftmost column returns invalid", () => {
    const res = moveBlockKeyboard(twoColTree, "el_1", "left");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  // ── Step 85: STRUCTURE_PRESETS + addSectionWithLayout ────────────────────

  it("STRUCTURE_PRESETS has exactly 12 entries and all widths arrays are non-empty", () => {
    expect(STRUCTURE_PRESETS.length).toBe(12);
    for (const preset of STRUCTURE_PRESETS) {
      expect(preset.widths.length).toBeGreaterThan(0);
      expect(["flex", "grid"]).toContain(preset.layout);
    }
  });

  it("addSectionWithLayout creates a 2-col section from the two-equal preset", () => {
    const preset = STRUCTURE_PRESETS.find((p) => p.id === "2col-eq")!;
    expect(preset).toBeDefined();
    const tree = { schema_version: BUILDER_TREE_SCHEMA_VERSION, root: [] };
    const res = addSectionWithLayout(tree, "sec_new", ["col_x", "col_y"], preset);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root[0].columns.length).toBe(2);
    expect(res.tree.root[0].columns[0].width).toBe(12);
    expect(res.tree.root[0].columns[1].width).toBe(12);
  });

  it("addSectionWithLayout rejects column ID count mismatch", () => {
    const preset = STRUCTURE_PRESETS.find((p) => p.id === "3col-eq")!;
    const tree = { schema_version: BUILDER_TREE_SCHEMA_VERSION, root: [] };
    const res = addSectionWithLayout(tree, "sec_new", ["col_x"], preset); // wrong count
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  // ── Step 86: duplicateBlock ───────────────────────────────────────────────

  it("duplicateBlock inserts a deep clone immediately after the source", () => {
    const res = duplicateBlock(twoColTree, "el_1", "el_1_copy");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const blocks = res.tree.root[0].columns[0].blocks;
    expect(blocks.map((b) => b.id)).toEqual(["el_1", "el_1_copy", "el_2"]);
    // Deep clone — props are equal but not same reference.
    expect(blocks[1].props).toEqual(blocks[0].props);
    expect(blocks[1].props).not.toBe(blocks[0].props);
    // Immutability.
    expect(twoColTree.root[0].columns[0].blocks.length).toBe(2);
  });

  it("duplicateBlock returns not-found for unknown block", () => {
    const res = duplicateBlock(twoColTree, "unknown", "new_id");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not-found");
  });

  // ── Step 86: duplicateSection ─────────────────────────────────────────────

  it("duplicateSection clones section with fresh ids immediately after the source", () => {
    const res = duplicateSection(
      twoColTree,
      "sec_1",
      "sec_1_clone",
      ["col_x", "col_y"],
      [["el_a", "el_b"], ["el_c"]],
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root.length).toBe(2);
    const clone = res.tree.root[1];
    expect(clone.id).toBe("sec_1_clone");
    expect(clone.columns[0].id).toBe("col_x");
    expect(clone.columns[0].blocks[0].id).toBe("el_a");
    // Immutability.
    expect(twoColTree.root.length).toBe(1);
  });

  // ── Step 86: copyElement + pasteElement ──────────────────────────────────

  it("copyElement captures a block clone — no reference to original", () => {
    const payload = copyElement(twoColTree, "el_1");
    expect(payload).not.toBeNull();
    expect(payload?.kind).toBe("block");
    if (payload?.kind !== "block") return;
    // Modifying the clone must not affect the original tree.
    payload.block.props.title = "mutated";
    expect(
      (twoColTree.root[0].columns[0].blocks[0] as Extract<Block, { type: "hero" }>).props.title,
    ).toBe("H1");
  });

  it("copyElement captures a section clone", () => {
    const payload = copyElement(twoColTree, "sec_1");
    expect(payload).not.toBeNull();
    expect(payload?.kind).toBe("section");
  });

  it("copyElement returns null for unknown id", () => {
    const payload = copyElement(twoColTree, "unknown");
    expect(payload).toBeNull();
  });

  it("pasteElement (block) inserts the pasted clone into the target column", () => {
    const payload = copyElement(twoColTree, "el_1");
    if (!payload || payload.kind !== "block") throw new Error("expected block payload");
    const res = pasteElement(twoColTree, payload, "col_b", "el_paste");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.tree.root[0].columns[1].blocks.length).toBe(2);
    expect(res.tree.root[0].columns[1].blocks[1].id).toBe("el_paste");
  });

  it("pasteElement (block) without targetColumnId returns invalid", () => {
    const payload = copyElement(twoColTree, "el_1");
    if (!payload || payload.kind !== "block") throw new Error();
    const res = pasteElement(twoColTree, payload, null, "el_paste");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  // ── Step 88: updateBlockProp ──────────────────────────────────────────────

  it("updateBlockProp sets a prop key immutably", () => {
    const res = updateBlockProp(twoColTree, "el_1", "title", "Updated Hero");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const block = res.tree.root[0].columns[0].blocks[0];
    expect((block as Extract<Block, { type: "hero" }>).props.title).toBe("Updated Hero");
    // Immutability.
    expect(
      (twoColTree.root[0].columns[0].blocks[0] as Extract<Block, { type: "hero" }>).props.title,
    ).toBe("H1");
  });

  it("updateBlockProp returns invalid for empty key", () => {
    const res = updateBlockProp(twoColTree, "el_1", "", "value");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  it("updateBlockProp returns not-found for unknown block", () => {
    const res = updateBlockProp(twoColTree, "unknown_id", "title", "value");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not-found");
  });

  // ── Step 89: updateBlockStyle ─────────────────────────────────────────────

  it("updateBlockStyle sets a style key immutably", () => {
    const res = updateBlockStyle(twoColTree, "el_1", "color", "#ff0000");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const block = res.tree.root[0].columns[0].blocks[0];
    expect((block as unknown as { style: Record<string, unknown> }).style.color).toBe("#ff0000");
    // Immutability.
    expect(twoColTree.root[0].columns[0].blocks[0].style).toBeUndefined();
  });

  it("updateBlockStyle returns invalid for empty styleKey", () => {
    const res = updateBlockStyle(twoColTree, "el_1", "", "value");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  it("updateBlockStyle returns not-found for unknown block", () => {
    const res = updateBlockStyle(twoColTree, "unknown_id", "color", "red");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not-found");
  });
});
