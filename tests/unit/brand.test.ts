import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  APPROVED_HEX,
  BRAND_STATE_SCOPES,
  auditBrandStateCoverage,
  AXIS_TIERS,
  BRAND_CONTRACT_VERSION,
  NON_ACTION_AXES,
  RAW_PALETTE,
  SEMANTIC_AXES,
  SEMANTIC_COLORS,
  SOFT_COLORS,
  brandAxisForSignal,
  cssVarFor,
  isApprovedHex,
  semanticTokenBlock,
  softVarFor,
  tierDeclaration,
} from "../../src/lib/brand";

/* =========================================================================
 * Phase 2.1 — Brand Source of Truth static audit.
 *
 * This suite mechanically verifies that `styles.css` implements the contract
 * declared in `src/lib/brand.ts` 2.1.0: every semantic axis exposes every
 * state tier as a global CSS variable, every value in the contract appears
 * in the stylesheet, and no unapproved hex literal quietly lives in the CSS.
 *
 * The audit is pure (no browser, no build) so it runs in milliseconds and is
 * safe to pin in CI on every pull request to `main`.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");

/* ---------------------------------------------------------------------------
 * Contract integrity — brand.ts itself must stay internally consistent.
 * --------------------------------------------------------------------------- */

describe("brand.ts contract integrity", () => {
  it("pins the contract version to 2.1.0", () => {
    expect(BRAND_CONTRACT_VERSION).toBe("2.1.0");
  });

  it("covers the same axis set in SEMANTIC_COLORS and SOFT_COLORS", () => {
    expect(Object.keys(SEMANTIC_COLORS)).toEqual([...SEMANTIC_AXES]);
    expect(Object.keys(SOFT_COLORS)).toEqual([...SEMANTIC_AXES]);
  });

  it("derives cssVarFor and softVarFor names identically across consumers", () => {
    expect(cssVarFor("action")).toBe("--que-action");
    expect(cssVarFor("failure", "hover")).toBe("--que-failure-hover");
    expect(cssVarFor("completion", "disabled")).toBe("--que-completion-disabled");
    expect(softVarFor("risk")).toBe("--que-risk-soft");
    // Every axis+tier must produce a token rooted in --que- — no ad hoc names.
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        expect(cssVarFor(axis, tier)).toMatch(/^--que-[a-z]+(-[a-z]+)?$/);
      }
      expect(softVarFor(axis)).toMatch(/^--que-[a-z]+-soft$/);
    }
  });

  it("tierDeclaration emits the exact declaration the stylesheet must contain", () => {
    expect(tierDeclaration("action", "rest")).toBe("--que-action: #2F6BFF;");
    expect(tierDeclaration("energy", "pressed")).toBe("--que-energy-pressed: #5B2FD4;");
    expect(tierDeclaration("live", "disabled")).toBe(
      "--que-live-disabled: rgba(0, 191, 198, 0.4);",
    );
  });

  it("semanticTokenBlock lists every axis and tier in contract order", () => {
    const block = semanticTokenBlock();
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        expect(block).toContain(tierDeclaration(axis, tier));
      }
      expect(block).toContain(softVarFor(axis));
    }
    expect(block).toContain("Brand Source of Truth");
    expect(block).toContain(BRAND_CONTRACT_VERSION);
  });

  it("isApprovedHex accepts contract values regardless of case or hash", () => {
    expect(isApprovedHex("#2F6BFF")).toBe(true);
    expect(isApprovedHex("2f6bff")).toBe(true);
    expect(isApprovedHex("E5484D")).toBe(true);
    expect(isApprovedHex(" #00BFC6 ")).toBe(true);
    expect(isApprovedHex("#DEADBEEF")).toBe(false);
    expect(isApprovedHex("whichever")).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet implementation audit — styles.css must honor the contract.
 * --------------------------------------------------------------------------- */

describe("styles.css implements the brand contract", () => {
  it("exposes every axis+tier as a global --que-* token (Phase 2.1 §2.1)", () => {
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        const token = cssVarFor(axis, tier);
        // The token must appear as a declaration in a stylesheet rule.
        expect(css).toContain(`${token}:`);
      }
    }
  });

  it("exposes every soft background tier", () => {
    for (const axis of SEMANTIC_AXES) {
      expect(css).toContain(`${softVarFor(axis)}:`);
    }
  });

  it("renders every contract value into the stylesheet with exact colors", () => {
    // CSS authoring uses lowercase hex; the contract table is uppercase — the
    // audit normalizes both before comparing so capitalization is never a
    // source of false drift failures.
    const lower = css.toLowerCase();
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        const value = SEMANTIC_COLORS[axis][tier].toLowerCase();
        expect(
          lower,
          `missing ${tier} tier value for ${axis}: ${SEMANTIC_COLORS[axis][tier]}`,
        ).toContain(value);
      }
      expect(lower, `missing soft tier for ${axis}: ${SOFT_COLORS[axis]}`).toContain(
        SOFT_COLORS[axis].toLowerCase(),
      );
    }
  });

  it("contains the Phase 2.1 governance comment naming the contract", () => {
    expect(css).toContain("Phase 2.1");
    expect(css).toContain(BRAND_CONTRACT_VERSION);
    expect(css).toContain("src/lib/brand.ts");
  });

  it("rejects hex literals that are not in the approved set inside the Phase 2.1 semantic block", () => {
    // The new global semantic alias block is the contract surface: every hue
    // authored inside it MUST come from `src/lib/brand.ts` (APPROVED_HEX).
    // Older surfaces (.que-landing, .que-public, .dark, markdown, syntax
    // themes) declare their own palettes in pre-Phase-2.1 scopes — they are
    // baseline-locked and audited separately by PHASE1_HEX_ALLOWLIST below so
    // that Phase 2.1 does not silently re-authorize palette drift elsewhere.
    const blockStart = css.indexOf("Phase 2.1 — QUE Brand Source of Truth");
    expect(blockStart, "Phase 2.1 governance comment missing from styles.css").toBeGreaterThan(-1);
    // The semantic block ends before the separately governed 2026 product
    // palette. Using its explicit boundary avoids accidentally auditing later
    // product-page colors as Phase 2.1 aliases merely because they precede the
    // first global --background declaration.
    const blockEnd = css.indexOf("2026-08-17 redesign — Palette progression", blockStart + 1);
    expect(blockEnd, "Phase 2.1 semantic-block boundary missing from styles.css").toBeGreaterThan(
      blockStart,
    );
    const block = css.slice(blockStart, blockEnd);
    const hexLiterals = block.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
    const unique = new Set(hexLiterals.map((h) => h.toUpperCase()));
    const unapproved = [...unique].filter((hex) => !isApprovedHex(hex));
    expect(
      unapproved,
      `unapproved hex in Phase 2.1 semantic block: ${unapproved.join(", ")}`,
    ).toEqual([] as string[]);
  });

  it("keeps pre-Phase-2.1 legacy scopes from growing the palette", () => {
    // Baseline-locked scopes: any NEW hex literal added to these legacy
    // surfaces fails this audit so palette drift stays impossible.
    // Baseline snapshot (Phase 2.1): every hex literal present in the
    // pre-Phase-2.1 scopes of styles.css. The audit only fails when a NEW
    // hue appears — approved contract values are still accepted anywhere.
    const PHASE1_HEX_ALLOWLIST = new Set(
      [
        // :root marketing palette + shadcn defaults (pre-Phase 2.1)
        "#18181B",
        "#52525B",
        "#71717A",
        "#A1A1AA",
        "#E4E4E7",
        "#D4D4D8",
        "#F4F4F5",
        "#FCFCFC",
        "#4F46E5",
        "#4338CA",
        "#1A1C1C",
        "#F9F9F9",
        // :root destructive/neutral accents already present pre-Phase 2.1
        "#AF3003",
        "#EEEEEE",
        "#45474B",
        "#F3F3F4",
        "#BA1A1A",
        "#E2E2E2",
        "#C6C6CC",
        "#C2C6D3",
        // .dark inversion palette
        "#121315",
        "#F0F1F1",
        "#1D1F22",
        "#2A2C30",
        "#FF693C",
        "#FF5252",
        "#2F3134",
        // .que-landing marketing palette
        "#FAFBFC",
        "#F4F6F9",
        "#E8ECF1",
        "#D6DDE6",
        "#0F172A",
        "#475569",
        "#94A3B8",
        "#CBD5E1",
        "#3B82F6",
        "#2563EB",
        "#60A5FA",
        // .que-public marketing palette
        // R16 §5 — deep marketing canvas (motion-colors.ts MATERIAL_TOKENS)
        "#070B14",
        "#17253B",
        "#5B6B82",
        "#718198",
        "#EDF2F9",
        "#D9E3F0",
        "#B77912",
        "#76869B",
        "#314158",
        "#142652",
        "#201747",
        "#F4F7FC",
        "#BCD0FF",
        "#B9CEFF",
        "#65DCE0",
        "#FFC0D0",
        "#BDCEFF",
        "#FFC3D2",
        "#F7F9FF",
        "#F9FBFE",
        "#BFF6D7",
        "#FFD0DC",
        "#EDF3FB",
        // @theme inline custom colors (shadcn theme tokens)
        "#181D26",
        "#FDFAF5",
        "#C6C6CC",
        "#2B4F2B",
        // .hljs + prose syntax/markdown theme (isolated presentation layer)
        "#C9D1D9",
        "#FF7B72",
        "#D2A8FF",
        "#79C0FF",
        "#A5D6FF",
        "#FFA657",
        "#8B949E",
        "#7EE787",
        "#FFDCD7",
        "#67060C",
        "#1F6FEB",
        "#033A16",
        // .que-workspace status derivations (Phase 1.2/1.3 scopes)
        "#EEF3F9",
        "#7D8BA0",
        "#087A80",
        "#ECFDF3",
        "#FFE4E4",
        "#E6EDF7",
        "#EAF0FF",
        "#D9FFFD",
        "#BAF6F2",
        "#AFF5B4",
        "#FFF5F5",
        "#FFF4ED",
        "#F2CC60",
        "#E8FBFB",
        "#FFF7E5",
        "#EBFAF2",
        "#FFF0F0",
        "#FFF0F4",
        // aurora shimmer keyframes + workspace brand derivations
        "#8794A7",
        "#34435A",
        "#003BBD",
        "#EEF3FB",
        "#FDF2F4",
        // service form + public proof accents
        "#FFF9EB",
        "#8A4B06",
        // AA contrast floor repair on --que-ink-subtle (was #71717A)
        "#62626B",
      ].map((h) => h.toUpperCase()),
    );
    // Legacy is the stylesheet that existed before the Phase 2.1 semantic
    // source-of-truth block. Later public and workspace layers are deliberately
    // governed by their own current component and palette contracts; treating
    // every subsequently introduced page palette as historical drift makes
    // this baseline check both false and unmaintainable.
    const blockStart = css.indexOf("Phase 2.1 — QUE Brand Source of Truth");
    expect(blockStart, "Phase 2.1 governance comment missing from styles.css").toBeGreaterThan(-1);
    const legacy = css.slice(0, blockStart);
    const hexLiterals = legacy.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
    const unique = new Set(hexLiterals.map((h) => h.toUpperCase()));
    const drifted = [...unique].filter(
      (hex) => !PHASE1_HEX_ALLOWLIST.has(hex) && !isApprovedHex(hex),
    );
    expect(
      drifted,
      `legacy-scope palette drift (new hex introduced): ${drifted.join(", ")}`,
    ).toEqual([] as string[]);
  });

  it("audits every required light, dark, contrast, transparency, and disabled hook", () => {
    const findings = auditBrandStateCoverage(css);
    expect(
      findings,
      findings.map((finding) => `${finding.state}: ${finding.detail}`).join("\n"),
    ).toEqual([]);
    expect(BRAND_STATE_SCOPES).toHaveLength(7);
  });

  it("keeps state-aware focus and surface values inside the approved palette", () => {
    for (const value of ["#142133", "#1D2B40", "#5F8CFF", "#003BBD"]) {
      expect(isApprovedHex(value)).toBe(true);
    }
  });

  it("RAW_PALETTE values are all approved", () => {
    for (const value of Object.values(RAW_PALETTE)) {
      expect(isApprovedHex(value), `RAW_PALETTE value ${value} not approved`).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Signal-to-brand binding audit — data health must never contradict color.
 * --------------------------------------------------------------------------- */

describe("brandAxisForSignal binding", () => {
  it("maps every Phase 1.3 signal class to its governing axis", () => {
    expect(brandAxisForSignal("attention")).toBe("attention");
    expect(brandAxisForSignal("risk")).toBe("risk");
    expect(brandAxisForSignal("handled")).toBe("completion");
    expect(brandAxisForSignal("live")).toBe("live");
    expect(brandAxisForSignal("fault")).toBe("attention"); // watch-only muted coral
  });

  it("throws loudly on an unknown signal class instead of defaulting to action", () => {
    expect(() => brandAxisForSignal("unknown" as never)).toThrow(/unknown signal class/);
  });

  it("never resolves any signal class to the action axis", () => {
    // Action is reserved for commit/creation/nav/focus — a workspace signal
    // must never pull that hue out of context.
    for (const klass of ["attention", "risk", "handled", "live", "fault"] as const) {
      expect(brandAxisForSignal(klass)).not.toBe("action");
    }
  });

  it("forbids non-action axes from being CTAs", () => {
    expect(NON_ACTION_AXES).not.toContain("action");
    expect(NON_ACTION_AXES.length).toBe(SEMANTIC_AXES.length - 1);
  });
});
