import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const rootSource = readFileSync(join(process.cwd(), "src", "routes", "__root.tsx"), "utf8");
const stylesSource = readFileSync(join(process.cwd(), "src", "styles.css"), "utf8");

describe("first paint", () => {
  it("removes the branded boot overlay and loads app styles before first paint", () => {
    expect(rootSource).not.toContain("data-que-boot");
    expect(rootSource).toMatch(/href: appCss,\s*fetchPriority: "high"/);
    expect(rootSource).toContain("activateDeferredStylesheets");
    expect(rootSource).toContain("observeDeferredStylesheets");
  });

  it("a no-JavaScript visit is told the app needs JavaScript", () => {
    expect(rootSource).toContain("<noscript>");
    expect(rootSource).toContain("needs JavaScript enabled");
  });
});

describe("route stylesheets are deferred", () => {
  it("loads dashboard styles before first paint and keeps marketing route styles deferred", () => {
    const dashboardSource = readFileSync(
      join(process.cwd(), "src", "routes", "_authenticated", "dashboard.tsx"),
      "utf8",
    );
    const indexSource = readFileSync(join(process.cwd(), "src", "routes", "index.tsx"), "utf8");
    expect(dashboardSource).toMatch(/href: dashboardFixesCss,\s*fetchPriority: "high"/);
    expect(indexSource).toContain('media: "print"');
    expect(indexSource).toContain('"data-que-deferred-css": "true"');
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
