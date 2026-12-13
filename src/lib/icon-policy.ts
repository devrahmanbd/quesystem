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
 *   2. The stroke is a constant 1.8 at every size (adapter 2.6.0,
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

export const ICON_FAMILY = "hugeicons-stroke-rounded" as const;
export const ICON_ADAPTER_VERSION = "2.6.0" as const;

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
] as const;

export type QueIconPolicyName = (typeof QUE_ICON_POLICY_NAMES)[number];

/**
 * Animated variants — icon + colour refresh (2026-11-23).
 *
 * Animate UI Hugeicons (`@animate-ui/icons-hugeicons-*`, vendored per icon
 * via the shadcn CLI into `src/components/animate-ui/icons/hugeicons/`,
 * core `@animate-ui/react/icons`). Same Hugeicons free set the app already
 * ships; the animation changes only the behaviour, never the family.
 * Licence: MIT + Commons Clause — see
 * `src/components/animate-ui/LICENSE.md` (verbatim copy of the upstream
 * licence shipped with `@animate-ui/react`).
 *
 * How a name earns an entry here: the vendored file's geometry was verified
 * against the glyph the role ACTUALLY RENDERS (GLYPH_MAP in icon.tsx, in
 * the INSTALLED `@hugeicons/core-free-icons` pack, 4.2.3) before wiring —
 * not against a same-named module. `basis` records how strict that
 * verification is:
 *   - "exact": every path `d` in the vendored file matches the rendered
 *     glyph's paths numerically (trailing-zero text differs, e.g. `17`
 *     vs `17.0001`; the audit compares coordinates, not raw strings),
 *     up to the split of one stroke into two animated strokes, e.g.
 *     PlusSign's single `M12 4V20M20 12H4` as two paths.
 *   - "grid-shift": the same design from a newer Hugeicons generation —
 *     every coordinate shifted by half a unit (e.g. CalendarPlus
 *     `M2.5 10H20.5` shipped vs `M3 10H21` vendored). Sub-pixel at 16px;
 *     the pictogram is unchanged.
 *
 * Evaluated and NOT animated (do not re-add without re-verifying):
 *   - "bell": Animate UI "Notification 01" is a DIFFERENT drawing from
 *     the shipped BellIcon the role renders (different clapper curve,
 *     simpler body). The first pass claimed "exact" by comparing the
 *     vendored file against the shipped Notification01Icon module — a
 *     module the bell role never renders. The bell has no workspace
 *     surface anyway (no notification source; Workline is the
 *     notification surface), so it stays static-only and the vendored
 *     notification-01.tsx file was deleted.
 *   - "clipboard-list" / "user": Animate UI ships the newer Hugeicons
 *     generation of these two (redrawn head/clip, and clipboard-list's
 *     outline renders as filled shapes where 4.2.3 strokes it). Wiring
 *     them would mix two generations of the same pictogram in one nav.
 *     Unblocker: upgrade `@hugeicons/core-free-icons` to the Animate UI
 *     generation, then re-vendor and re-verify.
 *   - "layout-panel-top" / "calendar-days" / "file-text" /
 *     "chevron-down": Animate UI Hugeicons has no entry for these glyphs
 *     (381 icons; no Layout Top, Calendar Days, File 02, or any chevron).
 *     They stay static; chevron rotation stays a CSS state transition
 *     (account menu, persona switcher), not a library animation.
 *   - "users-round": Animate UI's "Users Round" is `UsersRoundIcon`,
 *     not the shipped `UserMultipleIcon` — a different glyph, and the
 *     role is used beyond the nav, so no silent swap.
 *
 * Trigger discipline (enforced by tests/unit/icon-adapter.test.ts):
 * animateOnHover on nav items and buttons, animateOnTap for touch,
 * state-driven `animate` for genuine state changes only. No `loop`, no
 * `animateOnView`, no ambient animation. Reduced motion is respected by
 * the Animate UI core (`useShouldReduceMotion` — a reducing icon snaps
 * to its rest state and never plays).
 */
export type QueAnimatedIconBasis = "exact" | "grid-shift";

export interface QueAnimatedIcon {
  /** Closed role name (must be in QUE_ICON_POLICY_NAMES). */
  name: QueIconPolicyName;
  /** shadcn registry slug (without the `@animate-ui/icons-hugeicons-` prefix). */
  registry: string;
  /** Vendored component file, relative to `src/`. */
  file: string;
  /** The animated component's export name. For every wired entry this is
   *  also the shipped glyph the role renders (GLYPH_MAP) — the audit
   *  test compares the vendored paths against that glyph. */
  glyph: string;
  /** How the vendored geometry was verified against the installed pack. */
  basis: QueAnimatedIconBasis;
}

export const QUE_ANIMATED_ICONS: readonly QueAnimatedIcon[] = [
  {
    name: "calendar-plus",
    registry: "calendar-plus",
    file: "components/animate-ui/icons/hugeicons/calendar-plus.tsx",
    glyph: "CalendarPlusIcon",
    basis: "grid-shift",
  },
  {
    name: "check",
    registry: "check",
    file: "components/animate-ui/icons/hugeicons/check.tsx",
    glyph: "CheckIcon",
    basis: "exact",
  },
  {
    name: "plus",
    registry: "plus-sign",
    file: "components/animate-ui/icons/hugeicons/plus-sign.tsx",
    glyph: "PlusSignIcon",
    basis: "exact",
  },
] as const;

/** Guard: does this role have a wired animated variant? */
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
