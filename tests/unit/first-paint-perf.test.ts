/**
 * Phase C follow-up (perf) — first-paint contract, updated by follow-up 2.
 *
 * Measured baseline (preview :3131 @ d00aee0e, 1.6 Mbps / 150 ms RTT):
 * every page first painted content after ~15–19 s of blank white. The
 * SSR shell carries no visible content (the skip link is visually hidden
 * and the authenticated subtree is `ssr: false`), so nothing could paint
 * until the JS bundle finished downloading, parsing and hydrating. These
 * tests pin the structural guarantees that fix the blank window:
 *
 *   1. RootShell renders a static boot skeleton that paints with the HTML
 *      itself (inline styles only — no JS, no stylesheet dependency).
 *   2. No first-viewport font is preloaded that no visible first-viewport
 *      text uses (JetBrains Mono was preloaded on every page for a
 *      visually-hidden link and a demo pill — both now on the UI face).
 *
 * Follow-up 2 (hard reload): the skeleton was in the served HTML but
 * still never painted on a hard reload — measured throttled (preview
 * :3143 @ fe323eb7, cache disabled): skeleton in the DOM at ~220 ms,
 * first paint at 13,380 ms, the 906 KB app stylesheet's responseEnd at
 * 13,247 ms. A render-blocking stylesheet in <head> blocks ALL painting,
 * inline styles included. The added guarantees:
 *
 *   3. Every stylesheet is deferred (`media="print"` + the deferred-CSS
 *      marker) so it can never block first paint; the deferred-stylesheet
 *      module swaps it to `media="all"` once loaded.
 *   4. The boot skeleton lifts only once the sheets are applied AND the
 *      router has resolved the first navigation — removing it on mount
 *      re-opens the blank window between hydration and the route chunk /
 *      auth resolving on `ssr: false` routes. A 30 s safety net lifts it
 *      regardless, so a hung loader or sheet can never strand it.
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

  it("the app stylesheet is deferred so it cannot block first paint", () => {
    expect(rootSource).toContain('media: "print"');
    expect(rootSource).toContain('"data-que-deferred-css": "true"');
    expect(rootSource).toContain('fetchPriority: "high"');
    expect(rootSource).toContain("activateDeferredStylesheets");
    expect(rootSource).toContain("observeDeferredStylesheets");
  });

  it("the boot skeleton lifts only once CSS is applied and the router is idle", () => {
    expect(rootSource).toContain("cssReady");
    expect(rootSource).toContain('routerStatus !== "idle"');
    expect(rootSource).toContain("requestAnimationFrame");
    expect(rootSource).toContain("setBooted(true)");
    expect(rootSource).toContain("{!booted && (");
    // No direct DOM removal: the node must stay in React's tree until the
    // state flip removes it, or a later RootShell re-render resurrects it.
    expect(rootSource).not.toContain('getElementById("que-boot")');
    expect(rootSource).not.toContain('querySelector("[data-que-boot]")');
  });

  it("a hung loader or sheet can never leave a permanent skeleton", () => {
    expect(rootSource).toContain("30_000");
  });

  it("a no-JavaScript visit is told the app needs JavaScript", () => {
    expect(rootSource).toContain("<noscript>");
    expect(rootSource).toContain("needs JavaScript enabled");
  });
});

describe("route stylesheets are deferred", () => {
  it("dashboard fixes and marketing sheets never block first paint", () => {
    const dashboardSource = readFileSync(
      join(process.cwd(), "src", "routes", "_authenticated", "dashboard.tsx"),
      "utf8",
    );
    const indexSource = readFileSync(join(process.cwd(), "src", "routes", "index.tsx"), "utf8");
    for (const source of [dashboardSource, indexSource]) {
      expect(source).toContain('media: "print"');
      expect(source).toContain('"data-que-deferred-css": "true"');
    }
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
