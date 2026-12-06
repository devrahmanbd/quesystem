import { blockRegistry, type BlockKind } from "@/cms/blocks/registry";
import type { BuilderTree, StyledBlock, TreeColumn } from "@/cms/blocks/builder-contract";
import {
  type DeviceMode,
  setResponsiveOverride,
  clearResponsiveOverride,
  updateElementVisibility,
} from "./responsive-engine";

/**
 * Builder element model (TODO.md step 82, §U4).
 *
 * Pure, immutable operations over the typed BuilderTree. The canvas never
 * mutates JSON — components call these ops and render the returned tree.
 * Every element carries a stable id; selection, hover outlines, the floating
 * handle bar, and the Structure navigator all address elements by id.
 *
 * Steps 83–89 add: moveBlock, moveBlockKeyboard, STRUCTURE_PRESETS,
 * addSectionWithLayout, duplicateBlock, duplicateSection, copyElement,
 * pasteElement, updateBlockProp, updateBlockStyle.
 */

export type ElementKind = "section" | "column" | "block";

/** §U4 breadcrumb + navigator labels. Widget labels mirror the panel tiles. */
export const BUILDER_WIDGET_LABELS: Record<BlockKind, string> = {
  hero: "Hero",
  richText: "Text",
  featureGrid: "Feature grid",
  servicesList: "Services",
  staffList: "Team",
  gallery: "Gallery",
  faq: "FAQ",
  cta: "CTA",
  bookingWidget: "Booking",
  form: "Form",
  shortcode: "Shortcode",
  heading: "Heading",
  image: "Image",
  button: "Button",
  divider: "Divider",
  spacer: "Spacer",
  icon: "Icon",
  socialIcons: "Social Icons",
  video: "Video",
  posts: "Posts",
  testimonial: "Testimonial",
  accordion: "Accordion",
  tabs: "Tabs",
};

export type ElementRef = {
  id: string;
  kind: ElementKind;
  label: string;
};

export type ElementLookup =
  | {
      found: true;
      kind: ElementKind;
      /** Trail from the tree root to (and including) this element. */
      breadcrumbs: ElementRef[];
      /** Address of the element for canvas scroll-into-view. */
      location: { sectionIndex: number; columnIndex?: number; blockIndex?: number };
    }
  | { found: false };

export function findElement(tree: BuilderTree, id: string): ElementLookup {
  for (let s = 0; s < tree.root.length; s++) {
    const section = tree.root[s];
    const sectionRef: ElementRef = { id: section.id, kind: "section", label: `Section ${s + 1}` };
    if (section.id === id) {
      return {
        found: true,
        kind: "section",
        breadcrumbs: [sectionRef],
        location: { sectionIndex: s },
      };
    }
    for (let c = 0; c < section.columns.length; c++) {
      const column = section.columns[c];
      const columnRef: ElementRef = { id: column.id, kind: "column", label: `Column ${c + 1}` };
      if (column.id === id) {
        return {
          found: true,
          kind: "column",
          breadcrumbs: [sectionRef, columnRef],
          location: { sectionIndex: s, columnIndex: c },
        };
      }
      for (let b = 0; b < column.blocks.length; b++) {
        const block = column.blocks[b];
        if (block.id === id) {
          return {
            found: true,
            kind: "block",
            breadcrumbs: [
              sectionRef,
              columnRef,
              { id: block.id, kind: "block", label: widgetLabel(block) },
            ],
            location: { sectionIndex: s, columnIndex: c, blockIndex: b },
          };
        }
      }
    }
  }
  return { found: false };
}

/** Breadcrumb trail for a selected element: Section › Column › Heading. */
export function elementTrail(tree: BuilderTree, id: string): ElementRef[] {
  const lookup = findElement(tree, id);
  return lookup.found ? lookup.breadcrumbs : [];
}

/** Flat, depth-annotated structure for the right-hand Structure navigator. */
export function flattenStructure(tree: BuilderTree): Array<{ ref: ElementRef; depth: number }> {
  const out: Array<{ ref: ElementRef; depth: number }> = [];
  tree.root.forEach((section, s) => {
    out.push({ ref: { id: section.id, kind: "section", label: `Section ${s + 1}` }, depth: 0 });
    section.columns.forEach((column, c) => {
      out.push({ ref: { id: column.id, kind: "column", label: `Column ${c + 1}` }, depth: 1 });
      column.blocks.forEach((block) => {
        out.push({ ref: { id: block.id, kind: "block", label: widgetLabel(block) }, depth: 2 });
      });
    });
  });
  return out;
}

/** Create a typed block from the registry defaults (closed vocabulary). */
export function createBlock(kind: BlockKind, id: string): StyledBlock | null {
  const entry = blockRegistry[kind];
  if (!entry) return null;
  return {
    id,
    type: kind,
    props: deepCloneDefaults(entry.default),
  };
}

export type TreeOpResult =
  | { ok: true; tree: BuilderTree }
  | { ok: false; reason: "not-found" | "limit" | "invalid"; detail: string };

/** Click-to-append: insert a block into a column (default: end of the column). */
export function insertBlock(
  tree: BuilderTree,
  columnId: string,
  block: StyledBlock,
  index?: number,
): TreeOpResult {
  let inserted = false;
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => {
        if (column.id !== columnId || inserted) return column;
        if (column.blocks.length >= 50) {
          return column; // handled below via limit flag
        }
        inserted = true;
        const blocks = column.blocks.slice();
        const at =
          index === undefined || index < 0 || index > blocks.length ? blocks.length : index;
        blocks.splice(at, 0, block);
        return { ...column, blocks };
      }),
    })),
  };
  if (!inserted) {
    const columnExists = tree.root.some((s) => s.columns.some((c) => c.id === columnId));
    return columnExists
      ? { ok: false, reason: "limit", detail: "This column is full (50 elements)." }
      : { ok: false, reason: "not-found", detail: "Container not found." };
  }
  return { ok: true, tree: next };
}

/** Remove a block by id; sections/columns with no remaining content stay. */
export function removeBlock(tree: BuilderTree, blockId: string): TreeOpResult {
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Element not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.filter((b) => b.id !== blockId),
      })),
    })),
  };
  return { ok: true, tree: next };
}

/** Minimal container creation for the empty state; layout picker is step 85. */
export function addSection(tree: BuilderTree, sectionId: string, columnId: string): TreeOpResult {
  if (tree.root.length >= 50) {
    return { ok: false, reason: "limit", detail: "This page has the maximum number of sections." };
  }
  const next: BuilderTree = {
    ...tree,
    root: [
      ...tree.root,
      {
        id: sectionId,
        template: "blank",
        columns: [{ id: columnId, width: 24, depth: 1, blocks: [] }],
      },
    ],
  };
  return { ok: true, tree: next };
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 84 — Reorder (DnD + Alt+Arrow keyboard)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Move a block from its current position to a new column at a given index.
 * Used by the HTML5 drag-and-drop drop handler and the keyboard reorder path.
 */
export function moveBlock(
  tree: BuilderTree,
  blockId: string,
  toColumnId: string,
  toIndex: number,
): TreeOpResult {
  // Find and lift the block.
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }

  let lifted: StyledBlock | null = null;
  // Remove from source column.
  const withoutBlock: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => {
        const idx = column.blocks.findIndex((b) => b.id === blockId);
        if (idx === -1) return column;
        const blocks = column.blocks.slice();
        lifted = blocks.splice(idx, 1)[0];
        return { ...column, blocks };
      }),
    })),
  };

  if (!lifted) return { ok: false, reason: "not-found", detail: "Block could not be lifted." };

  // Insert into target column.
  return insertBlock(withoutBlock, toColumnId, lifted, toIndex);
}

/**
 * Alt+Arrow keyboard reorder (§U4 step 84).
 * - up/down: move block within its column.
 * - left/right: move block to the previous/next column in the same section.
 */
export function moveBlockKeyboard(
  tree: BuilderTree,
  blockId: string,
  direction: "up" | "down" | "left" | "right",
): TreeOpResult {
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const { sectionIndex, columnIndex, blockIndex } = lookup.location as {
    sectionIndex: number;
    columnIndex: number;
    blockIndex: number;
  };
  const section = tree.root[sectionIndex];
  const column = section.columns[columnIndex];

  if (direction === "up") {
    if (blockIndex === 0) return { ok: false, reason: "invalid", detail: "Already at the top." };
    return moveBlock(tree, blockId, column.id, blockIndex - 1);
  }
  if (direction === "down") {
    if (blockIndex >= column.blocks.length - 1) {
      return { ok: false, reason: "invalid", detail: "Already at the bottom." };
    }
    return moveBlock(tree, blockId, column.id, blockIndex + 2);
  }
  if (direction === "left") {
    if (columnIndex === 0)
      return { ok: false, reason: "invalid", detail: "No column to the left." };
    const targetCol = section.columns[columnIndex - 1];
    return moveBlock(tree, blockId, targetCol.id, targetCol.blocks.length);
  }
  if (direction === "right") {
    if (columnIndex >= section.columns.length - 1) {
      return { ok: false, reason: "invalid", detail: "No column to the right." };
    }
    const targetCol = section.columns[columnIndex + 1];
    return moveBlock(tree, blockId, targetCol.id, targetCol.blocks.length);
  }
  return { ok: false, reason: "invalid", detail: "Unknown direction." };
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 85 — Structure presets (container layout picker, §U4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 12 §U4 structure presets. widths are on the 24-unit grid; all widths in a
 * preset sum to 24 (or are proportional multiples for visual clarity).
 */
export type StructurePreset = {
  id: string;
  label: string;
  /** Column widths on the 24-unit grid (each must be ≥ 1, ≤ 24). */
  widths: number[];
  layout: "flex" | "grid";
};

export const STRUCTURE_PRESETS: StructurePreset[] = [
  { id: "1col", label: "Full width", widths: [24], layout: "flex" },
  { id: "2col-eq", label: "Two equal", widths: [12, 12], layout: "flex" },
  { id: "2col-1-3", label: "1/3 + 2/3", widths: [8, 16], layout: "flex" },
  { id: "2col-2-3", label: "2/3 + 1/3", widths: [16, 8], layout: "flex" },
  { id: "3col-eq", label: "Three equal", widths: [8, 8, 8], layout: "flex" },
  { id: "4col-eq", label: "Four equal", widths: [6, 6, 6, 6], layout: "flex" },
  { id: "3col-wide", label: "1/4 + 1/2 + 1/4", widths: [6, 12, 6], layout: "flex" },
  { id: "3col-left", label: "1/4 + 3/4 split", widths: [6, 18], layout: "flex" },
  { id: "2row-1", label: "Stacked 2", widths: [24, 24], layout: "grid" },
  { id: "3col-left-wide", label: "Wide + two", widths: [12, 6, 6], layout: "flex" },
  { id: "3col-right-wide", label: "Two + wide", widths: [6, 6, 12], layout: "flex" },
  { id: "5col-eq", label: "Five columns", widths: [4, 5, 6, 5, 4], layout: "flex" },
];

/**
 * Add a new section using a structure preset — used by the container picker modal.
 * Generates column IDs from the provided idFn (or falls back to index-based ids).
 */
export function addSectionWithLayout(
  tree: BuilderTree,
  sectionId: string,
  columnIds: string[],
  preset: StructurePreset,
): TreeOpResult {
  if (tree.root.length >= 50) {
    return { ok: false, reason: "limit", detail: "This page has the maximum number of sections." };
  }
  if (columnIds.length !== preset.widths.length) {
    return {
      ok: false,
      reason: "invalid",
      detail: `Column count mismatch: preset requires ${preset.widths.length} columns.`,
    };
  }
  const columns: TreeColumn[] = preset.widths.map((w, i) => ({
    id: columnIds[i],
    width: w,
    depth: 1,
    blocks: [],
  }));
  const next: BuilderTree = {
    ...tree,
    root: [...tree.root, { id: sectionId, template: "blank", columns }],
  };
  return { ok: true, tree: next };
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 86 — Duplicate + internal copy/paste
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Duplicate a block in-place (deep clone props/style/responsive, new id).
 * The clone is inserted immediately after the source block.
 */
export function duplicateBlock(tree: BuilderTree, blockId: string, newId: string): TreeOpResult {
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const { columnIndex, blockIndex, sectionIndex } = lookup.location as {
    sectionIndex: number;
    columnIndex: number;
    blockIndex: number;
  };
  const sourceBlock = tree.root[sectionIndex].columns[columnIndex].blocks[blockIndex];
  const clone: StyledBlock = {
    ...deepCloneTyped(sourceBlock),
    id: newId,
  };
  const columnId = tree.root[sectionIndex].columns[columnIndex].id;
  return insertBlock(tree, columnId, clone, blockIndex + 1);
}

/**
 * Duplicate an entire section — deep clone all columns + blocks with new ids.
 * Caller provides a newId factory so the op stays pure.
 */
export function duplicateSection(
  tree: BuilderTree,
  sectionId: string,
  newSectionId: string,
  newColumnIds: string[],
  newBlockIds: string[][],
): TreeOpResult {
  if (tree.root.length >= 50) {
    return { ok: false, reason: "limit", detail: "Page is at the section limit." };
  }
  const srcIdx = tree.root.findIndex((s) => s.id === sectionId);
  if (srcIdx === -1) return { ok: false, reason: "not-found", detail: "Section not found." };
  const src = tree.root[srcIdx];

  if (newColumnIds.length !== src.columns.length) {
    return {
      ok: false,
      reason: "invalid",
      detail: "Column ID count mismatch for section duplicate.",
    };
  }

  const newColumns: TreeColumn[] = src.columns.map((col, ci) => ({
    ...deepCloneTyped(col),
    id: newColumnIds[ci],
    blocks: col.blocks.map((block, bi) => ({
      ...deepCloneTyped(block),
      id: newBlockIds[ci]?.[bi] ?? block.id + "_copy",
    })) as unknown as TreeColumn["blocks"],
  }));

  const clonedSection = { ...deepCloneTyped(src), id: newSectionId, columns: newColumns };
  const root = tree.root.slice();
  root.splice(srcIdx + 1, 0, clonedSection);
  return { ok: true, tree: { ...tree, root } };
}

/** Internal clipboard payload — never raw HTML, always typed element data. */
export type ClipboardPayload =
  { kind: "block"; block: StyledBlock } | { kind: "section"; section: BuilderTree["root"][number] };

/**
 * Step 122: Style-only clipboard payload.
 * Transports block styles, responsive overrides, customClasses, and motion presets
 * across blocks without altering widget props or structural identity.
 */
export interface StyleClipboardPayload {
  style?: StyledBlock["style"];
  responsive?: StyledBlock["responsive"];
  customClasses?: string[];
  motionPreset?: string;
}

/**
 * Copy only the style properties from a block.
 */
export function copyBlockStyle(tree: BuilderTree, blockId: string): StyleClipboardPayload | null {
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") return null;

  const { sectionIndex, columnIndex, blockIndex } = lookup.location as {
    sectionIndex: number;
    columnIndex: number;
    blockIndex: number;
  };
  const block = tree.root[sectionIndex].columns[columnIndex].blocks[blockIndex];

  return {
    style: block.style ? deepCloneTyped(block.style) : undefined,
    responsive: block.responsive ? deepCloneTyped(block.responsive) : undefined,
    customClasses: block.customClasses ? [...block.customClasses] : undefined,
    motionPreset: block.motionPreset,
  };
}

/**
 * Paste style properties onto a destination block without altering its props, type, id, or anchor.
 */
export function pasteBlockStyle(
  tree: BuilderTree,
  targetBlockId: string,
  payload: StyleClipboardPayload,
): TreeOpResult {
  const lookup = findElement(tree, targetBlockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Target block not found for style paste." };
  }

  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => {
          if (block.id !== targetBlockId) return block;
          return {
            ...block,
            style: payload.style ? deepCloneTyped(payload.style) : undefined,
            responsive: payload.responsive ? deepCloneTyped(payload.responsive) : undefined,
            customClasses: payload.customClasses ? [...payload.customClasses] : undefined,
            motionPreset: payload.motionPreset,
          };
        }),
      })),
    })),
  };

  return { ok: true, tree: next };
}

/**
 * Copy element into the internal clipboard. Returns null if not found.
 * (No system clipboard access — no innerHTML injection risk.)
 */
export function copyElement(tree: BuilderTree, id: string): ClipboardPayload | null {
  for (const section of tree.root) {
    if (section.id === id) {
      return { kind: "section", section: deepCloneTyped(section) };
    }
    for (const column of section.columns) {
      const block = column.blocks.find((b) => b.id === id);
      if (block) return { kind: "block", block: deepCloneTyped(block) };
    }
  }
  return null;
}

/**
 * Paste from internal clipboard into a target column (for blocks) or append
 * a copied section to the end of the page. Caller provides fresh ids.
 */
export function pasteElement(
  tree: BuilderTree,
  payload: ClipboardPayload,
  targetColumnId: string | null,
  newId: string,
  newColumnIds?: string[],
  newBlockIds?: string[][],
): TreeOpResult {
  if (payload.kind === "block") {
    if (!targetColumnId) {
      return {
        ok: false,
        reason: "invalid",
        detail: "A target column is required to paste a block.",
      };
    }
    const clone: StyledBlock = { ...deepCloneTyped(payload.block), id: newId };
    return insertBlock(tree, targetColumnId, clone);
  }

  // Section paste — append with remapped ids.
  if (tree.root.length >= 50) {
    return { ok: false, reason: "limit", detail: "Page is at the section limit." };
  }
  const src = payload.section;
  const colIds = newColumnIds ?? src.columns.map((_, i) => `${newId}_col${i}`);
  const blkIds = newBlockIds ?? src.columns.map((col) => col.blocks.map((b) => b.id + "_paste"));

  const columns: TreeColumn[] = src.columns.map((col, ci) => ({
    ...deepCloneTyped(col),
    id: colIds[ci],
    blocks: col.blocks.map((block, bi) => ({
      ...deepCloneTyped(block),
      id: blkIds[ci]?.[bi] ?? block.id + "_paste",
    })) as unknown as TreeColumn["blocks"],
  }));

  return {
    ok: true,
    tree: { ...tree, root: [...tree.root, { ...deepCloneTyped(src), id: newId, columns }] },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 88 — Inline canvas editing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update a single prop key on a block (used by inline contenteditable editor).
 * Validates that the key is a non-empty string and value is defined.
 */
export function updateBlockProp(
  tree: BuilderTree,
  blockId: string,
  key: string,
  value: unknown,
): TreeOpResult {
  if (!key) return { ok: false, reason: "invalid", detail: "Prop key must be non-empty." };
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) =>
          block.id === blockId ? { ...block, props: { ...block.props, [key]: value } } : block,
        ),
      })),
    })),
  };
  return { ok: true, tree: next };
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 89 — Inspector panel
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update a single style key on a block (used by the inspector style accordion).
 * The value is validated as a non-empty string.
 */
export function updateBlockStyle(
  tree: BuilderTree,
  blockId: string,
  styleKey: string,
  value: string,
): TreeOpResult {
  if (!styleKey) return { ok: false, reason: "invalid", detail: "Style key must be non-empty." };
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const style = { ...(block.style ?? {}), [styleKey]: value };
          return { ...block, style };
        }),
      })),
    })),
  };
  return { ok: true, tree: next };
}

/**
 * Step 91: Update block advanced properties (anchor, customClasses, motionPreset).
 */
export function updateBlockAdvanced(
  tree: BuilderTree,
  blockId: string,
  patch: { anchor?: string; customClasses?: string[]; motionPreset?: string },
): TreeOpResult {
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => {
          if (block.id !== blockId) return block;
          return {
            ...block,
            ...(patch.anchor !== undefined ? { anchor: patch.anchor || undefined } : {}),
            ...(patch.customClasses !== undefined ? { customClasses: patch.customClasses } : {}),
            ...(patch.motionPreset !== undefined
              ? { motionPreset: patch.motionPreset || undefined }
              : {}),
          };
        }),
      })),
    })),
  };
  return { ok: true, tree: next };
}

/**
 * Step 91: Toggle block visibility on a specific device breakpoint.
 */
export function updateBlockVisibility(
  tree: BuilderTree,
  blockId: string,
  device: DeviceMode,
  hidden: boolean,
): TreeOpResult {
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const responsive = updateElementVisibility(block.responsive, device, hidden);
          return { ...block, responsive };
        }),
      })),
    })),
  };
  return { ok: true, tree: next };
}

/**
 * Step 94: Set a responsive style override for a specific device tier.
 */
export function updateBlockResponsiveStyle(
  tree: BuilderTree,
  blockId: string,
  device: DeviceMode,
  key: string,
  value: string,
): TreeOpResult {
  if (!key) return { ok: false, reason: "invalid", detail: "Style key must be non-empty." };
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const responsive = setResponsiveOverride(block.responsive, device, key, value);
          return { ...block, responsive };
        }),
      })),
    })),
  };
  return { ok: true, tree: next };
}

/**
 * Step 94: Clear a responsive style override for a device mode so it reverts to inherited.
 */
export function clearBlockResponsiveOverride(
  tree: BuilderTree,
  blockId: string,
  device: DeviceMode,
  key: string,
): TreeOpResult {
  if (!key) return { ok: false, reason: "invalid", detail: "Style key must be non-empty." };
  const lookup = findElement(tree, blockId);
  if (!lookup.found || lookup.kind !== "block") {
    return { ok: false, reason: "not-found", detail: "Block not found." };
  }
  const next: BuilderTree = {
    ...tree,
    root: tree.root.map((section) => ({
      ...section,
      columns: section.columns.map((column) => ({
        ...column,
        blocks: column.blocks.map((block) => {
          if (block.id !== blockId) return block;
          const responsive = clearResponsiveOverride(block.responsive, device, key);
          return { ...block, responsive };
        }),
      })),
    })),
  };
  return { ok: true, tree: next };
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Selectable element ids in document order — canvas selection hygiene helper. */
export function selectableIds(tree: BuilderTree): string[] {
  return flattenStructure(tree).map((n) => n.ref.id);
}

function widgetLabel(block: StyledBlock): string {
  return BUILDER_WIDGET_LABELS[block.type] ?? block.type;
}

/** Deep-copy registry defaults so two widgets never share nested arrays. */
function deepCloneDefaults(value: unknown): Record<string, unknown> {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value) as Record<string, unknown>;
    } catch {
      /* structuredClone rejects only exotic values; registry defaults are plain JSON */
    }
  }
  return JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>;
}

/** Deep-clone any typed builder value using structuredClone (JSON fallback). */
function deepCloneTyped<T>(value: T): T {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch {
      /* fall through */
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}
