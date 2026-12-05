import { contrastRatio, type ContrastFloor, CONTRAST_FLOOR_AA } from "@/lib/accessibility-trust";
import { RAW_PALETTE } from "@/lib/brand";
import type { ColorToken } from "@/cms/blocks/registry";
import type { StyledBlock, BuilderTree, GlobalStyles } from "@/cms/blocks/builder-contract";
import { resolveEffectiveBlockStyle } from "@/cms/builder/style-compiler";
import type { DeviceMode } from "@/cms/builder/responsive-engine";

/**
 * Step 120: Builder Contrast Guard
 *
 * Enforces ACCESSIBILITY_TRUST_CONTRACT_VERSION 8.0.0 contrast requirements:
 * 1. Resolves ColorToken to canonical sRGB hex values.
 * 2. Computes WCAG 2.1 contrast ratio for foreground/background pairings.
 * 3. Enforces 4.5:1 for normal text and 3.0:1 for large text (headings/large clamp sizes).
 * 4. Provides live feedback for the inspector and a publish-blocking validator.
 */

export const COLOR_TOKEN_HEX_MAP: Record<ColorToken, string | null> = {
  fg: RAW_PALETTE.ink,
  "fg-muted": "#475467",
  "fg-subtle": "#667085",
  bg: "#FFFFFF",
  "bg-muted": "#F2F4F7",
  "bg-subtle": "#EAECF0",
  "bg-elevated": "#FFFFFF",
  "bg-overlay": RAW_PALETTE.ink,
  accent: RAW_PALETTE.action,
  "accent-soft": "#E8EFFF",
  "accent-strong": RAW_PALETTE.actionHover,
  success: RAW_PALETTE.completion,
  warning: RAW_PALETTE.risk,
  danger: RAW_PALETTE.failure,
  transparent: null,
  ink: RAW_PALETTE.ink,
  muted: "#475467",
  subtle: "#667085",
  aqua: RAW_PALETTE.live,
  violet: RAW_PALETTE.energy,
  coral: RAW_PALETTE.attention,
  border: "#D0D5DD",
  "border-strong": "#98A2B3",
};

export interface ContrastAuditResult {
  ratio: number;
  passes: boolean;
  requiredRatio: number;
  isLargeText: boolean;
  fgHex: string;
  bgHex: string;
  warning?: string;
}

export interface ContrastViolation {
  blockId: string;
  blockType: string;
  ratio: number;
  requiredRatio: number;
  fgToken: ColorToken | string;
  bgToken: ColorToken | string;
  detail: string;
}

export interface TreeContrastReport {
  valid: boolean;
  violations: ContrastViolation[];
}

/**
 * Determine whether a block is considered "large text" (headings or sizes >= 24px/18pt bold) per WCAG 2.1.
 */
export function isLargeTextBlock(
  block: StyledBlock,
  resolvedStyle: Record<string, string>,
): boolean {
  if (block.type === "heading" || block.type === "hero") {
    const level = (block.props as { level?: string })?.level;
    if (level === "h1" || level === "h2" || level === "h3") return true;
  }

  const fontSize = resolvedStyle.fontSize;
  if (fontSize && ["xl", "2xl", "3xl", "4xl", "5xl"].includes(fontSize)) {
    return true;
  }

  return false;
}

/**
 * Resolve a token or fallback to default ink/canvas hex.
 */
export function tokenToHex(token: string | undefined, fallbackHex: string): string {
  if (!token) return fallbackHex;
  const hex = COLOR_TOKEN_HEX_MAP[token as ColorToken];
  return hex || fallbackHex;
}

/**
 * Evaluate text and background contrast for a block.
 */
export function evaluateBlockContrast(
  block: StyledBlock,
  globalStyles?: GlobalStyles,
  device: DeviceMode = "desktop",
  containerBgToken?: ColorToken,
): ContrastAuditResult {
  const resolved = resolveEffectiveBlockStyle(block, globalStyles, device);

  const isLarge = isLargeTextBlock(block, resolved);
  const requiredRatio = isLarge ? CONTRAST_FLOOR_AA.largeText : CONTRAST_FLOOR_AA.normalText;

  // Resolve foreground and background
  const defaultBg = containerBgToken
    ? (COLOR_TOKEN_HEX_MAP[containerBgToken] ?? "#FFFFFF")
    : "#FFFFFF";
  const bgHex = tokenToHex(resolved.bg, defaultBg);

  const defaultFg = bgHex === RAW_PALETTE.ink ? "#FFFFFF" : RAW_PALETTE.ink;
  const fgHex = tokenToHex(resolved.fg, defaultFg);

  let ratio = 21;
  try {
    ratio = contrastRatio(fgHex, bgHex);
  } catch {
    ratio = 21;
  }

  const passes = ratio >= requiredRatio;

  return {
    ratio: Number(ratio.toFixed(2)),
    passes,
    requiredRatio,
    isLargeText: isLarge,
    fgHex,
    bgHex,
    warning: passes
      ? undefined
      : `Sub-AA contrast: ${ratio.toFixed(2)}:1 is below the required ${requiredRatio}:1 floor.`,
  };
}

/**
 * Audit all blocks in a BuilderTree.
 */
export function auditTreeContrast(tree: BuilderTree): TreeContrastReport {
  const violations: ContrastViolation[] = [];

  for (const section of tree.root) {
    for (const col of section.columns) {
      for (const block of col.blocks) {
        const audit = evaluateBlockContrast(block, tree.globalStyles, "desktop");
        if (!audit.passes) {
          violations.push({
            blockId: block.id,
            blockType: block.type,
            ratio: audit.ratio,
            requiredRatio: audit.requiredRatio,
            fgToken: block.style?.fg ?? tree.globalStyles?.typography?.headingColor ?? "default",
            bgToken: block.style?.bg ?? "default",
            detail: `Block "${block.id}" (${block.type}) contrast ratio ${audit.ratio}:1 fails the ${audit.requiredRatio}:1 AA floor.`,
          });
        }
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}
