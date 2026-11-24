/**
 * Phase C follow-up-6 (shell worker) — static pins for the top-chrome
 * de-duplication (a) and the sidebar footer utility tint (g).
 *
 * Follows the repo's audit-test pattern (source-text probes): the fixes
 * layer hides the duplicated topbar identity where the sidebar rail is
 * visible, and the footer utility can never carry the active tint or a
 * second aria-current — so exactly one sidebar item is ever current,
 * determined by the route.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only code lines — comments (JSDoc, //, CSS block) are stripped. */
const codeOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n");

describe("follow-up-6 shell: one canonical workspace identity", () => {
  it("hides the topbar identity meta at the desktop breakpoint, where the sidebar rail is visible", () => {
    // The rail appears at lg (1024px): the mobile trigger and dock are
    // lg:hidden. At and above that width the sidebar identity block is the
    // canonical identity and the topbar meta is a verbatim duplicate.
    const fixes = codeOnly(read("src/styles/dashboard-fixes.css"));
    expect(fixes).toMatch(
      /@media \(min-width: 1024px\) \{\s*\.que-workspace \.workspace-topbar__context \{\s*display: none;\s*\}\s*\}/,
    );
  });

  it("keeps the topbar meta rendered for the no-sidebar layout, and the sidebar identity as the canonical home link", () => {
    // Below lg the rail is hidden behind the hamburger, so the topbar meta
    // stays: there it is the only persistent identity, not a duplicate.
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("workspace-topbar__meta");
    expect(shell).toContain('data-cluster-member="company-identity"');
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).toContain('className="workspace-sidebar-v2__identity"');
    expect(sidebar).toContain("{companyIdentityLabel}");
  });

  it("keeps the persona switcher in the topbar: a functional control, not an identity label", () => {
    // "Manage Acme Studio" is the switcher trigger naming the active
    // persona (manage <> customer); removing it would break switching for
    // dual-persona accounts. Book and Account are untouched.
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("PersonaSwitcher");
    expect(shell).toContain('data-cluster-member="account-profile-control"');
    const switcher = read("src/components/persona-switcher.tsx");
    expect(switcher).toContain("personaDisplayName(activePersona, envelope)");
  });
});

describe("follow-up-6 shell: sidebar footer utility never looks active", () => {
  it("the fixes layer strips the utility's persistent fill (the observed tint)", () => {
    // Root cause was NOT route matching: on /dashboard the utility is
    // inactive yet looked active, because the last-loaded theme layer in
    // src/styles.css paints it with a solid pale fill (#f5f7fb). The
    // fixes layer restores the unfilled treatment of an inactive row.
    const fixes = codeOnly(read("src/styles/dashboard-fixes.css"));
    expect(fixes).toMatch(
      /\.que-workspace \.workspace-sidebar-v2__utility \{\s*background: transparent;\s*border-color: color-mix\(in srgb, var\(--que-hairline\) 80%, transparent\);\s*\}/,
    );
    expect(fixes).not.toContain("#f5f7fb");
    // Hover/focus feedback survives: the fixes layer re-declares it, since
    // the base :hover rule ties on specificity and the later file would
    // otherwise win even on hover.
    expect(fixes).toContain(".que-workspace .workspace-sidebar-v2__utility:hover");
    expect(fixes).toContain(".workspace-sidebar-v2__sheet-footer .workspace-sidebar-v2__utility");
  });

  it("the utility is a plain anchor + navigate, never a router Link, so it can never carry aria-current", () => {
    // For managers the utility duplicates a nav destination ("Workspace
    // profile" -> /dashboard/profile). A TanStack Link forces
    // aria-current on its active route, which would duplicate the sidebar's
    // single current item there — the same reason the brand block and the
    // mobile dock are plain anchors + navigate.
    const sidebar = codeOnly(read("src/components/workspace-sidebar-v2.tsx"));
    expect(sidebar).toContain('className="workspace-sidebar-v2__utility"');
    expect(sidebar).not.toContain("to={utilityRoute");
    expect(sidebar).toContain("navigate({ to: utilityRoute");
    // Exactly one aria-current source remains in the file: the nav-list row.
    const occurrences = sidebar.split('aria-current={active ? "page" : undefined}').length - 1;
    expect(occurrences).toBe(1);
  });
});
