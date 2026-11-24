/**
 * Phase C follow-up-3 (Worker C, polish): the account menu's "Workspace
 * view" density control shipped with no CSS at all — the Comfortable /
 * Compact radio buttons were bare inline buttons with no gap, padding,
 * or border, so they rendered jammed together ("ComfortableCompact").
 * The control now has its own separated section in the menu with two
 * spaced, bordered buttons and a visible selected state.
 *
 * Phase C follow-up-4 (Worker B, display): the buttons were still
 * squeezed — the 208px menu (w-52) forced 82px buttons (flex: 1 1 0,
 * min-width: 0) while "Comfortable" measures 79px at 13px/600, so the
 * label overflowed its 64px content box and sat 7px past the pill's
 * right border. The menu is now wide enough for the labels, the buttons
 * size to their content instead of shrinking below it, and the padding
 * gives the label real space inside the pill.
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
    expect(buttonBody).toContain("padding: 0.375rem 0.75rem;");
    expect(buttonBody).toContain("border: 1px solid var(--que-hairline);");
    expect(buttonBody).toContain("border-radius: 0.5rem;");
  });

  it("separates the preference group from the menu items above it", () => {
    const block = css.split(".workspace-account-menu__preference {")[1];
    expect(block).toBeDefined();
    const body = block.split("}")[0];
    expect(body).toContain("border-top: 1px solid var(--que-hairline);");
    expect(body).toContain("gap: 0.375rem;");
  });

  it("shows which density is selected", () => {
    expect(css).toContain(".workspace-density-control button.is-selected {");
    const block = css.split(".workspace-density-control button.is-selected {")[1];
    expect(block.split("}")[0]).toContain("background: var(--que-action-soft);");
  });
});

describe("density buttons fit their labels (follow-up-4)", () => {
  const css = read("src/styles.css");
  const shell = read("src/components/team-shell.tsx");

  it("sizes buttons to their content instead of shrinking below it", () => {
    // flex: 1 1 0 + min-width: 0 forced both buttons to exactly half the
    // control (82px in the 208px menu) while "Comfortable" is 79px wide,
    // so the label overflowed the pill. With a content-sized base and the
    // automatic minimum size, a button can never squeeze its own label.
    const buttonBlock = css.split(".workspace-density-control button {")[1];
    expect(buttonBlock).toBeDefined();
    const buttonBody = buttonBlock.split("}")[0];
    expect(buttonBody).toContain("flex: 1 1 auto;");
    expect(buttonBody).not.toContain("min-width: 0;");
  });

  it("gives the label comfortable horizontal space inside the pill", () => {
    // 8px sides left the 79px "Comfortable" label with no room at all
    // once the button was squeezed; 12px sides is the comfortable pad.
    const buttonBlock = css.split(".workspace-density-control button {")[1];
    expect(buttonBlock).toBeDefined();
    const buttonBody = buttonBlock.split("}")[0];
    expect(buttonBody).toContain("padding: 0.375rem 0.75rem;");
    expect(buttonBody).toContain("white-space: nowrap;");
  });

  it("makes the menu wide enough for both labels side by side", () => {
    // w-52 (208px) left a 170px control: two 82px buttons for a 79px
    // label. w-64 (256px) leaves a 220px control, so both content-sized
    // buttons fit with room to grow.
    expect(shell).toContain("workspace-account-menu absolute right-0 mt-2 w-64 ");
    expect(shell).not.toContain("workspace-account-menu absolute right-0 mt-2 w-52 ");
  });
});
