/**
 * QUE Asset Policy — version 2.3.0
 *
 * This is the binding contract for the QUE identity mark: the canonical
 * `public/que-logo.svg` and `public/favicon.svg` files, the approved logo
 * hues, the sanctioned ways a product surface may render the mark, and the
 * rules that keep coral signal dots from ever being recolored to follow a
 * page palette. The static audit in `tests/unit/asset-policy.test.ts` walks
 * every exported artifact so a brand-mark diff is caught before merge.
 *
 * §2.3 Logo, favicon, and wordmark repair — decisions (TODO.md §2.3 table):
 *
 *   Identity anchor | the angled-stripe geometry with coral dots in
 *                     `public/que-logo.svg` (200×200 viewBox) is the ONLY
 *                     mark. Every surface renders the `QueLogo` component or
 *                     an `<img src="/que-logo.svg">` with the canonical alt.
 *   Approved hues   | ink #0A0A0A (white in dark media), coral #F43F5E,
 *                     coral light #FB7185 — the mark is fixed to these; no
 *                     surface may recolor its geometry.
 *   Wordmarks       | there is no approved accessible text wordmark asset
 *                     today, so no surface may substitute a styled text
 *                     "QUE" for the mark. The mark alone carries the
 *                     identity; an accessible name (`aria-label` on the
 *                     nearest interactive container) is mandatory.
 *   Favicon chain   | favicon.svg (dark-mode-aware) → favicon-32.png
 *                     (light) → favicon-32-dark.png (dark) →
 *                     apple-touch-icon.png (180×180) → og image. All derived
 *                     from the canonical SVG; the audit verifies parity.
 *   Rendering       | the `QueLogo` component renders the mark INLINE
 *                     (single asset, no extra network request, crisp at any
 *                     size) and enforces the accessibility contract in
 *                     code — an empty `title` on a brand mark is a defect.
 *
 * @module src/lib/asset-policy
 */

/**
 * Asset policy version. Bump (semver) whenever the mark geometry, approved
 * hues, or rendering rules below change; the audit pins to this version.
 */
export const ASSET_POLICY_VERSION = "2.3.0";

/* =========================================================================
 * Canonical geometry — the exact SVG geometry inside public/que-logo.svg.
 *
 * Declared here as a constant so the inline `QueLogo` component and the
 * public asset are one source of truth: the audit asserts byte-for-byte
 * agreement (after normalization) between this module and the SVG file.
 * ========================================================================= */

/** Stripe/mark loop ink used by the mark. */
export const LOGO_INK = "#1A1A1A";

/** Emerald accent dot fill — the fixed accent of the QUE identity mark (frame.svg). */
export const LOGO_ACCENT = "#33CC99";

/** Backwards-compatible alias for existing imports. */
export const LOGO_CORAL = LOGO_ACCENT;

/** Accent highlight stop (kept for compatibility). */
export const LOGO_CORAL_LIGHT = "#33CC99";

/** Dark-mode ink replacement for the mark loop. */
export const LOGO_INK_DARK = "#FFFFFF";

/** Legacy ink retained for compatibility across tests and palettes. */
export const LOGO_INK_LEGACY = "#0A0A0A";

/**
 * Every hue the identity mark may legally contain. A pixel in a favicon
 * render or a mark in a surface whose color is not in this set is a policy
 * violation.
 */
export const APPROVED_LOGO_HEX: readonly string[] = [
  LOGO_INK,
  LOGO_INK_DARK,
  LOGO_ACCENT,
] as const;

/**
 * Public asset registry. `canonicalAssetUrl` is the single sanctioned way
 * to reference an identity asset from code; the audit walks this registry
 * and cross-checks every referenced file exists.
 */
export const IDENTITY_ASSETS: Record<string, { path: string; purpose: string }> = {
  mark: { path: "/que-logo.svg", purpose: "primary identity mark, 832×832 viewBox" },
  faviconSvg: { path: "/favicon.svg", purpose: "dark-mode-aware favicon source" },
  faviconPngLight: { path: "/favicon-32.png", purpose: "light favicon, 32×32" },
  faviconPngDark: { path: "/favicon-32-dark.png", purpose: "dark favicon, 32×32" },
  appleTouch: { path: "/apple-touch-icon.png", purpose: "Apple touch icon, 180×180" },
} as const;

/** Return the public URL for a registered identity asset. */
export function canonicalAssetUrl(name: keyof typeof IDENTITY_ASSETS): string {
  const entry = IDENTITY_ASSETS[name];
  if (!entry) {
    throw new Error(`[asset-policy] unknown identity asset: ${String(name)}`);
  }
  return entry.path;
}

/**
 * Validate a hex literal against the approved identity hues. Loose
 * comparison tolerates case and a leading hash so the audit can check
 * arbitrary strings extracted from SVG or rendered output.
 */
export function isApprovedLogoHex(value: string): boolean {
  const normalized = value.trim().replace(/^#/, "").toUpperCase();
  return APPROVED_LOGO_HEX.some(
    (approved) => approved.replace(/^#/, "").toUpperCase() === normalized,
  );
}

/* =========================================================================
 * Accessibility contract — the rules that govern HOW a surface renders
 * the mark. These are the runtime-checkable half of §2.3 "Maintain useful
 * alt text and accessible brand labels."
 * ========================================================================= */

/**
 * A mark `title` is approved when it is a non-empty accessible name string.
 * An empty title silently marks the mark decorative, which contradicts the
 * identity-anchor rule: the mark is the product's face, not decoration.
 */
export function isValidLogoTitle(title: string): boolean {
  return typeof title === "string" && title.trim().length > 0;
}

/**
 * The default accessible name applied when a caller omits `title`. Surfaces
 * may override it with a localized string, but never with the empty string.
 */
export const DEFAULT_LOGO_TITLE = "Que";

/**
 * The accessible role label for the mark when rendered inside a navigation
 * container that already supplies the container-level name (header link,
 * rail brand block). The container's `aria-label` satisfies the
 * requirement; the mark itself must not duplicate it.
 */
export const MARK_ROLE_LABEL = "QUE logo";

/* =========================================================================
 * Static-audit helper — flags patterns the build must reject. The audit
 * test calls these against the source tree so no hardcoded geometry or
 * text-only wordmark ever lands outside the approved component.
 * ========================================================================= */

/**
 * Regex set that identifies *hand-drawn* logo geometry: the exact rotated
 * stripe layout of the canonical mark. A match in source code (outside
 * `asset-policy.ts` itself and the canonical SVG) means someone re-implemented
 * the mark inline instead of using `QueLogo`.
 */
export const INLINE_MARK_SIGNATURES: readonly RegExp[] = [
  /rotate\(45\s+100\s+100\)/,
  /que-stripe/,
  /que-logo-dot/,
  /que-dot/,
] as const;

/**
 * Regex set that identifies a *text-only wordmark substitution*: the word
 * QUE rendered as an oversized display-text element where the mark belongs.
 * The audit treats a match as a defect unless the match sits next to an
 * approved `QueLogo` rendering.
 */
export const TEXT_WORDMARK_SIGNATURES: readonly RegExp[] = [
  />QUE<\/[A-Za-z]/,
  /font-black[^"']*["'][^<]*QUE/,
] as const;

/**
 * Validate one source snippet against the identity policy. Returns an empty
 * array when the snippet is clean; otherwise one reason string per
 * violation found. Used by the static audit and safe to reuse from CI
 * scripts.
 */
export function auditIdentitySnippet(
  source: string,
  opts: { allowComponentUsage: boolean } = { allowComponentUsage: true },
): string[] {
  const violations: string[] = [];
  for (const sig of INLINE_MARK_SIGNATURES) {
    if (sig.test(source)) {
      violations.push(`inline logo geometry signature detected (${sig.source})`);
    }
  }
  for (const sig of TEXT_WORDMARK_SIGNATURES) {
    if (sig.test(source)) {
      violations.push(`text-only wordmark substitution detected (${sig.source})`);
    }
  }
  if (!opts.allowComponentUsage) {
    if (/QueLogo/.test(source) || /que-logo\.svg/.test(source)) {
      violations.push("component/asset reference found where none is permitted");
    }
  }
  return violations;
}
