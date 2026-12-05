import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  APPROVED_FONT_WEIGHTS,
  FONT_ROLES,
  FONT_TOKENS,
  FORBIDDEN_COPY_PHRASES,
  FORBIDDEN_FONT_FAMILIES,
  TABULAR_ROLES,
  TYPE_SCALE,
  TYPE_SCALE_STEPS,
  TYPOGRAPHY_CONTRACT_VERSION,
  dataFigureFont,
  fontStackFor,
  fontTokenFor,
  isApprovedWeight,
  isForbiddenFamily,
  scaleVarFor,
  scanForbiddenPhrases,
  tabularDeclaration,
  tabularVarFor,
  typeScaleTokenBlock,
} from "../../src/lib/typography";

/* =========================================================================
 * Phase 2.2 — Typography Source of Truth static audit.
 *
 * This suite mechanically verifies that the codebase implements the contract
 * declared in `src/lib/typography.ts` 2.3.0 (TODO.md §2.2 + the QUE Workspace
 * Design contract, docs/WORKSPACE-DESIGN.md):
 *
 *   1. Sora / Manrope / JetBrains Mono are the ONLY approved shared families,
 *      with one sanctioned fallback stack per role.
 *   2. Every type-scale step is declared as a --que-scale-* token in
 *      styles.css, so an ad-hoc `font-size` outside the scale is drift.
 *   3. Tabular numerals exist ONLY inside declared data roles, and the
 *      stylesheet enforces every role.
 *   4. No forbidden family (Inter, Instrument, …) appears in any stack.
 *   5. Visible copy uses direct, action-based language — no jargon, no
 *      fabricated proof, no dark-pattern gating wording.
 *
 * The audit is pure (no browser, no build) so it runs in milliseconds and
 * can be pinned in CI on every pull request to `main`.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");

/** Strip CSS comments before auditing — comments may document drift without
 *  constituting a rule that renders on screen. */
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------------------------------------------------------------------------
 * Contract integrity — typography.ts itself must stay internally consistent.
 * --------------------------------------------------------------------------- */

describe("typography.ts contract integrity", () => {
  it("pins the contract version to 2.3.0", () => {
    expect(TYPOGRAPHY_CONTRACT_VERSION).toBe("2.3.0");
  });

  it("declares exactly the three sanctioned font roles", () => {
    expect(Object.keys(FONT_ROLES)).toEqual(["display", "body", "mono"]);
    expect(FONT_ROLES.display.family).toBe("Sora");
    expect(FONT_ROLES.body.family).toBe("Manrope");
    expect(FONT_ROLES.mono.family).toBe("JetBrains Mono");
  });

  it("gives every role a sane fallback stack ordered system-ui before generic", () => {
    for (const role of ["display", "body", "mono"] as const) {
      const stack = fontStackFor(role);
      const parts = stack.split(", ").map((p) => p.replace(/"/g, ""));
      expect(parts[0]).toBe(FONT_ROLES[role].family);
      // Every stack must carry a system face (system-ui for proportional,
      // ui-monospace for monospace) before the generic terminator so a
      // missing webfont degrades to a coherent text rhythm, never an alien
      // one.
      const generic = parts[parts.length - 1];
      expect(generic === "sans-serif" || generic === "monospace").toBe(true);
      const systemFace = role === "mono" ? "ui-monospace" : "system-ui";
      const sysIdx = parts.indexOf(systemFace);
      expect(sysIdx, `role ${role} lacks ${systemFace} in its fallback stack`).toBeGreaterThan(-1);
      expect(sysIdx).toBeLessThan(parts.length - 1);
    }
  });

  it("restricts every role to self-hosted weights only", () => {
    for (const role of ["display", "body", "mono"] as const) {
      for (const weight of FONT_ROLES[role].weights) {
        expect(isApprovedWeight(weight), `role ${role} declares unhosted weight ${weight}`).toBe(
          true,
        );
      }
    }
  });

  it("fontStackFor builds stacks through the role table, never ad hoc", () => {
    expect(fontStackFor("display")).toBe('"Sora", system-ui, -apple-system, sans-serif');
    expect(fontStackFor("body")).toBe('"Manrope", system-ui, -apple-system, sans-serif');
    expect(fontStackFor("mono")).toBe('"JetBrains Mono", ui-monospace, monospace');
  });

  it("the type scale covers every sanctioned surface job and is sorted small→large", () => {
    // The iteration order IS the scale order: strictly non-decreasing sizes,
    // so data-label (compact mono-adjacent) sits before label.
    expect(TYPE_SCALE_STEPS).toEqual([
      "meta",
      "data-label",
      "label",
      "tertiary",
      "body-sm",
      "body",
      "nav",
      "cta",
      "data",
      "body-lg",
      "object-title",
      "page-title-md",
      "page-title",
      "page-title-lg",
    ]);
    // Strict scale: sizes must be monotonically non-decreasing — the order of
    // TYPE_SCALE_STEPS is the reading order, so any size regression here is a
    // broken scale, not a design choice.
    const sizes = TYPE_SCALE_STEPS.map((s) => TYPE_SCALE[s].sizeRem);
    for (let i = 1; i < sizes.length; i++) {
      expect(
        sizes[i],
        `scale step ${TYPE_SCALE_STEPS[i]} is smaller than ${TYPE_SCALE_STEPS[i - 1]}`,
      ).toBeGreaterThanOrEqual(sizes[i - 1]);
    }
    // Every entry must name a sanctioned role and an approved weight.
    for (const step of TYPE_SCALE_STEPS) {
      const entry = TYPE_SCALE[step];
      expect(FONT_ROLES[entry.role]).toBeTruthy();
      expect(isApprovedWeight(entry.weight)).toBe(true);
      expect(entry.sizeRem).toBeGreaterThan(0);
      expect(entry.lineHeight).toBeGreaterThan(0);
    }
  });

  it("binds the Workspace Design contract roles to the scale (2.3.0)", () => {
    // Page title: Sora 30/700. Navigation: Manrope 14/500. CTA: Manrope
    // 14/600. Operational data: JetBrains Mono 14/500 tabular. Tertiary
    // metadata: Manrope 12/500. Object title: Manrope 16/600 (not the
    // v2.2.0 Sora 18/700).
    expect(TYPE_SCALE["page-title"]).toEqual({
      sizeRem: 1.875,
      lineHeight: 1.2,
      role: "display",
      weight: 700,
      letterSpacingEm: -0.02,
      tabular: false,
      surfaces: ["workspace"],
    });
    expect(TYPE_SCALE.nav).toMatchObject({ sizeRem: 0.875, role: "body", weight: 500 });
    expect(TYPE_SCALE.cta).toMatchObject({ sizeRem: 0.875, role: "body", weight: 600 });
    expect(TYPE_SCALE.data).toMatchObject({
      sizeRem: 0.875,
      role: "mono",
      weight: 500,
      tabular: true,
    });
    expect(TYPE_SCALE.tertiary).toMatchObject({ sizeRem: 0.75, role: "body", weight: 500 });
    expect(TYPE_SCALE["object-title"]).toMatchObject({
      sizeRem: 1,
      role: "body",
      weight: 600,
    });
  });

  it("only mono data roles may be tabular", () => {
    for (const step of TYPE_SCALE_STEPS) {
      const entry = TYPE_SCALE[step];
      if (entry.tabular) {
        expect(entry.role).toBe("mono");
      }
    }
  });

  it("scaleVarFor names every scale token with the sanctioned prefix", () => {
    for (const step of TYPE_SCALE_STEPS) {
      expect(scaleVarFor(step)).toMatch(/^--que-scale-[a-z-]+$/);
    }
    expect(scaleVarFor("object-title")).toBe("--que-scale-object-title");
    expect(scaleVarFor("page-title-lg")).toBe("--que-scale-page-title-lg");
  });

  it("typeScaleTokenBlock emits every step in contract order with version header", () => {
    const block = typeScaleTokenBlock();
    expect(block).toContain(TYPOGRAPHY_CONTRACT_VERSION);
    for (const step of TYPE_SCALE_STEPS) {
      expect(block).toContain(`${scaleVarFor(step)}-size:`);
      expect(block).toContain(`${scaleVarFor(step)}-lh:`);
      expect(block).toContain(`${scaleVarFor(step)}-tracking:`);
    }
  });

  it("declares exactly the seven sanctioned tabular numeral roles", () => {
    expect(TABULAR_ROLES).toEqual([
      "time",
      "id",
      "counter",
      "timestamp",
      "currency",
      "percent",
      "compact-status",
    ]);
    for (const role of TABULAR_ROLES) {
      expect(tabularVarFor(role)).toMatch(/^--que-tabular-[a-z-]+$/);
      expect(tabularDeclaration(role)).toBe(`${tabularVarFor(role)}: tabular-nums;`);
    }
  });

  it("dataFigureFont returns the mono tabular stack for data figures", () => {
    const figure = dataFigureFont("currency");
    expect(figure.font).toBe(fontStackFor("mono"));
    expect(figure.numeric).toBe("tabular-nums");
  });

  it("font tokens map roles to the sanctioned global CSS variables", () => {
    expect(fontTokenFor("display")).toBe("--que-font-display");
    expect(fontTokenFor("body")).toBe("--que-font-body");
    expect(fontTokenFor("mono")).toBe("--que-font-mono");
    for (const role of Object.keys(FONT_TOKENS) as Array<keyof typeof FONT_TOKENS>) {
      expect(FONT_TOKENS[role]).toMatch(/^--que-font-[a-z]+$/);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet implementation audit — styles.css must honor the contract.
 * --------------------------------------------------------------------------- */

describe("styles.css implements the typography contract", () => {
  it("declares the three global font tokens with sanctioned stacks", () => {
    expect(css).toContain('--que-font-display: "Sora", system-ui, -apple-system, sans-serif;');
    expect(css).toContain('--que-font-body: "Manrope", system-ui, -apple-system, sans-serif;');
    expect(css).toContain('--que-font-mono: "JetBrains Mono", ui-monospace, monospace;');
  });

  it("declares every type-scale step as --que-scale-* tokens", () => {
    for (const step of TYPE_SCALE_STEPS) {
      const size = TYPE_SCALE[step].sizeRem;
      expect(css, `missing scale step ${step}`).toContain(`${scaleVarFor(step)}-size: ${size}rem;`);
      expect(css, `missing scale lh for ${step}`).toContain(
        `${scaleVarFor(step)}-lh: ${TYPE_SCALE[step].lineHeight};`,
      );
    }
  });

  it("enforces every tabular numeral role in the stylesheet", () => {
    for (const role of TABULAR_ROLES) {
      expect(css, `missing tabular role ${role}`).toContain(tabularDeclaration(role));
    }
  });

  it("contains the Phase 2.2 governance comment naming the contract", () => {
    expect(css).toContain("Phase 2.2");
    expect(css).toContain(TYPOGRAPHY_CONTRACT_VERSION);
    expect(css).toContain("src/lib/typography.ts");
    expect(css).not.toContain("typography.v2.ts");
  });

  it("keeps operational stacks on the canonical tokens, not scoped aliases", () => {
    // The workspace renders on --que-font-* directly. The retired --ws-font-*
    // aliases must not be declared anywhere: a second alias layer is how
    // the workspace silently rendered a different face (the base remap
    // pointed --ws-font-mono at the body face outside Today). The audit
    // reads comments-stripped CSS so rule declarations are what is checked,
    // not governance prose.
    expect(cssNoComments).toContain(
      '--que-font-display: "Sora", system-ui, -apple-system, sans-serif;',
    );
    expect(cssNoComments).toContain(
      '--que-font-body: "Manrope", system-ui, -apple-system, sans-serif;',
    );
    expect(cssNoComments).toContain('--que-font-mono: "JetBrains Mono", ui-monospace, monospace;');
    expect(cssNoComments).not.toContain("--ws-font-display:");
    expect(cssNoComments).not.toContain("--ws-font-body:");
    expect(cssNoComments).not.toContain("--ws-font-mono:");
  });

  it("exposes the role-enforcing type utilities", () => {
    // .que-num is the only sanctioned inline marker for a tabular figure.
    const queNumStart = css.indexOf(".que-num {");
    expect(queNumStart).toBeGreaterThan(-1);
    const queNumEnd = css.indexOf("}", queNumStart);
    const queNum = css.slice(queNumStart, queNumEnd);
    expect(queNum).toContain("var(--que-font-mono)");
    expect(queNum).toContain("tabular-nums");
    // .que-data marks supporting data copy in the body face.
    expect(css).toContain(".que-data {");
  });

  it("keeps forbidden families out of the complete product stylesheet", () => {
    /* Phase 2.2 closes the competing marketing override. Every product
     * surface uses the same canonical role stacks, so any deprecated family
     * is a failure rather than a sanctioned exception. */
    const sanitized = cssNoComments;
    const forbiddenInStyles = FORBIDDEN_FONT_FAMILIES.filter((family) =>
      new RegExp(`\\b${family}\\b`, "i").test(sanitized),
    );
    expect(
      forbiddenInStyles,
      `forbidden families still present in operational styles.css: ${forbiddenInStyles.join(", ")}`,
    ).toEqual([] as string[]);
  });

  it("self-hosts all three sanctioned families with swap display", () => {
    for (const family of ["Sora", "Manrope", "JetBrains Mono"]) {
      const count = css
        .split(`@font-face`)
        .filter((part) => part.includes(`font-family: "${family}"`)).length;
      expect(count, `${family} has no self-hosted @font-face`).toBeGreaterThan(0);
    }
    // font-display: swap so text stays visible while the webfont loads.
    expect(css).toContain("font-display: swap;");
    // No third-party font CDN anywhere in the stylesheet.
    expect(css).not.toContain("fonts.googleapis");
    expect(css).not.toContain("fonts.gstatic");
  });
});

/* ---------------------------------------------------------------------------
 * Source audit — forbidden families and copy language must not exist in
 * authored product code (routes, components, lib).
 * --------------------------------------------------------------------------- */

describe("product source audit", () => {
  const PRODUCT_SOURCES = [
    new URL("../../src/routes/index.tsx", import.meta.url).pathname,
    new URL("../../src/components/marketing-page.tsx", import.meta.url).pathname,
    new URL("../../src/components/team-shell.tsx", import.meta.url).pathname,
    new URL("../../src/components/workspace-operational-home.tsx", import.meta.url).pathname,
    new URL("../../src/components/workspace-exception.tsx", import.meta.url).pathname,
    new URL("../../src/lib/features.functions.ts", import.meta.url).pathname,
  ];

  it("renders product sources with sanctioned font tokens only", () => {
    for (const path of PRODUCT_SOURCES) {
      const source = readFileSync(path, "utf8");
      const hit = isForbiddenFamily(source);
      expect(hit, `forbidden family "${hit}" found in ${path}`).toBeNull();
    }
  });

  it("rejects every forbidden copy phrase in product sources", () => {
    for (const path of PRODUCT_SOURCES) {
      const source = readFileSync(path, "utf8");
      const hits = scanForbiddenPhrases(source);
      expect(
        hits.map((h) => h.rule.phrase),
        `forbidden copy in ${path}`,
      ).toEqual([] as string[]);
    }
  });

  it("FORBIDDEN_COPY_PHRASES gives every rule a category and a replacement", () => {
    for (const rule of FORBIDDEN_COPY_PHRASES) {
      expect(rule.phrase.length).toBeGreaterThan(0);
      expect(["jargon", "dark-pattern", "fabricated-proof"]).toContain(rule.category);
      expect(rule.replacement.length).toBeGreaterThan(0);
      // The replacement must not itself contain the forbidden phrase.
      expect(rule.replacement.toLowerCase()).not.toContain(rule.phrase.toLowerCase());
    }
  });

  it("scanForbiddenPhrases finds every occurrence, case-insensitively", () => {
    const source = "UNLOCK your next level — upgrade to Unlock the workflow artifact";
    const hits = scanForbiddenPhrases(source);
    // "upgrade to unlock" (dark-pattern gate wording) and "workflow artifact"
    // — the two exact registered phrases present in the source.
    expect(hits.length).toBe(2);
    expect(hits.map((h) => h.rule.phrase).sort()).toEqual([
      "upgrade to unlock",
      "workflow artifact",
    ]);
  });

  it("isForbiddenFamily catches case and whole-word boundaries", () => {
    expect(isForbiddenFamily('"Sora", "Inter", system-ui')).toBe("Inter");
    expect(isForbiddenFamily('"InterSora", system-ui')).toBeNull(); // not a whole family
    expect(isForbiddenFamily("Hanken Grotesk; display")).toBe("Hanken Grotesk");
    expect(isForbiddenFamily('"Manrope", system-ui')).toBeNull();
  });
});
