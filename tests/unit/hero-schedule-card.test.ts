/**
 * Phase C follow-up-2 (Worker 1, hero clipping): the home hero's Schedule
 * card badges read as sliced mid-row on live staging.
 *
 * Measured root cause (preview :3141, fe323eb7 baseline): NOT geometric
 * overflow — every descendant rect sits 25px inside the card edge at
 * 1025-1919 (real and fallback fonts), and the live-served CSS hashes are
 * identical to the preview build. The visible cut is the panel's ruled
 * background: the repeating-linear-gradient draws one rule every 4.15rem
 * (66.4px); at 1440 the 132.8px rule crosses the first row's "Confirmed"
 * badge (116.4-144.4px from the card top) and the 199.2px rule crosses the
 * second row's badge, so the badges read as sliced mid-row. The demo is an
 * illustration, so its Schedule panel takes a flat paper surface (the
 * product dashboard keeps its ruled paper), and its run-sheet rows wrap at
 * every width so a too-wide right cluster reflows instead of ever being
 * clipped by the card's overflow:hidden.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("hero demo Schedule card badges are never sliced", () => {
  const css = read("src/styles/marketing-v3.css");

  it("gives the demo Schedule panel a flat paper surface (no ruled lines)", () => {
    const block = css.match(
      /\.mkt-demo\.que-workspace \.workspace-panel--schedule \{[^}]*\}/,
    );
    expect(block).not.toBeNull();
    expect(block![0]).toContain("background-image: none !important");
    expect(block![0]).toContain("background-color: var(--dr-workspace-paper, #fffefa) !important");
  });

  it("lets the demo run-sheet rows wrap at every width and keeps full panel padding", () => {
    const blocks = css.match(/\.mkt-demo \.workspace-run-sheet-row \{[^}]*\}/g);
    expect(blocks).not.toBeNull();
    expect(blocks).toHaveLength(1);
    expect(blocks![0]).toContain("flex-wrap: wrap");
    expect(blocks![0]).toContain("margin-inline: 0");
  });

  it("keeps the 1025-1200 band to workline wrap + atlas stack only", () => {
    const band = css.match(
      /@media \(min-width: 1025px\) and \(max-width: 1200px\) \{[\s\S]*?\n\}/,
    );
    expect(band).not.toBeNull();
    expect(band![0]).toContain(".workspace-workline");
    expect(band![0]).toContain(".workspace-deck__atlas");
    expect(band![0]).not.toContain("workspace-run-sheet-row");
  });

  it("gives the second badge the same pill shape as the status badge (demo only)", () => {
    // Follow-up-3 polish: the status badge is a pill (999px radius,
    // 1.75rem min-height, 0.25rem 0.625rem padding) while the action
    // beside it was unpill'd plain text. In the demo the action takes
    // the same pill geometry on a quiet surface. Scoped to .mkt-demo
    // so the product's run-sheet rows are untouched.
    const block = css.match(
      /\.mkt-demo \.workspace-run-sheet-row__action \{[^}]*\}/,
    );
    expect(block).not.toBeNull();
    expect(block![0]).toContain("border-radius: 999px");
    expect(block![0]).toContain("min-height: 1.75rem");
    expect(block![0]).toContain("display: inline-flex");
    // Same geometry as the status badge beside it: a later
    // .workspace-status rule overrides the base pill padding to
    // 0.1875rem 0.375rem at 0.625rem, so the action matches the
    // badge's computed values, not the base pill's.
    expect(block![0]).toContain("padding: 0.1875rem 0.375rem");
    expect(block![0]).toContain("font-size: 0.625rem");
  });
});

describe("footer copyright keeps its spaces", () => {
  it("uses explicit JSX spaces around the year (bare JSX spaces are fragile)", () => {
    const footer = read("src/components/que-site-footer.tsx");
    expect(footer).toContain('&copy;{" "}{currentYear}{" "}Qubickle, Inc.');
  });
});
