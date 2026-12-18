import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("owner dashboard Stitch shell + stability", () => {
  it("dark charcoal shell is keyed on the route, never a post-mount :has() flip", () => {
    const nav = read("src/components/workspace-navigation.css");
    expect(nav).toContain('[data-owner-home="true"]');
    expect(nav).toContain("--shell-bg: #34363b");
    const home = read("src/components/business-home.css");
    expect(home).not.toContain(":has(.owner-overview)");
    expect(home).not.toContain("--shell-bg: #dfe3e8");
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain('data-owner-home={pathname === "/dashboard" ? "true" : undefined}');
  });

  it("loading placeholders reserve loaded geometry", () => {
    const home = read("src/components/business-home.css");
    expect(home).toContain(".owner-overview-skeleton");
    expect(home).toContain("min-height: 150px");
    const index = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(index).toContain("owner-overview-loading__band");
    expect(index).toContain("owner-overview-loading__grid");
  });

  it("workspace creation sends the browser timezone, not the UTC default", () => {
    const runway = read("src/components/owner-workspace-runway.tsx");
    expect(runway).toContain("Intl.DateTimeFormat().resolvedOptions().timeZone");
  });

  it("service breakdown is today; trend keeps the range; panels are next-4-hours and filter-scoped", () => {
    const reporting = read("src/lib/reporting.functions.ts");
    expect(reporting).toContain("groupToday(");
    const home = read("src/components/business-home.tsx");
    expect(home).toContain("now + 4 * 60 * 60 * 1000");
    expect(home).toContain("row.staffId === staffId");
    expect(home).toContain("row.locationId === locationId");
    expect(home).toContain("owner-overview-axis");
    expect(home).toContain("Export");
    const deck = read("src/lib/decision-deck.functions.ts");
    expect(deck).toContain("location_id");
  });

  it("header shows the company-timezone date; filters explain empty staff/locations", () => {
    const home = read("src/components/business-home.tsx");
    expect(home).toContain("owner-overview-date");
    expect(home).toContain("All staff (none yet)");
    expect(home).toContain("All locations (none yet)");
  });
});
