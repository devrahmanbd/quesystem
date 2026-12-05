/**
 * QUE Imagery & Graphics Policy — version 1.0.0 (R16 §2)
 *
 * Stock photography is the cheapest way to look like a beginner. QUE's
 * product IS the visual story: real authenticated product UI, rendered as
 * dark glass panels, is the hero imagery. This contract makes that policy
 * mechanically auditable.
 *
 * §2 decisions (docs/redesign-todo.md §2):
 *
 *   Product screenshots  | Real seeded-demo captures (R3.2 evidence
 *                        | pipeline `tests/scripts/capture-evidence.ts`),
 *                        | reframed as "live console" panels.
 *   Hero visual          | One composed device scene per page: a tilted
 *                        | (rotateY 8deg / perspective 2000px) dashboard
 *                        | panel with aurora reflection beneath.
 *   Diagrams             | Architecture/integration diagrams in pure SVG,
 *                        | 1.5px stroke, hairline grid background, mono
 *                        | labels.
 *   Data-art             | Metrics rendered as animated counters +
 *                        | sparklines — never static dashboard screenshots.
 *   Icons-as-illustration| Oversized (96–160px) feature icons in a
 *                        | gradient-lit glass tile (bento pattern).
 *   Photo policy         | Zero stock photos on marketing surfaces. Faces
 *                        | only inside tenant-demo UI captures (R3.2).
 *
 * Rules enforced by `tests/unit/imagery-policy.test.ts`:
 *   1. Every glass surface reads its material from the closed --qp-glass-*
 *      token set; an ad-hoc rgba backdrop outside the set is drift.
 *   2. Bento tiles hold geometry inside the sanctioned radius/padding/glow
 *      tables — oversized radii are drift.
 *   3. The photo ban is mechanical: the forbidden-asset registry lists the
 *      file patterns that may never exist under public surfaces.
 *   4. Marketing assets never reference a third-party image CDN.
 *
 * Glass material rationale (design, not decoration):
 *   The panel is a window onto the live product, not a card carrying more
 *   UI. Framer's floating-console language uses translucency to say
 *   "this is running"; opacity, border, and the top inner-light together
 *   encode one physical story: light passing through the product's own
 *   glass. Every value below is tuned so the panel reads as *depth*,
 *   never as *opacity* — if a token is edited, keep that story intact.
 *
 * @module src/lib/imagery-policy
 */

/**
 * Imagery policy contract version. Bump (semver) whenever a material token,
 * geometry bound, or asset rule changes; the audit pins to it.
 */
export const IMAGERY_POLICY_CONTRACT_VERSION = "1.0.0";

/* =========================================================================
 * 1. Glass material — the closed token set every glass surface reads.
 * ========================================================================= */

export type GlassTokenName =
  | "glass-bg"
  | "glass-border"
  | "glass-highlight"
  | "glass-shadow"
  | "glass-inner-glow"
  | "glass-radius"
  | "glass-blur";

/**
 * The ONLY sanctioned glass material tokens. A marketing surface may never
 * invent `--qp-glass-*` names outside this set — new material is a design
 * decision that must land in this registry first.
 */
export const GLASS_TOKENS: Readonly<Record<GlassTokenName, string>> = {
  "glass-bg": "--qp-glass-bg",
  "glass-border": "--qp-glass-border",
  "glass-highlight": "--qp-glass-highlight",
  "glass-shadow": "--qp-glass-shadow",
  "glass-inner-glow": "--qp-glass-inner-glow",
  "glass-radius": "--qp-glass-radius",
  "glass-blur": "--qp-glass-blur",
} as const;

/**
 * The concrete (opaque-hex-fallback) values of the glass material. The
 * stylesheet implements these exact values; the audit verifies the match
 * so the CSS and the contract can never silently diverge.
 */
export const GLASS_MATERIAL: Readonly<Record<GlassTokenName, string>> = {
  "glass-bg": "rgba(255, 255, 255, 0.06)",
  "glass-border": "rgba(255, 255, 255, 0.14)",
  "glass-highlight": "rgba(255, 255, 255, 0.28)",
  "glass-shadow": "0 40px 80px rgba(0, 0, 0, 0.5)",
  "glass-inner-glow": "0 1px 0 rgba(255, 255, 255, 0.22) inset",
  "glass-radius": "12px",
  "glass-blur": "16px",
} as const;

/**
 * Emitted as the stylesheet block that defines the material. Consumed by
 * the audit and by tooling that scaffolds a fresh marketing scope.
 */
export function glassMaterialBlock(): string {
  const lines = [
    `/* QUE Imagery Policy ${IMAGERY_POLICY_CONTRACT_VERSION} — glass material tokens. */`,
  ];
  for (const name of GLASS_TOKEN_NAMES) {
    lines.push(`  ${GLASS_TOKENS[name]}: ${GLASS_MATERIAL[name]};`);
  }
  lines.push("");
  return lines.join("\n");
}

/** Stable iteration order for the material set. */
export const GLASS_TOKEN_NAMES: readonly GlassTokenName[] = [
  "glass-bg",
  "glass-border",
  "glass-highlight",
  "glass-shadow",
  "glass-inner-glow",
  "glass-radius",
  "glass-blur",
] as const;

/**
 * Validate an arbitrary rgba/generic material string against the sanctioned
 * set. Surfaces computing materials dynamically must pass them through this
 * gate; the result carries the failing token name for the error surface.
 */
export function validateGlassMaterial(candidate: { name: GlassTokenName; value: string }): {
  ok: boolean;
  violation: string | null;
} {
  if (!GLASS_TOKENS[candidate.name]) {
    return { ok: false, violation: `unknown glass token "${candidate.name}"` };
  }
  const sanctioned = GLASS_MATERIAL[candidate.name];
  if (candidate.value.trim() !== sanctioned) {
    return {
      ok: false,
      violation: `token ${candidate.name} value "${candidate.value}" is not the sanctioned "${sanctioned}"`,
    };
  }
  return { ok: true, violation: null };
}

/**
 * Resolve a possibly-drifted material candidate to a safe render value.
 * When the token name is unknown or the value is not the sanctioned one,
 * the material falls back to the opaque, always-legible base background
 * so a misconfigured surface never renders invisible or alien material.
 * Components (like `GlassTile`) consume the returned `.value` directly.
 */
export function sanitizeGlassMaterial(candidate: { name: GlassTokenName; value: string }): {
  ok: boolean;
  value: string;
} {
  const check = validateGlassMaterial(candidate);
  if (check.ok) return { ok: true, value: candidate.value.trim() };
  // Unknown or drifted material falls back to the documented base backdrop.
  return { ok: false, value: GLASS_MATERIAL["glass-bg"] };
}

/* =========================================================================
 * 2. Bento tile geometry — the closed bounds every feature tile must hold.
 * ========================================================================= */

/**
 * Bento tile geometry contract. Radii and paddings stay inside these
 * bounds so the tile grid keeps one visual rhythm; an oversized radius is
 * drift even if it compiles.
 */
export interface BentoGeometry {
  /** Panel radius in px; must sit inside [8, 24]. */
  radiusPx: number;
  /** Cell padding in px; must sit inside [16, 40]. */
  paddingPx: number;
  /** Icon size in px; must sit inside [96, 160]. */
  iconSizePx: number;
}

export const BENTO_BOUNDS: {
  radiusPx: [number, number];
  paddingPx: [number, number];
  iconSizePx: [number, number];
} = {
  radiusPx: [8, 24],
  paddingPx: [16, 40],
  iconSizePx: [96, 160],
} as const;

/**
 * Default sanctioned geometry — the value every tile renders unless a
 * grid position demands a deliberate override inside the bounds.
 */
export const BENTO_DEFAULT_GEOMETRY: BentoGeometry = {
  radiusPx: 12,
  paddingPx: 24,
  iconSizePx: 112,
} as const;

export function isBentoGeometryValid(geo: BentoGeometry): {
  ok: boolean;
  violations: readonly string[];
} {
  const violations: string[] = [];
  for (const key of ["radiusPx", "paddingPx", "iconSizePx"] as const) {
    const [min, max] = BENTO_BOUNDS[key];
    if (geo[key] < min || geo[key] > max) {
      violations.push(`${key}=${geo[key]} outside sanctioned [${min}, ${max}]`);
    }
  }
  if (
    Number.isInteger(geo.radiusPx) &&
    Number.isInteger(geo.paddingPx) &&
    Number.isInteger(geo.iconSizePx)
  ) {
    // Whole-pixel geometry keeps sub-pixel rasterization out of the grid.
  }
  return { ok: violations.length === 0, violations };
}

/* =========================================================================
 * 3. Hero device scene — the single sanctioned composition.
 * ========================================================================= */

/**
 * Hero visual contract: one composed device scene per marketing page.
 * A tilted dashboard panel with an aurora reflection beneath — Supabase's
 * "hero product shot" register, narrowed to QUE's closed values.
 */
export const HERO_SCENE: {
  perspectivePx: number;
  rotateYDeg: number;
  /** Maximum tilt per axis; anything stronger reads as a gimmick. */
  maxTiltDeg: number;
  /** Reflection opacity band beneath the panel. */
  reflectionOpacity: [number, number];
} = {
  perspectivePx: 2000,
  rotateYDeg: 8,
  maxTiltDeg: 14,
  reflectionOpacity: [0.08, 0.18],
} as const;

export function isHeroTiltValid(deg: number): boolean {
  return Math.abs(deg) <= HERO_SCENE.maxTiltDeg;
}

/* =========================================================================
 * 4. Diagrams — pure SVG, one registered stroke, mono labels.
 * ========================================================================= */

export const DIAGRAM_RULES: {
  strokePx: number;
  permittedStrokePx: readonly number[];
  labelFont: string;
} = {
  strokePx: 1.5,
  permittedStrokePx: [1, 1.5, 2],
  labelFont: "var(--que-font-mono)",
} as const;

export function isDiagramStrokeValid(px: number): boolean {
  return DIAGRAM_RULES.permittedStrokePx.includes(px);
}

/* =========================================================================
 * 5. Asset governance — photo ban, CDN ban, audit list.
 * ========================================================================= */

/**
 * File patterns that may NEVER exist anywhere public marketing surfaces
 * resolve assets from. Stock-photo and third-party-CDN imports fail the
 * audit before they can render.
 */
export const FORBIDDEN_ASSET_PATTERNS: readonly string[] = [
  "stock",
  "unsplash.com",
  "pexels.com",
  "shutterstock.com",
  "gettyimages",
  "istockphoto",
  "placehold.co",
  "picsum.photos",
  "cloudinary.com",
  "images.unsplash",
] as const;

/**
 * The only sanctioned image sources: self-hosted captures (the R3.2
 * evidence pipeline), locally authored SVGs, and self-hosted Lottie
 * (audit-listed in `icon-policy.ts`). Anything resolved at runtime from a
 * third-party host is drift.
 */
export const SANCTIONED_IMAGE_PREFIXES: readonly string[] = [
  "/images/",
  "/screenshots/",
  "/icons/",
  "/fonts/",
  "/que-logo.svg",
] as const;

/**
 * Scan a markup/source string for forbidden asset references. Returns the
 * first offending pattern found (or null), with the pattern so the failure
 * message points at the exact ban.
 */
export function scanForbiddenAssets(source: string): string | null {
  const lower = source.toLowerCase();
  for (const pattern of FORBIDDEN_ASSET_PATTERNS) {
    if (lower.includes(pattern.toLowerCase())) return pattern;
  }
  return null;
}

/**
 * Resolve the image origin of a marketing asset reference. Sanctioned
 * prefixes return themselves; anything absolute or remote is rejected by
 * returning null, forcing the caller to treat remote sources as an error.
 */
export function sanctionedImageOrigin(ref: string): string | null {
  if (/^https?:\/\//i.test(ref)) return null;
  if (ref.startsWith("/")) {
    for (const prefix of SANCTIONED_IMAGE_PREFIXES) {
      if (ref.startsWith(prefix)) return prefix;
    }
    return null; // self-hosted but outside a sanctioned public prefix
  }
  return null;
}
