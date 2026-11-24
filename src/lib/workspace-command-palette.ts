/**
 * Workspace command palette — pure entry filter (no React imports).
 *
 * The component (`src/components/workspace-command-palette.tsx`) is the
 * keyboard-only jump surface; this module is the unit-tested half, kept
 * importable from `tests/unit` without pulling in the router.
 */

export type CommandPaletteEntry = {
  to: string;
  label: string;
  staged: boolean;
};

/** Match label or path, case-insensitive; empty query returns all entries. */
export function filterPaletteEntries(
  entries: readonly CommandPaletteEntry[],
  query: string,
): CommandPaletteEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...entries];
  return entries.filter(
    (entry) =>
      entry.label.toLowerCase().includes(needle) || entry.to.toLowerCase().includes(needle),
  );
}
