/**
 * Type declarations for the per-icon modules of `@hugeicons/core-free-icons`.
 *
 * The pack ships JavaScript only for its per-icon files (no `.d.ts`), so
 * importing a glyph is a TS7016 without this declaration — the baseline
 * carried 104 of them, one per dynamic glyph import. Each per-icon module
 * default-exports the glyph payload (`IconSvgElement`) that `HugeiconsIcon`
 * renders; this declaration states exactly that, nothing more. It is a
 * type declaration, not a suppression: no `@ts-ignore`,
 * `@ts-expect-error`, or `@ts-nocheck` anywhere.
 */
declare module "@hugeicons/core-free-icons/*" {
  import type { IconSvgElement } from "@hugeicons/react";
  const icon: IconSvgElement;
  export default icon;
}
