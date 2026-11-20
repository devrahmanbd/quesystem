/**
 * Phase C follow-up (perf) — first-paint contract.
 *
 * Measured baseline (preview :3131 @ d00aee0e, 1.6 Mbps / 150 ms RTT):
 * every page first painted content after ~15–19 s of blank white. The
 * SSR shell carries no visible content (the skip link is visually hidden
 * and the authenticated subtree is `ssr: false`), so nothing could paint
 * until the JS bundle finished downloading, parsing and hydrating. These
 * tests pin the two structural guarantees that fix the blank window:
 *
 *   1. RootShell renders a static boot skeleton that paints with the HTML
 *      itself (inline styles only — no JS, no stylesheet dependency) and
 *      is removed by React state once the client has mounted.
 *   2. No first-viewport font is preloaded that no visible first-viewport
 *      text uses (JetBrains Mono was preloaded on every page for a
 *      visually-hidden link and a demo pill — both now on the UI face).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const rootSource = readFileSync(join(process.cwd(), "src", "routes", "__root.tsx"), "utf8");
const stylesSource = readFileSync(join(process.cwd(), "src", "styles.css"), "utf8");

describe("boot skeleton (first paint)", () => {
  it("RootShell renders a static boot skeleton that paints with the HTML", () => {
    expect(rootSource).toContain("data-que-boot");
    // Inline styles only: the skeleton must not wait on the stylesheet.
    expect(rootSource).toContain('position: "fixed"');
    expect(rootSource).toContain('background: "#f8f8f6"');
    // Honest loading state, never fake content.
    expect(rootSource).toContain("Loading…");
    expect(rootSource).toContain('aria-hidden="true"');
  });

  it("the boot skeleton is removed by React state after mount (hydration-safe)", () => {
    expect(rootSource).toContain("useState(false)");
    expect(rootSource).toContain("setBooted(true)");
    expect(rootSource).toContain("{!booted && (");
    // No direct DOM removal: the node must stay in React's tree until the
    // state flip removes it, or a later RootShell re-render resurrects it.
    expect(rootSource).not.toContain('getElementById("que-boot")');
    expect(rootSource).not.toContain('querySelector("[data-que-boot]")');
  });

  it("a no-JavaScript visit is told the app needs JavaScript", () => {
    expect(rootSource).toContain("<noscript>");
    expect(rootSource).toContain("needs JavaScript enabled");
  });
});

describe("first-viewport mono font", () => {
  it("the visually-hidden skip link does not render in JetBrains Mono", () => {
    // The skip link is off-screen on every page, yet its mono font-family
    // made the browser download jetbrains-mono-500/600 on every visit.
    const skipBlock = stylesSource.slice(
      stylesSource.indexOf(".que-site-shell__skip {"),
      stylesSource.indexOf("}", stylesSource.indexOf(".que-site-shell__skip {")),
    );
    expect(skipBlock).not.toContain("que-font-mono");
    expect(skipBlock).toContain("font-family: inherit");
  });

  it("the home demo momentum pill does not render in JetBrains Mono", () => {
    // "6 upcoming" in the hero demo is UI text, not code — the design
    // direction wants tabular numerals on the UI face, never monospace.
    // The rule lives in the late theme layer of styles.css.
    const occurrences = [...stylesSource.matchAll(/\.workspace-momentum-signal \{[^}]*\}/g)].map(
      (m) => m[0],
    );
    expect(occurrences.length).toBeGreaterThan(0);
    for (const rule of occurrences) {
      expect(rule).not.toContain("ws-font-mono");
    }
  });
});
