import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("canonical dashboard shell containment", () => {
  it("provides the workspace-shell context at both the ready and pending dashboard boundaries", () => {
    const dashboard = read("src/routes/_authenticated/dashboard.tsx");

    expect(dashboard.match(/<WorkspaceShellProvider>/g)?.length).toBeGreaterThanOrEqual(2);
    expect(dashboard).toMatch(/<WorkspaceShellProvider>\s*<TeamShell>/);
  });

  it("keeps dashboard children content-only inside TeamShell and composes the canonical shell outside it", () => {
    const shell = read("src/components/dashboard-shell.tsx");

    expect(shell).toContain("const insideWorkspaceShell = useWorkspaceShell()");
    expect(shell).toMatch(/if \(insideWorkspaceShell\)[\s\S]*?<TrialBanner \/>[\s\S]*?<section/);
    expect(shell).toContain('import { TeamShell } from "@/components/team-shell"');
    expect(shell).toContain('import { WorkspaceShellProvider } from "@/components/workspace-shell-context"');
    expect(shell).toMatch(/return \(\s*<WorkspaceShellProvider>\s*<TeamShell>[\s\S]*?<TrialBanner \/>[\s\S]*?<section/);
    expect(shell).not.toContain("LegacyDashboardShell");
  });

  it("localizes Locations table width to its own keyboard-focusable horizontal scroller", () => {
    const locations = read("src/routes/_authenticated/dashboard.locations.tsx");

    expect(locations).toContain('className="min-w-0 overflow-x-auto rounded-lg border"');
    expect(locations).toContain('aria-label="Locations table"');
    expect(locations).toContain('className="w-full min-w-[46rem] text-sm"');
  });
});

describe("personal account shell continuity", () => {
  it("keeps account security inside CustomerShell without a second full-screen page plane", () => {
    const security = read("src/routes/_authenticated/account.security.tsx");

    expect(security).toMatch(/<CustomerShell>\s*<AccountSecurityContent \/>\s*<\/CustomerShell>/);
    expect(security).not.toContain("min-h-screen bg-[var(--qf-paper)]");
  });

  it("keeps the Reviews recovery states inside the same account shell as the happy path", () => {
    const reviews = read("src/routes/_authenticated/account.reviews.tsx");

    expect(reviews.match(/<CustomerShell>/g)).toHaveLength(3);
    expect(reviews).toContain('role="alert"');
  });
});
