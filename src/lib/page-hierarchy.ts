import { z } from "zod";

/**
 * Page hierarchy validation (TODO.md steps 60 & 70).
 *
 * Pure, testable core for the updatePageLayoutSettings server fn: given a
 * parent map (pageId → current parentId) for the company, validates a proposed
 * parent change — self-parent, cycles, and runaway depth are rejected with
 * named reasons. The server fn walks the same rule against the live table.
 */

export const LayoutSettingsInput = z.object({
  pageId: z.string().uuid(),
  parentId: z.string().uuid().nullable(),
  menuOrder: z.number().int().min(0).max(9999),
  template: z.enum(["blank", "landing", "about", "contact", "blog_index"]),
});

export type HierarchyCheck =
  | { ok: true }
  | { ok: false; reason: "self-parent" | "cycle" | "too-deep" | "unknown-parent" };

export const MAX_PAGE_DEPTH = 10;

export function validatePageHierarchy(
  parentMap: Readonly<Record<string, string | null>>,
  pageId: string,
  newParentId: string | null,
): HierarchyCheck {
  if (newParentId === null) return { ok: true };
  if (newParentId === pageId) return { ok: false, reason: "self-parent" };
  if (!(newParentId in parentMap)) return { ok: false, reason: "unknown-parent" };

  let cursor: string | null = newParentId;
  for (let depth = 0; cursor && depth < MAX_PAGE_DEPTH; depth++) {
    if (cursor === pageId) return { ok: false, reason: "cycle" };
    cursor = parentMap[cursor] ?? null;
  }
  if (cursor) return { ok: false, reason: "too-deep" };
  return { ok: true };
}

/** Depth of a page in the hierarchy (root = 1); cycle-safe by depth cap. */
export function hierarchyDepth(
  parentMap: Readonly<Record<string, string | null>>,
  pageId: string,
): number {
  let depth = 1;
  let cursor: string | null = parentMap[pageId] ?? null;
  while (cursor && depth <= MAX_PAGE_DEPTH) {
    depth += 1;
    cursor = parentMap[cursor] ?? null;
  }
  return depth;
}
