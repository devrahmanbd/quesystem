/**
 * QUE icon adapter — the single sanctioned path for product icons.
 * Phase 2.4 (TODO.md §2.4).
 *
 * ICON_FAMILY: Hugeicons Stroke Rounded (`@hugeicons/core-free-icons` +
 * `@hugeicons/react`), verified before adoption:
 *   - License: MIT renderer; free icon pack allows unlimited personal AND
 *     commercial use; Pro styles (not used here) require a paid license.
 *   - Tree-shaking: `sideEffects: false`, per-icon ESM imports; bundler
 *     includes only referenced glyphs.
 *   - SSR: renders a ReactElement SVG with no window/DOM side effects,
 *     so it works identically on the Cloudflare and Node presets.
 *   - Accessibility: glyphs carry no implicit role; this adapter owns the
 *     decision — decorative by default (aria-hidden), explicit label
 *     contract for icon-only controls.
 *
 * Rules (enforced by tests/unit/icon-adapter.test.ts):
 *   1. A CLOSED name set. `QUE_ICON_NAME` is the only way to reference an
 *      icon; the name table maps each product role to one glyph. New icons
 *      require a role, a glyph choice, and a rationale.
 *   2. ONE stroke-width scale. The stroke is derived from the rendered
 *      size — smaller glyphs carry stronger strokes — so the product
 *      never carries a per-call-site stroke:
 *        size 16 → 2.0   size 20 → 1.9   size 24 → 1.8
 *      All values sit inside the §2.4 band (1.8–2.0).
 *   3. Decorative by default. Every render is `aria-hidden="true"`. An
 *      icon-only control MUST pass `label`; the adapter then sets
 *      role="img" + aria-label and removes aria-hidden. Text labels
 *      remain mandatory for navigation and destructive controls.
 *   4. No font glyphs. Nothing in the product imports the old MingCute
 *      font adapter; this module is the only icon surface outside the
 *      vendored shadcn library components (excluded by plan — they are
 *      generated library code, not product surfaces).
 */

import { useEffect, useState, type CSSProperties } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { QUE_ICON_POLICY_NAMES, strokeForPolicySize } from "../lib/icon-policy";

export type { QueIconPolicyName as QueIconName } from "../lib/icon-policy";

// ----------------------------- contract version -----------------------------

/** Pinned identity contract version — bumped when the family or scale changes. */
export const ICON_FAMILY = "hugeicons-stroke-rounded" as const;
export const ICON_ADAPTER_VERSION = "2.4.0" as const;

/** The sanctioned stroke-width band. No stroke may fall outside it. */
const ICON_STROKE_MIN = 1.8 as const;
const ICON_STROKE_MAX = 2.0 as const;

// ---------------------------------- names -----------------------------------

/**
 * Closed icon name set. Every product icon is referenced by its QUE_ROLE,
 * never by a raw Hugeicons identifier — glyph swaps stay a one-line change
 * in the table below instead of a repository-wide hunt.
 */
// NOTE: the closed name set lives in src/lib/icon-policy.ts (`QUE_ICON_POLICY_NAMES`).
// This file aliases it once; add names there (and a glyph entry in GLYPH_MAP
// below), never here.
const QUE_ICON_NAMES = QUE_ICON_POLICY_NAMES;

type QueIconName = (typeof QUE_ICON_NAMES)[number];

/**
 * The role → glyph table. Choosing a different glyph for an existing role
 * (e.g. a refresh variant) is a documented decision, not an accident:
 * update the table and the audit test will enforce the new shape.
 */
const GLYPH_MAP: Record<QueIconName, () => Promise<{ default: IconSvgElement }>> = {
  home: () => import("@hugeicons/core-free-icons/Home01Icon"),
  activity: () => import("@hugeicons/core-free-icons/Activity01Icon"),
  "calendar-check": () => import("@hugeicons/core-free-icons/CalendarCheckIcon"),
  "clipboard-list": () => import("@hugeicons/core-free-icons/ClipboardListIcon"),
  "file-text": () => import("@hugeicons/core-free-icons/File02Icon"),
  "layout-grid": () => import("@hugeicons/core-free-icons/Grid02Icon"),
  "layout-panel-top": () => import("@hugeicons/core-free-icons/LayoutTopIcon"),
  "list-checks": () => import("@hugeicons/core-free-icons/TaskDone01Icon"),
  megaphone: () => import("@hugeicons/core-free-icons/Megaphone01Icon"),
  "message-square-text": () => import("@hugeicons/core-free-icons/Chat01Icon"),
  "panel-left-close": () => import("@hugeicons/core-free-icons/PanelLeftCloseIcon"),
  "panel-left-open": () => import("@hugeicons/core-free-icons/PanelLeftOpenIcon"),
  percent: () => import("@hugeicons/core-free-icons/PercentIcon"),
  wallet: () => import("@hugeicons/core-free-icons/Wallet01Icon"),
  dollar: () => import("@hugeicons/core-free-icons/Dollar01Icon"),
  "message-quote": () => import("@hugeicons/core-free-icons/QuoteDownIcon"),
  building: () => import("@hugeicons/core-free-icons/Building01Icon"),
  "database-backup": () => import("@hugeicons/core-free-icons/DatabaseBackupIcon"),
  "list-todo": () => import("@hugeicons/core-free-icons/Task01Icon"),
  gauge: () => import("@hugeicons/core-free-icons/GaugeIcon"),
  landmark: () => import("@hugeicons/core-free-icons/LandmarkIcon"),
  badge: () => import("@hugeicons/core-free-icons/BadgeIcon"),
  "badge-dollar-sign": () => import("@hugeicons/core-free-icons/Dollar01Icon"),
  "receipt-text": () => import("@hugeicons/core-free-icons/ReceiptCentIcon"),
  receipt: () => import("@hugeicons/core-free-icons/ReceiptDollarIcon"),
  "scroll-text": () => import("@hugeicons/core-free-icons/Scroll01Icon"),
  scroll: () => import("@hugeicons/core-free-icons/ScrollIcon"),
  settings: () => import("@hugeicons/core-free-icons/Settings01Icon"),
  heart: () => import("@hugeicons/core-free-icons/HeartIcon"),
  "calendar-heart": () => import("@hugeicons/core-free-icons/CalendarHeartIcon"),
  "calendar-love": () => import("@hugeicons/core-free-icons/CalendarLove01Icon"),
  "users-round": () => import("@hugeicons/core-free-icons/UserMultipleIcon"),
  calendar: () => import("@hugeicons/core-free-icons/Calendar01Icon"),
  "calendar-range": () => import("@hugeicons/core-free-icons/CalendarRangeIcon"),
  inbox: () => import("@hugeicons/core-free-icons/InboxIcon"),
  mail: () => import("@hugeicons/core-free-icons/Mail01Icon"),
  search: () => import("@hugeicons/core-free-icons/Search01Icon"),
  plus: () => import("@hugeicons/core-free-icons/PlusSignIcon"),
  close: () => import("@hugeicons/core-free-icons/CrossIcon"),
  check: () => import("@hugeicons/core-free-icons/CheckIcon"),
  "check-circle": () => import("@hugeicons/core-free-icons/CircleCheckIcon"),
  "chevron-left": () => import("@hugeicons/core-free-icons/ChevronLeftIcon"),
  "chevron-right": () => import("@hugeicons/core-free-icons/ChevronRightIcon"),
  "chevron-up": () => import("@hugeicons/core-free-icons/ChevronUpIcon"),
  "chevron-down": () => import("@hugeicons/core-free-icons/ChevronDownIcon"),
  "arrow-left": () => import("@hugeicons/core-free-icons/ArrowLeft01Icon"),
  "arrow-right": () => import("@hugeicons/core-free-icons/ArrowRight01Icon"),
  "arrow-up": () => import("@hugeicons/core-free-icons/ArrowUp01Icon"),
  "arrow-down": () => import("@hugeicons/core-free-icons/ArrowDown01Icon"),
  menu: () => import("@hugeicons/core-free-icons/Menu01Icon"),
  bell: () => import("@hugeicons/core-free-icons/BellIcon"),
  user: () => import("@hugeicons/core-free-icons/UserIcon"),
  users: () => import("@hugeicons/core-free-icons/UserMultipleIcon"),
  clock: () => import("@hugeicons/core-free-icons/Clock01Icon"),
  trash: () => import("@hugeicons/core-free-icons/Delete02Icon"),
  dashboard: () => import("@hugeicons/core-free-icons/Layout01Icon"),
  "panel-left": () => import("@hugeicons/core-free-icons/PanelLeftIcon"),
  circle: () => import("@hugeicons/core-free-icons/CircleIcon"),
  "circle-dot": () => import("@hugeicons/core-free-icons/CircleDotIcon"),
  alert: () => import("@hugeicons/core-free-icons/Alert01Icon"),
  "alert-circle": () => import("@hugeicons/core-free-icons/AlertCircleIcon"),
  more: () => import("@hugeicons/core-free-icons/EllipsisIcon"),
  "grip-vertical": () => import("@hugeicons/core-free-icons/GripVerticalIcon"),
  "grip-horizontal": () => import("@hugeicons/core-free-icons/GripHorizontalIcon"),
  layers: () => import("@hugeicons/core-free-icons/Layers01Icon"),
  star: () => import("@hugeicons/core-free-icons/StarIcon"),
  sparkles: () => import("@hugeicons/core-free-icons/SparklesIcon"),
  shield: () => import("@hugeicons/core-free-icons/Shield01Icon"),
  "shield-check": () => import("@hugeicons/core-free-icons/Shield02Icon"),
  lock: () => import("@hugeicons/core-free-icons/LockIcon"),
  globe: () => import("@hugeicons/core-free-icons/Globe02Icon"),
  database: () => import("@hugeicons/core-free-icons/Database01Icon"),
  server: () => import("@hugeicons/core-free-icons/ServerStack01Icon"),
  cpu: () => import("@hugeicons/core-free-icons/CpuIcon"),
  "credit-card": () => import("@hugeicons/core-free-icons/CreditCardIcon"),
  message: () => import("@hugeicons/core-free-icons/Message01Icon"),
  send: () => import("@hugeicons/core-free-icons/TelegramIcon"),
  save: () => import("@hugeicons/core-free-icons/SaveIcon"),
  "external-link": () => import("@hugeicons/core-free-icons/ExternalLinkIcon"),
  list: () => import("@hugeicons/core-free-icons/ListStartIcon"),
  archive: () => import("@hugeicons/core-free-icons/ArchiveIcon"),
  refresh: () => import("@hugeicons/core-free-icons/Refresh01Icon"),
  "corner-down-right": () => import("@hugeicons/core-free-icons/CornerDownRightIcon"),
  quotes: () => import("@hugeicons/core-free-icons/QuotesIcon"),
  chart: () => import("@hugeicons/core-free-icons/BarChartIcon"),
  network: () => import("@hugeicons/core-free-icons/WebhookIcon"),
  help: () => import("@hugeicons/core-free-icons/HelpCircleIcon"),
  github: () => import("@hugeicons/core-free-icons/GithubIcon"),
  linkedin: () => import("@hugeicons/core-free-icons/Linkedin01Icon"),
  twitter: () => import("@hugeicons/core-free-icons/TwitterIcon"),
  smartphone: () => import("@hugeicons/core-free-icons/MobileNavigator01Icon"),
  zap: () => import("@hugeicons/core-free-icons/ZapIcon"),
  minus: () => import("@hugeicons/core-free-icons/MinusSignIcon"),
  "x-circle": () => import("@hugeicons/core-free-icons/CircleXIcon"),
  "calendar-clock": () => import("@hugeicons/core-free-icons/CalendarClockIcon"),
  "calendar-days": () => import("@hugeicons/core-free-icons/CalendarDaysIcon"),
  "user-add": () => import("@hugeicons/core-free-icons/UserAdd01Icon"),
  "user-check": () => import("@hugeicons/core-free-icons/UserCheck01Icon"),
  "bell-off": () => import("@hugeicons/core-free-icons/BellOffIcon"),
  "calendar-plus": () => import("@hugeicons/core-free-icons/CalendarPlusIcon"),
  "calendar-x": () => import("@hugeicons/core-free-icons/CalendarXIcon"),
  "inbox-unread": () => import("@hugeicons/core-free-icons/InboxUnreadIcon"),
  "search-minus": () => import("@hugeicons/core-free-icons/SearchMinusIcon"),
  "refresh-dot": () => import("@hugeicons/core-free-icons/RefreshDotIcon"),
};

// ---------------------------------- scale -----------------------------------

/**
 * The single stroke-width scale. Stroke is inversely related to size: a
 * 16px glyph at 1.8 reads thinner and blurrier than a 24px glyph at 2.0
 * relative to its body, so smaller sizes carry more ink.
 */
function strokeForSize(size: number): number {
  return strokeForPolicySize(size); // one scale, owned by the policy module
}

// ---------------------------------- types -----------------------------------

export interface QueIconProps {
  /** Closed icon name — the role, not the glyph. */
  name: QueIconName;
  /** Rendered size in px (Tailwind sizes map: h-4=16, h-5=20, h-6=24). */
  size?: number;
  /** Optional extra classes on the wrapper span. */
  className?: string;
  /**
   * Icon-only controls MUST set this. When set, the icon stops being
   * decorative and owns an accessible name instead.
   */
  label?: string;
  /** Color override — defaults to currentColor so text tokens rule. */
  color?: string;
  /**
   * Escape hatch for status-driven sizing (e.g. 32px panel icons). Values
   * below 12 or above 48 are rejected; the product scale stays 16–24.
   */
}

/** Icon size band: nothing decorative smaller than 12, nothing larger than 48. */
const ICON_SIZE_MIN = 12;
const ICON_SIZE_MAX = 48;

// --------------------------------- render -----------------------------------

let glyphCache: Record<string, IconSvgElement> | null = null;

/**
 * Resolve every pending glyph import up front. Static imports would defeat
 * the per-icon tree-shake path; dynamic imports keep only referenced
 * glyphs in the bundle while preloading them before first paint.
 */
async function preloadGlyphs(): Promise<Record<string, IconSvgElement>> {
  if (glyphCache) return glyphCache;
  const entries = await Promise.all(
    (Object.keys(GLYPH_MAP) as QueIconName[]).map(
      async (name) => [name, await GLYPH_MAP[name]()] as const,
    ),
  );
  const resolved: Record<string, IconSvgElement> = {};
  for (const [name, mod] of entries) {
    const glyph = (mod as { default?: IconSvgElement }).default ?? null;
    if (!glyph) {
      // Fail loudly: a broken glyph mapping is a visible product defect,
      // and silently dropping icons is worse than surfacing the failure.
      throw new Error(`[QueIcon] glyph module for "${name}" did not export a default glyph`);
    }
    resolved[name] = glyph;
  }
  glyphCache = resolved;
  return resolved;
}

// Start loading immediately so glyphs are cached before first paint. Rendering
// must not read this cache during the initial SSR/client render, though: the
// server can resolve a dynamic glyph before it emits HTML while the browser
// cannot, which produces an SVG-versus-placeholder hydration mismatch. Each
// icon adopts its glyph after mount below, making the initial markup identical
// on both sides while preserving the shared preload.
const glyphsPromise = preloadGlyphs();

/**
 * `<QueIcon>` — the only sanctioned icon component in product surfaces.
 *
 * Decorative usage (default, paired with a visible text label):
 *   <QueIcon name="calendar" size={16} />
 *
 * Icon-only control usage (requires label):
 *   <QueIcon name="close" size={16} label="Dismiss dialog" />
 */
export function QueIcon({
  name,
  size = 24,
  className,
  label,
  color = "currentColor",
}: QueIconProps) {
  if (size < ICON_SIZE_MIN || size > ICON_SIZE_MAX) {
    console.error(
      `[QueIcon] name="${name}" size=${size} is outside the sanctioned band (${ICON_SIZE_MIN}–${ICON_SIZE_MAX})`,
    );
    size = Math.max(ICON_SIZE_MIN, Math.min(ICON_SIZE_MAX, size));
  }

  const stroke = strokeForSize(size);
  const box: CSSProperties = {
    display: "inline-flex",
    width: size,
    height: size,
    flexShrink: 0,
    lineHeight: 0,
  };

  // Deliberately initialize as null even when the module cache is warm. React
  // must hydrate the same LoadingBox markup that SSR emitted; the ready glyph
  // is committed only after hydration has completed.
  const [glyph, setGlyph] = useState<IconSvgElement | null>(null);

  useEffect(() => {
    let mounted = true;
    setGlyph(null);
    void glyphsPromise.then((cache) => {
      if (mounted) setGlyph(cache[name] ?? null);
    });
    return () => {
      mounted = false;
    };
  }, [name]);

  if (label) {
    return (
      <span
        className={className}
        role="img"
        aria-label={label}
        style={box}
        data-que-icon={name}
        data-que-icon-labeled
      >
        {glyph ? (
          <HugeiconsIcon icon={glyph} size={size} color={color} strokeWidth={stroke} />
        ) : (
          <LoadingBox name={name} size={size} />
        )}
      </span>
    );
  }

  return (
    <span className={className} aria-hidden="true" style={box} data-que-icon={name}>
      {glyph ? (
        <HugeiconsIcon icon={glyph} size={size} color={color} strokeWidth={stroke} />
      ) : (
        <LoadingBox name={name} size={size} />
      )}
    </span>
  );
}

/**
 * Reserved layout slot rendered until the glyph module resolves. An empty
 * span would let surrounding content reflow when the glyph arrives; the
 * box holds the slot and stays invisible.
 */
function LoadingBox({ name, size }: { name: string; size: number }) {
  return (
    <span
      aria-hidden="true"
      data-que-icon-loading={name}
      style={{ display: "inline-block", width: size, height: size, visibility: "hidden" }}
    />
  );
}

// ---------------------------- name-set helpers ------------------------------
