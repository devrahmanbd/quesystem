import { createHash } from "crypto";
import { type BuilderTheme, getBuilderTheme, BUILDER_THEMES } from "./builder-themes";
import { type GlobalStyles } from "@/cms/blocks/builder-contract";

/**
 * Step 140: Per-theme CSS bundle generator.
 *
 * Rules:
 * 1. Deterministic output: canonical rule ordering, normalized formatting, consistent whitespace.
 * 2. Strict token sanitization: NO user raw CSS injection permitted. Values are typed,
 *    allowlisted, or strictly validated against safe CSS grammar.
 * 3. Cacheable & fingerprinted: content-addressed SHA-256 hash yields immutable cache headers.
 */

export interface ThemeCssBundle {
  themeKey: string;
  themeVersion: number;
  hash: string;
  filename: string;
  css: string;
  headers: {
    "Content-Type": string;
    "Cache-Control": string;
    ETag: string;
  };
}

export interface TokenOverrides {
  accentColor?: string;
  secondaryColor?: string;
  fontHeading?: string;
  fontBody?: string;
  maxWidth?: number;
  buttonRadius?: "none" | "sm" | "md" | "lg" | "full";
}

// Strict sanitizer: allow only safe color formats (hex, rgb, hsl)
const SAFE_COLOR_REGEX =
  /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$|^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$|^hsla?\(\s*\d+\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;

export function sanitizeColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (SAFE_COLOR_REGEX.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

// Strict font sanitizer: allow only alphanumeric font names, hyphens, spaces, and safe quotes
const SAFE_FONT_REGEX = /^[a-zA-Z0-9\- ]+$/;

export function sanitizeFontFamily(font: string | undefined, fallback: string): string {
  if (!font) return fallback;
  const clean = font.replace(/["';}{]/g, "").trim();
  if (SAFE_FONT_REGEX.test(clean)) {
    return `"${clean}", ${fallback}`;
  }
  return fallback;
}

function resolveRadius(radius: string | undefined): string {
  switch (radius) {
    case "none":
      return "0px";
    case "sm":
      return "4px";
    case "lg":
      return "12px";
    case "full":
      return "9999px";
    case "md":
    default:
      return "8px";
  }
}

function resolveFontWeight(weight: string | undefined): string {
  switch (weight) {
    case "normal":
      return "400";
    case "medium":
      return "500";
    case "bold":
      return "700";
    case "semibold":
    default:
      return "600";
  }
}

function resolveSectionGap(gap: string | undefined): string {
  switch (gap) {
    case "none":
      return "0px";
    case "sm":
      return "24px";
    case "lg":
      return "64px";
    case "xl":
      return "96px";
    case "md":
    default:
      return "40px";
  }
}

/**
 * Compiles a theme and optional workspace overrides into a deterministic CSS string.
 */
export function compileThemeCss(theme: BuilderTheme, overrides?: TokenOverrides): string {
  const styles: GlobalStyles = theme.globalStyles;

  // 1. Resolve and strictly sanitize tokens
  const accent = sanitizeColor(overrides?.accentColor, theme.accentColor || "#d2ff3f");
  const secondary = sanitizeColor(overrides?.secondaryColor, "#6fd8ff");
  const fontHeading = sanitizeFontFamily(overrides?.fontHeading, "'Sora', sans-serif");
  const fontBody = sanitizeFontFamily(overrides?.fontBody, "'Manrope', sans-serif");
  const radius = resolveRadius(overrides?.buttonRadius || styles.buttons?.radius);
  const fontWeight = resolveFontWeight(styles.buttons?.fontWeight);
  const maxWidth = Math.max(
    480,
    Math.min(2560, Number(overrides?.maxWidth || styles.layout?.maxWidth || 1152)),
  );
  const sectionGap = resolveSectionGap(styles.layout?.sectionGap);

  // 2. Build sorted map of CSS custom properties for absolute determinism
  const vars: Record<string, string> = {
    "--qf-theme-accent": accent,
    "--qf-theme-accent-hover": `${accent}e6`,
    "--qf-theme-btn-font-weight": fontWeight,
    "--qf-theme-btn-radius": radius,
    "--qf-theme-container-max-width": `${maxWidth}px`,
    "--qf-theme-font-body": fontBody,
    "--qf-theme-font-heading": fontHeading,
    "--qf-theme-secondary": secondary,
    "--qf-theme-section-gap": sectionGap,
  };

  const sortedVarKeys = Object.keys(vars).sort();
  const rootDeclarations = sortedVarKeys.map((k) => `  ${k}: ${vars[k]};`).join("\n");

  // 3. Assemble canonical deterministic CSS bundle
  const css = `/**
 * Que Theme CSS Bundle: ${theme.key} (v${theme.version})
 * Generated deterministically. User raw CSS injection is strictly forbidden.
 */

:root,
[data-theme="${theme.key}"],
.que-theme-${theme.key} {
${rootDeclarations}
}

.que-theme-container {
  width: 100%;
  max-width: var(--qf-theme-container-max-width);
  margin-left: auto;
  margin-right: auto;
  padding-left: 1.5rem;
  padding-right: 1.5rem;
}

.que-theme-heading {
  font-family: var(--qf-theme-font-heading);
  letter-spacing: -0.02em;
}

.que-theme-body {
  font-family: var(--qf-theme-font-body);
}

.que-theme-btn-primary {
  background-color: var(--qf-theme-accent);
  color: #07111f;
  border-radius: var(--qf-theme-btn-radius);
  font-weight: var(--qf-theme-btn-font-weight);
  padding: 0.625rem 1.25rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: opacity 150ms ease, transform 150ms ease;
}

.que-theme-btn-primary:hover {
  opacity: 0.92;
}

.que-theme-section {
  padding-top: var(--qf-theme-section-gap);
  padding-bottom: var(--qf-theme-section-gap);
}
`;

  return css;
}

/**
 * Generates a fingerprinted, cacheable Theme CSS bundle.
 */
export function generateThemeCssBundle(
  themeOrKey: BuilderTheme | string,
  overrides?: TokenOverrides,
): ThemeCssBundle {
  const theme =
    typeof themeOrKey === "string" ? getBuilderTheme(themeOrKey) || BUILDER_THEMES[0] : themeOrKey;
  const css = compileThemeCss(theme, overrides);
  const hash = createHash("sha256").update(css).digest("hex").slice(0, 10);
  const filename = `theme-${theme.key}-v${theme.version}-${hash}.css`;

  return {
    themeKey: theme.key,
    themeVersion: theme.version,
    hash,
    filename,
    css,
    headers: {
      "Content-Type": "text/css; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: `"${hash}"`,
    },
  };
}
