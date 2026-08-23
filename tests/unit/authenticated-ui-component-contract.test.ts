import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("authenticated Signal Atlas component contract", () => {
  it("keeps navigation chrome semantic and gated by the existing workspace shell", () => {
    const shell = read("src/components/team-shell.tsx");

    expect(shell).toContain("WorkspaceSidebarV2");
    expect(shell).toContain("workspace-sidebar-v2");
    expect(shell).toContain("workspace-topbar--sidebar");
    expect(shell).toContain("workspace-mobile-dock");
    expect(shell).toContain("hasVerifiedWorkspaceAccess && (");
    expect(shell).toContain("usePermissions({ enabled: hasVerifiedWorkspaceAccess })");
    expect(shell).toContain("permissionForPath(to)");
    expect(shell).toContain("!permissionsLoading && !permissionsError");
  });

  it("uses shared status, workbench, and owner-first form hooks rather than route-local color treatments", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    const runway = read("src/components/owner-workspace-runway.tsx");

    expect(bookings).toContain("workspace-status-select--confirmed");
    expect(bookings).toContain("workspace-control-bar");
    expect(bookings).toContain("workspace-booking-table");
    expect(bookings).not.toContain("bg-blue-500/15");
    expect(runway).toContain("workspace-runway__form workspace-form");
    expect(runway).toContain('data-prism-zone="action-stack"');
  });

  it("preserves a reduced-motion rule while defining shared responsive navigation and control styles", () => {
    const styles = read("src/styles.css");

    expect(styles).toContain("Signal Atlas — authenticated component-system extension");
    expect(styles).toContain(".workspace-account-menu");
    expect(styles).toContain(".workspace-status-select");
    expect(styles).toContain(".workspace-mobile-dock__link.is-active::before");
    expect(styles).toContain("@media (prefers-reduced-motion: reduce)");
    expect(styles).toContain("--card: var(--ws-surface-raised)");
    expect(styles).toContain("--muted-foreground: var(--ws-muted)");
    expect(styles).toContain("color-scheme: dark");
  });
});
