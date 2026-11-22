import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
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
  TEXT_COLORS,
  brandAxisForSignal,
  cssVarFor,
  isApprovedHex,
  semanticTokenBlock,
  softVarFor,
  textVarFor,
  tierDeclaration,
} from "../../src/lib/brand";

/* =========================================================================
 * Skin system v3.0 — Brand Source of Truth static audit.
 *
 * This suite mechanically verifies that `styles.css` implements the contract
 * declared in `src/lib/brand.ts` 3.0.0: every semantic axis exposes every
 * state tier as a global CSS variable, every value in the contract appears
 * in the stylesheet, no deleted v2.1 hex literal survives anywhere in
 * `src/`, and the §4.6 contrast ledger holds when recomputed from the
 * shipped values (never hard-coded ratios).
 *
 * The audit is pure (no browser, no build) so it runs in milliseconds and is
 * safe to pin in CI on every pull request to `main`.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const FIXES_PATH = new URL("../../src/styles/dashboard-fixes.css", import.meta.url).pathname;
const SRC_DIR = new URL("../../src", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");
const fixesCss = readFileSync(FIXES_PATH, "utf8");

/** WCAG relative luminance for an sRGB hex colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours. */
function contrastRatio(foreground: string, background: string): number {
  const l1 = luminance(foreground);
  const l2 = luminance(background);
  const [lighter, darker] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

/** Deleted v2.1 hexes — the contract §4.7 zero-match grep. */
const DELETED_HEX = [
  "#07111F", // v2.1 ink
  "#2F6BFF", // v2.1 action
  "#00BFC6", // v2.1 live (aqua)
  "#7C4DFF", // v2.1 energy (violet)
  "#4F46E5", // --que-primary indigo
  "#18181B", // zinc ink
  "#F7F9FC", // v2.1 canvas
  "#FF693C", // dark-block orange secondary
] as const;

function walkSrc(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkSrc(full, out);
    else out.push(full);
  }
  return out;
}

/* ---------------------------------------------------------------------------
 * Contract integrity — brand.ts itself must stay internally consistent.
 * --------------------------------------------------------------------------- */

describe("brand.ts contract integrity", () => {
  it("pins the contract version to 3.0.0", () => {
    expect(BRAND_CONTRACT_VERSION).toBe("3.0.0");
  });

  it("covers the same axis set in SEMANTIC_COLORS, SOFT_COLORS, and TEXT_COLORS", () => {
    expect(Object.keys(SEMANTIC_COLORS)).toEqual([...SEMANTIC_AXES]);
    expect(Object.keys(SOFT_COLORS)).toEqual([...SEMANTIC_AXES]);
    expect(Object.keys(TEXT_COLORS)).toEqual([...SEMANTIC_AXES]);
  });

  it("has no energy axis anywhere in the contract", () => {
    expect(SEMANTIC_AXES).not.toContain("energy");
    expect(NON_ACTION_AXES).not.toContain("energy");
    expect(Object.keys(SEMANTIC_COLORS)).not.toContain("energy");
    expect(Object.keys(SOFT_COLORS)).not.toContain("energy");
  });

  it("derives cssVarFor, softVarFor, and textVarFor names identically across consumers", () => {
    expect(cssVarFor("action")).toBe("--que-action");
    expect(cssVarFor("failure", "hover")).toBe("--que-failure-hover");
    expect(cssVarFor("completion", "disabled")).toBe("--que-completion-disabled");
    expect(softVarFor("risk")).toBe("--que-risk-soft");
    expect(textVarFor("risk")).toBe("--que-risk-text");
    expect(textVarFor("live")).toBe("--que-live-text");
    // Every axis+tier must produce a token rooted in --que- — no ad hoc names.
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        expect(cssVarFor(axis, tier)).toMatch(/^--que-[a-z]+(-[a-z]+)?$/);
      }
      expect(softVarFor(axis)).toMatch(/^--que-[a-z]+-soft$/);
      expect(textVarFor(axis)).toMatch(/^--que-[a-z]+-text$/);
    }
  });

  it("tierDeclaration emits the exact declaration the stylesheet must contain", () => {
    expect(tierDeclaration("action", "rest")).toBe("--que-action: #2E4BE6;");
    expect(tierDeclaration("attention", "pressed")).toBe("--que-attention-pressed: #BC2549;");
    expect(tierDeclaration("live", "disabled")).toBe(
      "--que-live-disabled: rgba(11, 138, 122, 0.4);",
    );
  });

  it("semanticTokenBlock lists every axis, tier, soft, and text in contract order", () => {
    const block = semanticTokenBlock();
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        expect(block).toContain(tierDeclaration(axis, tier));
      }
      expect(block).toContain(`${softVarFor(axis)}: ${SOFT_COLORS[axis]};`);
      expect(block).toContain(`${textVarFor(axis)}: ${TEXT_COLORS[axis]};`);
    }
    expect(block).toContain("Brand Source of Truth");
    expect(block).toContain(BRAND_CONTRACT_VERSION);
  });

  it("isApprovedHex accepts contract values regardless of case or hash", () => {
    expect(isApprovedHex("#2E4BE6")).toBe(true);
    expect(isApprovedHex("2e4be6")).toBe(true);
    expect(isApprovedHex("D92D32")).toBe(true);
    expect(isApprovedHex(" #0B8A7A ")).toBe(true);
    expect(isApprovedHex("#DEADBEEF")).toBe(false);
    expect(isApprovedHex("whichever")).toBe(false);
  });

  it("rejects every deleted v2.1 hex from the approved set", () => {
    for (const hex of DELETED_HEX) {
      expect(isApprovedHex(hex), `${hex} must not be approved`).toBe(false);
    }
  });

  it("recomputes the §4.6 contrast ledger from the shipped values (never hard-coded ratios)", () => {
    // Normal text ≥ 4.5:1; large text ≥ 3:1. Every pair the contract asserts
    // is checked by computation here, so a value change that breaks AA
    // fails this test instead of silently shipping.
    const pairs: [string, string, number, string][] = [
      [RAW_PALETTE.ink, "#FFFFFF", 4.5, "ink on white"],
      [RAW_PALETTE.ink, RAW_PALETTE.canvas, 4.5, "ink on canvas"],
      [RAW_PALETTE.muted, "#FFFFFF", 4.5, "ink-muted on white"],
      [RAW_PALETTE.subtle, "#FFFFFF", 4.5, "ink-subtle on white"],
      ["#FFFFFF", RAW_PALETTE.action, 4.5, "white on action"],
      ["#FFFFFF", RAW_PALETTE.actionHover, 4.5, "white on action-hover"],
      ["#FFFFFF", RAW_PALETTE.failure, 4.5, "white on failure"],
      ["#FFFFFF", RAW_PALETTE.completion, 4.5, "white on completion"],
      [RAW_PALETTE.onInk, RAW_PALETTE.ink, 4.5, "on-ink on rail"],
      [RAW_PALETTE.onInkMuted, RAW_PALETTE.ink, 4.5, "on-ink-muted on rail"],
      [RAW_PALETTE.onInkFaint, RAW_PALETTE.ink, 4.5, "on-ink-faint on rail"],
      [RAW_PALETTE.actionInk, RAW_PALETTE.ink, 4.5, "action-ink on rail"],
      [RAW_PALETTE.action, RAW_PALETTE.actionSoft, 4.5, "action on action-soft"],
    ];
    for (const [fg, bg, floor, label] of pairs) {
      expect(contrastRatio(fg, bg), `${label}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(floor);
    }
    // Every status `text` variant on its `soft` background.
    for (const axis of SEMANTIC_AXES) {
      expect(
        contrastRatio(TEXT_COLORS[axis], SOFT_COLORS[axis]),
        `${axis} text on ${axis} soft`,
      ).toBeGreaterThanOrEqual(4.5);
    }
    // Filled status chips use the `text` variant as the fill: white on the
    // text variant must pass (this is what makes the NOW/attention chips
    // legal — white on the `rest` hues would fail for live/attention).
    for (const axis of SEMANTIC_AXES) {
      expect(
        contrastRatio("#FFFFFF", TEXT_COLORS[axis]),
        `white on ${axis} text (filled chip)`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet implementation audit — styles.css must honor the contract.
 * --------------------------------------------------------------------------- */

describe("styles.css implements the brand contract", () => {
  it("exposes every axis+tier as a global --que-* token (contract §4)", () => {
    for (const axis of SEMANTIC_AXES) {
      for (const tier of AXIS_TIERS) {
        const token = cssVarFor(axis, tier);
        // The token must appear as a declaration in a stylesheet rule.
        expect(css).toContain(`${token}:`);
      }
    }
  });

  it("exposes every soft background tier and every text tier", () => {
    for (const axis of SEMANTIC_AXES) {
      expect(css).toContain(`${softVarFor(axis)}:`);
      expect(css).toContain(`${textVarFor(axis)}:`);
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
      expect(lower, `missing text tier for ${axis}: ${TEXT_COLORS[axis]}`).toContain(
        TEXT_COLORS[axis].toLowerCase(),
      );
    }
  });

  it("contains the v3.0 governance comment naming the contract", () => {
    expect(css).toContain("QUE Brand Source of Truth");
    expect(css).toContain(BRAND_CONTRACT_VERSION);
    expect(css).toContain("src/lib/brand.ts");
  });

  it("rejects hex literals that are not in the approved set inside the v3.0 semantic block", () => {
    // The global semantic alias block is the contract surface: every hue
    // authored inside it MUST come from `src/lib/brand.ts` (APPROVED_HEX).
    // Older surfaces (.que-landing, .que-public, markdown, syntax themes)
    // declare their own palettes in pre-v3.0 scopes — they are
    // baseline-locked and audited separately by PHASE1_HEX_ALLOWLIST below so
    // that v3.0 does not silently re-authorize palette drift elsewhere.
    const blockStart = css.indexOf("QUE Brand Source of Truth (version 3.0.0)");
    expect(blockStart, "v3.0 governance comment missing from styles.css").toBeGreaterThan(-1);
    // The semantic block ends before the separately governed 2026 product
    // palette. Using its explicit boundary avoids accidentally auditing later
    // product-page colors as v3.0 aliases merely because they precede the
    // first global --background declaration.
    const blockEnd = css.indexOf("2026-08-17 redesign — Palette progression", blockStart + 1);
    expect(blockEnd, "v3.0 semantic-block boundary missing from styles.css").toBeGreaterThan(
      blockStart,
    );
    const block = css.slice(blockStart, blockEnd);
    const hexLiterals = block.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
    const unique = new Set(hexLiterals.map((h) => h.toUpperCase()));
    const unapproved = [...unique].filter((hex) => !isApprovedHex(hex));
    expect(
      unapproved,
      `unapproved hex in v3.0 semantic block: ${unapproved.join(", ")}`,
    ).toEqual([] as string[]);
  });

  it("keeps pre-v3.0 legacy scopes from growing the palette", () => {
    // Baseline-locked scopes: any NEW hex literal added to these legacy
    // surfaces fails this audit so palette drift stays impossible.
    // Baseline snapshot (v3.0): every hex literal present in the
    // pre-v3.0 scopes of styles.css, MINUS the eight deleted v2.1 hexes
    // (which the zero-match test below forbids everywhere). The audit only
    // fails when a NEW hue appears — approved contract values are still
    // accepted anywhere.
    const PHASE1_HEX_ALLOWLIST = new Set(
      [
        // :root marketing palette + shadcn defaults (pre-v3.0)
        "#52525B",
        "#71717A",
        "#A1A1AA",
        "#E4E4E7",
        "#D4D4D8",
        "#F4F4F5",
        "#FCFCFC",
        "#4338CA",
        "#1A1C1C",
        "#F9F9F9",
        // :root destructive/neutral accents already present pre-v3.0
        "#AF3003",
        "#EEEEEE",
        "#45474B",
        "#F3F3F4",
        "#BA1A1A",
        "#E2E2E2",
        "#C6C6CC",
        "#C2C6D3",
        // .dark inversion palette — REMOVED in v3.0; only values that also
        // occur in surviving scopes stay listed (none of the dark-only
        // values below may reappear: #121315, #F0F1F1, #1D1F22, #2A2C30,
        // #FF693C, #FF5252, #2F3134).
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
        "#7D8BA0",
        "#087A80",
        "#ECFDF3",
        "#FFE4E4",
        "#E6EDF7",
        "#D9FFFD",
        "#BAF6F2",
        "#AFF5B4",
        "#FFF5F5",
        "#FFF4ED",
        "#F2CC60",
        // aurora shimmer keyframes + workspace brand derivations
        "#8794A7",
        "#34435A",
        "#EEF3FB",
        // service form + public proof accents
        "#FFF9EB",
        "#8A4B06",
        // AA contrast floor repair on --que-ink-subtle (was #71717A)
        "#62626B",
      ].map((h) => h.toUpperCase()),
    );
    // Legacy is the stylesheet that existed before the v3.0 semantic
    // source-of-truth block. Later public and workspace layers are deliberately
    // governed by their own current component and palette contracts; treating
    // every subsequently introduced page palette as historical drift makes
    // this baseline check both false and unmaintainable.
    const blockStart = css.indexOf("QUE Brand Source of Truth (version 3.0.0)");
    expect(blockStart, "v3.0 governance comment missing from styles.css").toBeGreaterThan(-1);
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

  it("has no deleted v2.1 hex anywhere in src/ (contract §4.7 zero-match grep)", () => {
    const pattern = new RegExp(DELETED_HEX.join("|"), "i");
    const hits: string[] = [];
    for (const file of walkSrc(SRC_DIR)) {
      let content: string;
      try {
        content = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      if (pattern.test(content)) hits.push(file);
    }
    expect(hits, `deleted v2.1 hex survives in: ${hits.join(", ")}`).toEqual([] as string[]);
  });

  it("has no energy tokens, no --que-primary, no zinc surface-1/4, and no .dark block", () => {
    // v3.0 KEEPS --que-surface-2/3 as the re-valued tonal ladder
    // (#EDEDE8 / #DFDFD8); only the zinc -1 (white) and -4 (darkest zinc)
    // are deleted. Token absence is checked as declarations/usages, not
    // as words inside explanatory comments.
    for (const sheet of [css, fixesCss]) {
      expect(sheet).not.toContain("--que-energy:");
      expect(sheet).not.toContain("var(--que-energy");
      expect(sheet).not.toContain("--que-primary:");
      expect(sheet).not.toContain("var(--que-primary");
      expect(sheet).not.toContain("--que-surface-1:");
      expect(sheet).not.toContain("var(--que-surface-1");
      expect(sheet).not.toContain("--que-surface-4:");
      expect(sheet).not.toContain("var(--que-surface-4");
      expect(sheet).not.toContain("--qp-shine");
    }
    expect(css).toContain("--que-surface-2: #edede8;");
    expect(css).toContain("--que-surface-3: #dfdfd8;");
    expect(css).not.toContain(".dark {");
    expect(fixesCss).not.toContain(".dark {");
    // The .dark token-override values are gone with the block.
    expect(css).not.toContain("--secondary: #ff693c");
  });

  it("declares the v3.0 radii and shadow ladder (§5.2, §6)", () => {
    const expected: Record<string, string> = {
      "--que-radius-xs": "6px",
      "--que-radius-sm": "8px",
      "--que-radius-md": "10px",
      "--que-radius-lg": "12px",
      "--que-radius-xl": "16px",
      "--que-radius-2xl": "20px",
      "--que-radius-full": "999px",
      "--que-shadow-1":
        "0 1px 2px rgba(11, 23, 40, 0.06), 0 1px 3px rgba(11, 23, 40, 0.04)",
      "--que-shadow-2":
        "0 8px 24px rgba(11, 23, 40, 0.12), 0 2px 8px rgba(11, 23, 40, 0.08)",
      "--que-shadow-3":
        "0 24px 64px rgba(11, 23, 40, 0.20), 0 4px 16px rgba(11, 23, 40, 0.10)",
    };
    for (const [token, value] of Object.entries(expected)) {
      expect(css, `missing ${token}`).toContain(`${token}: ${value}`);
    }
  });

  it("audits every required light, contrast, transparency, and disabled hook (no dark scope)", () => {
    const findings = auditBrandStateCoverage(css);
    expect(
      findings,
      findings.map((finding) => `${finding.state}: ${finding.detail}`).join("\n"),
    ).toEqual([]);
    expect(BRAND_STATE_SCOPES).toHaveLength(6);
    expect(BRAND_STATE_SCOPES.map((scope) => scope.name)).not.toContain("dark");
  });

  it("keeps state-aware focus values inside the approved palette", () => {
    for (const value of ["#003BBD", "#8FA9FF"]) {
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
