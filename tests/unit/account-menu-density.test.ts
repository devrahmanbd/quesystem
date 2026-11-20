/**
 * Phase C follow-up-3 (Worker C, polish): the account menu's "Workspace
 * view" density control shipped with no CSS at all — the Comfortable /
 * Compact radio buttons were bare inline buttons with no gap, padding,
 * or border, so they rendered jammed together ("ComfortableCompact").
 * The control now has its own separated section in the menu with two
 * spaced, bordered buttons and a visible selected state.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("account menu workspace-view density control is spaced", () => {
  const css = read("src/styles.css");
  const shell = read("src/components/team-shell.tsx");

  it("keeps the two density options in the account menu", () => {
    expect(shell).toContain('aria-label="Workspace view"');
    expect(shell).toContain("workspace-density-control");
    expect(shell).toContain("Comfortable");
    expect(shell).toContain("Compact");
  });

  it("lays the density buttons out side by side with a gap", () => {
    const block = css.split(".workspace-density-control {")[1];
    expect(block).toBeDefined();
    const body = block.split("}")[0];
    expect(body).toContain("display: flex;");
    expect(body).toContain("gap: 0.375rem;");
    // Buttons are real controls, not bare text: padding + border.
    const buttonBlock = css.split(".workspace-density-control button {")[1];
    expect(buttonBlock).toBeDefined();
    const buttonBody = buttonBlock.split("}")[0];
    expect(buttonBody).toContain("padding: 0.375rem 0.5rem;");
    expect(buttonBody).toContain("border: 1px solid var(--ws-border);");
    expect(buttonBody).toContain("border-radius: 0.5rem;");
  });

  it("separates the preference group from the menu items above it", () => {
    const block = css.split(".workspace-account-menu__preference {")[1];
    expect(block).toBeDefined();
    const body = block.split("}")[0];
    expect(body).toContain("border-top: 1px solid var(--ws-border);");
    expect(body).toContain("gap: 0.375rem;");
  });

  it("shows which density is selected", () => {
    expect(css).toContain(".workspace-density-control button.is-selected {");
    const block = css.split(".workspace-density-control button.is-selected {")[1];
    expect(block.split("}")[0]).toContain("background: var(--ws-action-soft);");
  });
});
