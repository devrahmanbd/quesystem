import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("workspace visual-system contract", () => {
  it("keeps density as a closed, personal browser-storage preference with a safe default", () => {
    const foundation = read("src/components/workspace-foundation.tsx");

    expect(foundation).toContain('export type WorkspaceDensity = "comfortable" | "compact"');
    expect(foundation).toContain('const DENSITY_PREFERENCE_KEY = "que-workspace-density"');
    expect(foundation).toContain('if (typeof window === "undefined") return "comfortable"');
    expect(foundation).toContain(
      'if (value === null || value === "comfortable") return "comfortable"',
    );
    expect(foundation).toContain('if (value === "compact") return "compact"');
    expect(foundation).toContain("workspace.dataset.density = readWorkspaceDensityPreference()");
    expect(foundation).not.toContain("createServerFn");
    expect(foundation).not.toContain("supabase");
  });

  it("exposes the preference from the account menu without coupling it to route authority", () => {
    const shell = read("src/components/team-shell.tsx");

    expect(shell).toContain('aria-label="Workspace view"');
    expect(shell).toContain('aria-label="Content density"');
    expect(shell).toContain('updateWorkspaceDensity("comfortable")');
    expect(shell).toContain('updateWorkspaceDensity("compact")');
    expect(shell).toContain("persistWorkspaceDensityPreference(density)");
    expect(shell).not.toContain("permissionForPath(density)");
  });

  it("defines the scoped Prism Control shell with bounded compact overrides", () => {
    const styles = read("src/styles.css");

    expect(styles).toContain("Que Workspace — subscriber management scope");
    expect(styles).toContain("This scope belongs exclusively to /dashboard through TeamShell.");
    // Workspace Design contract: the Signal Atlas palette is retired;
    // the scoped shell renders on the canonical --que-* values.
    expect(styles).toContain("Workspace Design contract (brand.ts 2.1.0)");
    expect(styles).toContain("--que-canvas: #f7f9fc");
    expect(styles).toContain("--que-action: #2f6bff");
    expect(styles).toContain("QUE Prism Control foundation 1.1.0");
    expect(styles).toContain('.que-workspace[data-density="compact"]');
    expect(styles).toContain(".workspace-sidebar-v2__route:focus-visible");
    expect(styles).toContain(".workspace-sidebar-v2__mobile-trigger");
    expect(styles).toContain(".workspace-aurora");
  });
});
