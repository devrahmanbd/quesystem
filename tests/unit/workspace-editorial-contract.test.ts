import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("E4.2 editorial workspace contract", () => {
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

  it("defines a restrained editorial shell with bounded compact overrides", () => {
    const styles = read("src/styles.css");

    expect(styles).toContain("Editorial Workspace — minimal CMS-inspired authenticated shell");
    expect(styles).toContain("--ws-canvas: #f7f7f4");
    expect(styles).toContain('.que-workspace[data-density="compact"]');
    expect(styles).toContain(".workspace-density-control");
    expect(styles).toContain(".workspace-aurora");
  });
});
