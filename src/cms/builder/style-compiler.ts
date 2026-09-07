import type {
  BlockStyle,
  ColorToken,
  SpacingToken,
  RadiusToken,
  ShadowToken,
} from "@/cms/blocks/registry";
import type { StyledBlock, ResponsiveOverrides } from "@/cms/blocks/builder-contract";
import {
  resolveResponsiveStyle,
  isElementVisibleOnDevice,
  type DeviceMode,
} from "@/cms/builder/responsive-engine";

/**
 * Step 98: Scoped Renderer CSS Engine.
 *
 * Rules:
 * 1. ZERO user-controlled inline `<style>` blocks. Users cannot inject arbitrary CSS
 *    or break out into HTML script tags.
 * 2. All styles map to deterministic scoped `q-` prefixed classes.
 * 3. Responsive overrides cascade: Desktop -> Tablet -> Mobile.
 * 4. Device visibility tokens: q-hidden-desktop, q-hidden-tablet, q-hidden-mobile, q-hidden.
 * 5. Custom classes are strictly sanitized against an alphanumeric allowlist.
 */

const SAFE_CUSTOM_CLASS_REGEX = /^[a-zA-Z0-9_-]+$/;

export interface CompiledStyles {
  className: string;
  isHiddenOnDevice: boolean;
}

/**
 * Map style schema tokens to scoped `q-` utility classes.
 */
export function tokenToScopedClass(key: keyof BlockStyle, val: string | undefined): string | null {
  if (!val) return null;

  switch (key) {
    case "bg":
      return `q-bg-${val}`;
    case "fg":
      return `q-fg-${val}`;
    case "padding":
      return `q-p-${val}`;
    case "margin":
      return `q-m-${val}`;
    case "radius":
      return `q-rounded-${val === "pill" ? "full" : val}`;
    case "shadow":
      return `q-shadow-${val}`;
    case "align":
      return `q-align-${val}`;
    default:
      return null;
  }
}

/**
 * Pure compiler: maps a StyledBlock and optional DeviceMode into scoped `q-` classes.
 */
export function compileBlockClasses(
  block: StyledBlock,
  device: DeviceMode = "desktop",
): CompiledStyles {
  const classes: string[] = ["q-block", `q-block-${block.type}`];

  // 1. Resolve style cascade for active device mode
  const resolved = resolveResponsiveStyle(block.style, block.responsive, device);

  for (const [key, val] of Object.entries(resolved)) {
    const cls = tokenToScopedClass(key as keyof BlockStyle, val);
    if (cls) classes.push(cls);
  }

  // 2. Device-specific visibility classes
  const vis = block.responsive?.visibility;
  if (vis?.hideOnDesktop) classes.push("q-hidden-desktop");
  if (vis?.hideOnTablet) classes.push("q-hidden-tablet");
  if (vis?.hideOnMobile) classes.push("q-hidden-mobile");

  const isHidden = !isElementVisibleOnDevice(block.responsive, device);
  if (isHidden) {
    classes.push("q-hidden");
  }

  // 3. Sanitized custom classes (must match /^[a-zA-Z0-9_-]+$/)
  if (block.customClasses && Array.isArray(block.customClasses)) {
    for (const rawCls of block.customClasses) {
      const trimmed = rawCls.trim();
      if (SAFE_CUSTOM_CLASS_REGEX.test(trimmed)) {
        classes.push(trimmed);
      }
    }
  }

  // 4. Motion preset token
  if (block.motionPreset) {
    const safeMotion = block.motionPreset.trim();
    if (SAFE_CUSTOM_CLASS_REGEX.test(safeMotion)) {
      classes.push(`q-motion-${safeMotion}`);
    }
  }

  return {
    className: classes.join(" "),
    isHiddenOnDevice: isHidden,
  };
}

/**
 * Generate structural column classes (e.g. grid-column spans).
 */
export function compileColumnClasses(width: number, depth: number = 1): string {
  const clampedWidth = Math.max(1, Math.min(24, Math.round(width)));
  const clampedDepth = Math.max(1, Math.min(4, Math.round(depth)));
  return `q-column q-col-${clampedWidth} q-depth-${clampedDepth}`;
}

/**
 * Generate structural section classes.
 */
export function compileSectionClasses(template: string = "blank"): string {
  const safeTemplate = SAFE_CUSTOM_CLASS_REGEX.test(template) ? template : "blank";
  return `q-section q-section-${safeTemplate}`;
}
