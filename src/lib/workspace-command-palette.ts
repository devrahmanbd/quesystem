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

const ALIASES: Record<string, string[]> = {
  "/dashboard/locations": ["branch", "branches", "location", "site"],
  "/dashboard/staff": ["team", "staff", "people", "employees"],
  "/dashboard/bookings": ["appointments", "appointment", "booking"],
  "/dashboard/calendar": ["schedule", "diary"],
  "/dashboard/availability": ["hours", "opening hours", "roster"],
  "/dashboard/services": ["treatments", "menu"],
  "/dashboard/settings": ["workspace settings", "preferences"],
};

/** Match label, path, or a plain-language alias, case-insensitive. */
export function filterPaletteEntries(
  entries: readonly CommandPaletteEntry[],
  query: string,
): CommandPaletteEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...entries];
  return entries.filter(
    (entry) =>
      entry.label.toLowerCase().includes(needle) ||
      entry.to.toLowerCase().includes(needle) ||
      (ALIASES[entry.to] ?? []).some((alias) => alias.includes(needle)),
  );
}
