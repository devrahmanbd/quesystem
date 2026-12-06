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
  styleObject?: Record<string, string | number>;
}

/**
 * Map style schema tokens to scoped `q-` utility classes.
 */
export function tokenToScopedClass(
  key: keyof BlockStyle | string,
  val: string | number | undefined,
): string | null {
  if (val === undefined || val === null || val === "") return null;
  const strVal = String(val);

  switch (key) {
    case "bg":
      return `q-bg-${strVal}`;
    case "fg":
      return `q-fg-${strVal}`;
    case "padding":
      return `q-p-${strVal}`;
    case "paddingTop":
      return `q-pt-${strVal}`;
    case "paddingRight":
      return `q-pr-${strVal}`;
    case "paddingBottom":
      return `q-pb-${strVal}`;
    case "paddingLeft":
      return `q-pl-${strVal}`;
    case "margin":
      return `q-m-${strVal}`;
    case "marginTop":
      return `q-mt-${strVal}`;
    case "marginRight":
      return `q-mr-${strVal}`;
    case "marginBottom":
      return `q-mb-${strVal}`;
    case "marginLeft":
      return `q-ml-${strVal}`;
    case "radius":
      return `q-rounded-${strVal === "pill" ? "full" : strVal}`;
    case "shadow":
      return `q-shadow-${strVal}`;
    case "align":
      return `q-align-${strVal}`;
    case "fontRole":
      return `q-font-role-${strVal}`;
    case "fontSize":
      return `q-text-${strVal}`;
    case "fontWeight":
      return `q-font-${strVal}`;
    case "lineHeight":
      return `q-leading-${strVal}`;
    case "letterSpacing":
      return `q-tracking-${strVal}`;
    case "textAlign":
      return `q-text-${strVal}`;
    case "borderWidth":
      return `q-border-${strVal}`;
    case "borderStyle":
      return `q-border-${strVal}`;
    case "borderColor":
      return `q-border-${strVal}`;
    case "bgGradient":
      return strVal === "none" ? "q-gradient-none" : `q-gradient-${strVal}`;
    case "bgFocalPoint":
      return `q-bg-focal-${strVal}`;
    case "bgSize":
      return `q-bg-size-${strVal}`;
    default:
      return null;
  }
}

import type { GlobalStyles } from "@/cms/blocks/builder-contract";

/**
 * Resolve effective block styles taking device responsive cascade and global styles inheritance into account.
 */
export function resolveEffectiveBlockStyle(
  block: StyledBlock,
  globalStyles?: GlobalStyles,
  device: DeviceMode = "desktop",
): Record<string, string> {
  const resolved = { ...resolveResponsiveStyle(block.style, block.responsive, device) };

  // Step 116: Global styles inheritance
  if (globalStyles) {
    const isHeading = block.type === "heading" || block.type === "hero";
    const isButton = block.type === "button";
    const isText = block.type === "text" || block.type === "richText";

    if (isHeading) {
      if (!resolved.fontRole && globalStyles.typography?.headingRole) {
        resolved.fontRole = globalStyles.typography.headingRole;
      }
      if (!resolved.fg && globalStyles.typography?.headingColor) {
        resolved.fg = globalStyles.typography.headingColor;
      }
    } else if (isButton) {
      if (!resolved.bg && globalStyles.buttons?.bg) {
        resolved.bg = globalStyles.buttons.bg;
      }
      if (!resolved.fg && globalStyles.buttons?.fg) {
        resolved.fg = globalStyles.buttons.fg;
      }
      if (!resolved.radius && globalStyles.buttons?.radius) {
        resolved.radius = globalStyles.buttons.radius;
      }
      if (!resolved.fontWeight && globalStyles.buttons?.fontWeight) {
        resolved.fontWeight = globalStyles.buttons.fontWeight;
      }
    } else if (isText) {
      if (!resolved.fontRole && globalStyles.typography?.bodyRole) {
        resolved.fontRole = globalStyles.typography.bodyRole;
      }
      if (!resolved.fg && globalStyles.typography?.bodyColor) {
        resolved.fg = globalStyles.typography.bodyColor;
      }
    }
  }

  return resolved;
}

/**
 * Pure compiler: maps a StyledBlock, optional GlobalStyles, and optional DeviceMode into scoped `q-` classes.
 */
export function compileBlockClasses(
  block: StyledBlock,
  device: DeviceMode = "desktop",
  globalStyles?: GlobalStyles,
): CompiledStyles {
  const classes: string[] = ["q-block", `q-block-${block.type}`];
  const styleObject: Record<string, string | number> = {};

  // 1. Resolve style cascade for active device mode + global styles inheritance
  const resolved = resolveEffectiveBlockStyle(block, globalStyles, device);

  for (const [key, val] of Object.entries(resolved)) {
    const cls = tokenToScopedClass(key, val);
    if (cls) classes.push(cls);
  }

  // Handle dynamic background image & opacity in styleObject
  if (
    resolved.bgImageUrl &&
    typeof resolved.bgImageUrl === "string" &&
    resolved.bgImageUrl.startsWith("http")
  ) {
    styleObject.backgroundImage = `url("${resolved.bgImageUrl.replace(/["\\]/g, "")}")`;
  }
  if (resolved.opacity && !Number.isNaN(Number(resolved.opacity))) {
    const num = Number(resolved.opacity);
    if (num >= 0 && num <= 100) {
      styleObject.opacity = num / 100;
    }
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

  // 4. Motion preset token (Step 118)
  if (block.motionPreset && block.motionPreset !== "none") {
    const safeMotion = block.motionPreset.trim();
    if (["fade-in", "slide-up", "scale-in"].includes(safeMotion)) {
      classes.push(`q-motion-${safeMotion}`);
    }
  }

  return {
    className: classes.join(" "),
    isHiddenOnDevice: isHidden,
    ...(Object.keys(styleObject).length > 0 ? { styleObject } : {}),
  };
}

/**
 * Generate structural column classes (e.g. grid-column spans and vertical alignment).
 */
export function compileColumnClasses(
  width: number,
  depth: number = 1,
  verticalAlign?: string,
): string {
  const clampedWidth = Math.max(1, Math.min(24, Math.round(width)));
  const clampedDepth = Math.max(1, Math.min(4, Math.round(depth)));
  const alignClass = verticalAlign ? ` q-valign-${verticalAlign}` : "";
  return `q-column q-col-${clampedWidth} q-depth-${clampedDepth}${alignClass}`;
}

export interface SectionClassOptions {
  containerWidth?: string;
  gap?: string;
  verticalAlign?: string;
}

/**
 * Generate structural section classes (preset container, gap, vertical alignment).
 */
export function compileSectionClasses(
  template: string = "blank",
  options?: SectionClassOptions,
): string {
  const safeTemplate = SAFE_CUSTOM_CLASS_REGEX.test(template) ? template : "blank";
  const containerClass = options?.containerWidth ? ` q-container-${options.containerWidth}` : "";
  const gapClass = options?.gap ? ` q-gap-${options.gap}` : "";
  const alignClass = options?.verticalAlign ? ` q-valign-${options.verticalAlign}` : "";
  return `q-section q-section-${safeTemplate}${containerClass}${gapClass}${alignClass}`;
}
