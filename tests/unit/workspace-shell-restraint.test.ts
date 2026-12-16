import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { filterPaletteEntries } from "../../src/lib/workspace-command-palette";

/**
 * Workspace shell restraint — contract 5.0.0 (2026-11-22 redesign).
 *
 * Pins the two shell defects closed:
 * - F4: the owner rail exposed Locations, Leads, Content, Pages, Billing
 *   (and more) beyond the agreed composition. Owner-directed Stitch
 *   composition (2026-12-13): the rail is exactly Home, Calendar,
 *   Bookings, Recovery, Services, Customers, Team, Availability, with
 *   Workspace settings separated as the sidebar footer utility. Locations
 *   and Reports left primary navigation in that round.
 * - F2: the persona menu rendered internal invariant identifiers
 *   ("namedLabels, deferredVisibility, …") as user-facing text.
 *
 * The removed destinations remain live, guard-registered routes — this file
 * pins the rail only, never the routes. Locations/Reports stay reachable by
 * direct URL, the settings hub, and the command palette.
 */

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

const MVP_NAV = [
  'to: "/dashboard"',
  'to: "/dashboard/calendar"',
  'to: "/dashboard/bookings"',
  'to: "/dashboard/recovery"',
  'to: "/dashboard/services"',
  'to: "/dashboard/customers"',
  'to: "/dashboard/staff"',
  'to: "/dashboard/availability"',
] as const;

/** Destinations that must never appear as rail links again. */
const BEYOND_MVP_NAV = [
  "/dashboard/reports",
  "/dashboard/inbox",
  "/dashboard/meetings",
  "/dashboard/locations",
  "/dashboard/leads",
  "/dashboard/content",
  "/dashboard/cms",
  "/dashboard/pages",
  "/dashboard/forms",
  "/dashboard/newsletter",
  "/dashboard/embed",
  "/dashboard/billing",
  "/dashboard/integrations",
  "/dashboard/profile",
] as const;

describe("shell restraint (F4)", () => {
  const teamShell = read("src/components/team-shell.tsx");

  it("declares exactly the MVP destinations in the rail link table", () => {
    for (const link of MVP_NAV) expect(teamShell).toContain(link);
    // The link table holds eight entries and nothing else: count the `to: "`
    // occurrences inside the teamLinks literal.
    const table = teamShell.slice(
      teamShell.indexOf("const teamLinks: TeamLink[]"),
      teamShell.indexOf("];", teamShell.indexOf("const teamLinks: TeamLink[]")),
    );
    expect(table.match(/to: "\/dashboard[^"]*"/g)).toHaveLength(8);
  });

  it("carries no beyond-MVP destination in the rail link table", () => {
    const table = teamShell.slice(
      teamShell.indexOf("const teamLinks: TeamLink[]"),
      teamShell.indexOf("];", teamShell.indexOf("const teamLinks: TeamLink[]")),
    );
    for (const path of BEYOND_MVP_NAV) {
      expect(table).not.toContain(`to: "${path}"`);
    }
  });

  it("keeps Settings separated: footer utility, not a nav item", () => {
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).toContain("Workspace settings");
    const table = teamShell.slice(
      teamShell.indexOf("const teamLinks: TeamLink[]"),
      teamShell.indexOf("];", teamShell.indexOf("const teamLinks: TeamLink[]")),
    );
    expect(table).not.toContain("/dashboard/profile");
  });

  it("keeps staged capabilities out of the daily rail", () => {
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    // No staged section in the rail: capability discovery lives in the
    // command palette, not in daily navigation. The sidebar takes no
    // staged prop and renders no staged section or preview copy.
    expect(sidebar).not.toContain("workspace-sidebar-v2__group--staged");
    expect(sidebar).not.toContain("stagedLinks");
    expect(sidebar).not.toContain("Not yet live");
    // And staged entries never enter the daily link table.
    const table = teamShell.slice(
      teamShell.indexOf("const teamLinks: TeamLink[]"),
      teamShell.indexOf("];", teamShell.indexOf("const teamLinks: TeamLink[]")),
    );
    expect(table).not.toContain("/dashboard/communications");
    expect(table).not.toContain("/dashboard/agent");
    expect(table).not.toContain("/dashboard/mcp");
    // The staged destinations still exist as guard-registered routes and
    // stay discoverable through the command palette, owner-only, listed
    // by name with no internal marker — discovery, not daily nav. The
    // contract forbids internal labels such as "STAGED" in the UI.
    expect(teamShell).toContain("visibleStagedLinks");
    expect(teamShell).toContain("isManager");
    expect(teamShell).toContain('to: "/dashboard/communications"');
    expect(teamShell).toContain('to: "/dashboard/agent"');
    expect(teamShell).toContain('to: "/dashboard/mcp"');
    const palette = read("src/components/workspace-command-palette.tsx");
    expect(palette).not.toContain("staged-tag");
    expect(palette).not.toContain(">Staged<");
  });
});

describe("persona menu honesty (F2)", () => {
  it("never renders internal invariant identifiers as user-facing text", () => {
    const switcher = read("src/components/persona-switcher.tsx");
    expect(switcher).not.toContain("PERSONA_SWITCHER_INVARIANTS");
    expect(switcher).not.toContain("switcherInv");
    expect(switcher).not.toContain('join(", ")');
    // The identifiers themselves must not appear as rendered copy.
    expect(switcher).not.toContain("namedLabels");
    expect(switcher).not.toContain("deferredVisibility");
    // The contract constant itself is untouched — still pinned in
    // persona-context.ts and its tests.
    const contract = read("src/lib/persona-context.ts");
    expect(contract).toContain('"namedLabels"');
    expect(contract).toContain('"deferredVisibility"');
  });
});

describe("command palette", () => {
  it("opens on Cmd/Ctrl+K and renders a dialog, never a header button", () => {
    const palette = read("src/components/workspace-command-palette.tsx");
    expect(palette).toContain('event.key.toLowerCase() === "k"');
    expect(palette).toContain('role="dialog"');
    expect(palette).toContain("Jump to a workspace page");
    const teamShell = read("src/components/team-shell.tsx");
    expect(teamShell).toContain("<WorkspaceCommandPalette");
    // No header button: the cluster stays the three governed members.
    expect(teamShell).not.toContain("workspace-command-palette__trigger");
  });

  it("filters entries by label or path, case-insensitively", () => {
    const entries = [
      { to: "/dashboard", label: "Home", staged: false },
      { to: "/dashboard/customers", label: "Customers", staged: false },
      { to: "/dashboard/agent", label: "QUE Agent", staged: true },
    ];
    expect(filterPaletteEntries(entries, "")).toHaveLength(3);
    expect(filterPaletteEntries(entries, "cust")).toEqual([entries[1]]);
    expect(filterPaletteEntries(entries, "AGENT")).toEqual([entries[2]]);
    expect(filterPaletteEntries(entries, "/dashboard/c")).toEqual([entries[1]]);
    expect(filterPaletteEntries(entries, "zzz")).toEqual([]);
  });
});
