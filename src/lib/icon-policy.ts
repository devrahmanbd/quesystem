/**
 * Icon policy contract — Phase 2.4 (TODO.md §2.4).
 *
 * This module owns the parts of the icon contract that are not components,
 * so `src/components/icon.tsx` can export only the `<QueIcon>` component
 * (fast-refresh requirement) while the audit tests and future surfaces
 * read the same single source of truth.
 *
 * Governance (enforced by tests/unit/icon-adapter.test.ts):
 *   1. `QUE_ICON_POLICY_NAMES` is CLOSED. Adding a name is a documented
 *      product decision: pick a role, pick a glyph in
 *      `src/components/icon.tsx`'s GLYPH_MAP, and update the test
 *      expectations.
 *   2. The stroke is a constant 1.8 at every size (adapter 3.0.0,
 *      Stitch fidelity: the reference renders every icon at
 *      stroke-width 1.8 on a 24 viewBox, so an 18px nav icon paints
 *      1.35px and a 16px control icon 1.2px; the old size-derived
 *      1.8–2.0 scale plus a CSS non-scaling-stroke override painted
 *      a flat 1.9px — visibly thicker than the reference).
 *      here must match the renderer's own scale exactly (the tests
 *      import both sides and compare them).
 *   3. The icon size band is 12–48 px; the product decorative scale is
 *      16 / 20 / 24.
 */

export const ICON_FAMILY = "stitch-reference" as const;
export const ICON_ADAPTER_VERSION = "3.0.0" as const;

/** The sanctioned stroke width: one constant value at every size. */
export const ICON_STROKE_MIN = 1.8 as const;
export const ICON_STROKE_MAX = 1.8 as const;

/**
 * Direct Lucide imports are prohibited in product surfaces. This explicit
 * empty exception list is still exported so the static migration gate has one
 * auditable owner if a future editorial-only exception is approved.
 */
export const QUE_EDITORIAL_LUCIDE_SOURCE_ALLOWLIST = [] as const;

/** The closed icon name set — the role, not the glyph. */
export const QUE_ICON_POLICY_NAMES = [
  "home",
  "calendar",
  "calendar-range",
  "inbox",
  "mail",
  "search",
  "plus",
  "close",
  "check",
  "check-circle",
  "chevron-left",
  "chevron-right",
  "chevron-up",
  "chevron-down",
  "arrow-left",
  "arrow-right",
  "arrow-up",
  "arrow-down",
  "menu",
  "bell",
  "user",
  "users",
  "users-round",
  "clock",
  "trash",
  "building",
  "location",
  "switch-view",
  "dashboard",
  "panel-left",
  "panel-left-close",
  "panel-left-open",
  "layout-panel-top",
  "layout-grid",
  "clipboard-list",
  "file-text",
  "circle",
  "circle-dot",
  "alert",
  "alert-circle",
  "more",
  "grip-vertical",
  "grip-horizontal",
  "layers",
  "star",
  "sparkles",
  "shield",
  "shield-check",
  "landmark",
  "badge",
  "lock",
  "globe",
  "database",
  "database-backup",
  "server",
  "cpu",
  "credit-card",
  "badge-dollar-sign",
  "message",
  "send",
  "save",
  "external-link",
  "list",
  "list-todo",
  "list-checks",
  "archive",
  "refresh",
  "corner-down-right",
  "quotes",
  "chart",
  "activity",
  "gauge",
  "megaphone",
  "network",
  "help",
  "github",
  "linkedin",
  "twitter",
  "smartphone",
  "zap",
  "minus",
  "x-circle",
  "calendar-clock",
  "calendar-days",
  "user-add",
  "user-check",
  "bell-off",
  "calendar-plus",
  "calendar-x",
  "calendar-check",
  "calendar-heart",
  "calendar-love",
  "inbox-unread",
  "search-minus",
  "refresh-dot",
  "receipt-text",
  "receipt",
  "scroll-text",
  "scroll",
  "settings",
  "heart",
  "dollar",
  "message-square-text",
  "message-quote",
  "percent",
  "wallet",
  // Phase C follow-up (perf): names that product surfaces already rendered
  // at runtime but never entered the closed set — each rendered an
  // invisible placeholder under the old lazy map (and crashed the renderer
  // once the map went static, which passes the glyph straight through).
  // Glyph choices: video widget fallback (Video01Icon), keyboard-shortcuts
  // dialog header (CommandIcon) and close button (CrossIcon, alias of
  // "close"), inspector device switcher (LaptopIcon, Tablet01Icon),
  // canvas/inspector colour affordance (PaintBoardIcon).
  "video",
  "command",
  "x",
  "laptop",
  "tablet",
  "palette",
  // Internal-linking panel header (SectionIcon exists but the panel means
  // a hyperlink, not a page section).
  "link",
  // Stitch reference QUE mark (sidebar brand block) — adapter 3.0.0.
  "que-mark",
] as const;

export type QueIconPolicyName = (typeof QUE_ICON_POLICY_NAMES)[number];

/**
 * Animated variants — RETIRED (adapter 3.0.0, owner direction
 * 2026-12-14: use the exact Stitch reference icon set). The previously
 * wired Animate UI Hugeicons (calendar-plus, check, plus) drew the
 * retired Hugeicons family; the reference glyph wins, so those roles
 * render static Lucide glyphs and NO role animates. The empty closed
 * set stays exported so callers/tests keep one auditable owner; do
 * not re-add an entry without a reference-geometry animated variant
 * and a documented owner decision.
 */
export type QueAnimatedIconBasis = "exact" | "grid-shift";

export interface QueAnimatedIcon {
  name: QueIconPolicyName;
  registry: string;
  file: string;
  glyph: string;
  basis: QueAnimatedIconBasis;
}

export const QUE_ANIMATED_ICONS: readonly QueAnimatedIcon[] = [] as const;

/** Guard: does this role have a wired animated variant? (None, 3.0.0.) */
export function hasAnimatedVariant(candidate: string): boolean {
  return (QUE_ANIMATED_ICONS as readonly QueAnimatedIcon[]).some(
    (entry) => entry.name === candidate,
  );
}

/** Icon size band: nothing decorative smaller than 12, nothing larger than 48. */
export const ICON_SIZE_MIN = 12;
export const ICON_SIZE_MAX = 48;

/**
 * The single stroke width (mirrors the renderer in
 * `src/components/icon.tsx` — the audit tests assert both agree).
 * Constant 1.8 on the 24 viewBox at every rendered size, matching the
 * Stitch reference exactly; the painted stroke therefore scales with
 * the glyph (18px → 1.35px, 16px → 1.2px). Never reintroduce a
 * size-derived scale or a CSS `vector-effect: non-scaling-stroke`
 * override: both paint thicker than the reference.
 */
export function strokeForPolicySize(_size: number): number {
  return ICON_STROKE_MIN;
}

/** Guard: is this name part of the closed set? Used by the audit tests. */
export function isQueIconPolicyName(candidate: string): candidate is QueIconPolicyName {
  return (QUE_ICON_POLICY_NAMES as readonly string[]).includes(candidate);
}

/** Read-only reference table of all sanctioned names. */
export function queIconPolicyNames(): readonly QueIconPolicyName[] {
  return QUE_ICON_POLICY_NAMES;
}
