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
    expect(shell).toContain(
      'import { WorkspaceShellProvider } from "@/components/workspace-shell-context"',
    );
    expect(shell).toMatch(
      /return \(\s*<WorkspaceShellProvider>\s*<TeamShell>[\s\S]*?<TrialBanner \/>[\s\S]*?<section/,
    );
    expect(shell).not.toContain("LegacyDashboardShell");
  });

  // F-1 (pin retired 2026-11-28): this block previously pinned the
  // Locations table's source text (aria-label="Locations table" and
  // table class strings). The visual source-of-truth reconciliation
  // rewrote the route as a responsive directory, so the pin certified
  // wording that no longer exists while saying nothing about
  // behavior. The behavior it proxied — location content stays
  // contained in the viewport, rows render, and the editor is
  // keyboard-reachable — is now covered by real browser assertions
  // in tests/e2e/locations-containment.spec.ts. Rendered behavior
  // was verified by Codex from populated captures at five viewports
  // (docs/regressions.md, 2026-11-27 entry + 2026-11-28 resolution).
  // Do not re-pin UI behavior from source text.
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
