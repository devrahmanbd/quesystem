/**
 * QUE icon adapter — the single sanctioned path for product icons.
 * Phase 2.4 (TODO.md §2.4).
 *
 * ICON_FAMILY: Hugeicons Stroke Rounded (`@hugeicons/core-free-icons` +
 * `@hugeicons/react`), verified before adoption:
 *   - License: MIT renderer; free icon pack allows unlimited personal AND
 *     commercial use; Pro styles (not used here) require a paid license.
 *   - Bundling: per-icon ESM imports, statically referenced by the
 *     closed GLYPH_MAP below, so all 104 glyphs ship in ONE shared
 *     chunk instead of ~104 per-glyph requests (Phase C follow-up:
 *     dynamic import() cost ~17 s of first-paint time on a 150 ms-RTT
 *     link while buying no bytes, because the old eager preload already
 *     fetched every glyph on every page).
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
 *   5. Animated variants (adapter v2.5.0, icon + colour refresh
 *      2026-11-23) are Animate UI Hugeicons — the SAME glyphs, animated.
 *      The wired set is closed in `src/lib/icon-policy.ts`
 *      (`QUE_ANIMATED_ICONS`): calendar-plus, check, plus. Each
 *      animated name renders its vendored component behind the same
 *      `name` + `size` API; stroke stays on the size-derived scale (the
 *      vendored default of 2 is overridden with the adapter stroke).
 *      Triggers only: `animateOnHover` on nav items and buttons,
 *      `animateOnTap` for touch, state-driven `animate` for genuine
 *      state changes. No `loop`, no `animateOnView`, no ambient motion.
 *      Reduced motion is respected by the Animate UI core — a reducing
 *      icon snaps to rest and never plays. A role with no animated
 *      variant renders its static glyph and ignores trigger props.
 */

import type { CSSProperties, ComponentType, ReactElement } from "react";
import { AnimateIcon } from "@animate-ui/react/icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { CalendarPlus as AnimatedCalendarPlusIcon } from "./animate-ui/icons/hugeicons/calendar-plus";
import { Check as AnimatedCheckIcon } from "./animate-ui/icons/hugeicons/check";
import { PlusSign as AnimatedPlusSignIcon } from "./animate-ui/icons/hugeicons/plus-sign";
import Activity01Icon from "@hugeicons/core-free-icons/Activity01Icon";
import Alert01Icon from "@hugeicons/core-free-icons/Alert01Icon";
import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import BadgeIcon from "@hugeicons/core-free-icons/BadgeIcon";
import BarChartIcon from "@hugeicons/core-free-icons/BarChartIcon";
import BellIcon from "@hugeicons/core-free-icons/BellIcon";
import BellOffIcon from "@hugeicons/core-free-icons/BellOffIcon";
import Location01Icon from "@hugeicons/core-free-icons/Location01Icon";
import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import Building01Icon from "@hugeicons/core-free-icons/Building01Icon";
import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
import CalendarCheckIcon from "@hugeicons/core-free-icons/CalendarCheckIcon";
import CalendarClockIcon from "@hugeicons/core-free-icons/CalendarClockIcon";
import CalendarDaysIcon from "@hugeicons/core-free-icons/CalendarDaysIcon";
import CalendarHeartIcon from "@hugeicons/core-free-icons/CalendarHeartIcon";
import CalendarLove01Icon from "@hugeicons/core-free-icons/CalendarLove01Icon";
import CalendarPlusIcon from "@hugeicons/core-free-icons/CalendarPlusIcon";
import CalendarRangeIcon from "@hugeicons/core-free-icons/CalendarRangeIcon";
import CalendarXIcon from "@hugeicons/core-free-icons/CalendarXIcon";
import Chat01Icon from "@hugeicons/core-free-icons/Chat01Icon";
import CheckIcon from "@hugeicons/core-free-icons/CheckIcon";
import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
import ChevronLeftIcon from "@hugeicons/core-free-icons/ChevronLeftIcon";
import ChevronRightIcon from "@hugeicons/core-free-icons/ChevronRightIcon";
import ChevronUpIcon from "@hugeicons/core-free-icons/ChevronUpIcon";
import CircleCheckIcon from "@hugeicons/core-free-icons/CircleCheckIcon";
import CircleDotIcon from "@hugeicons/core-free-icons/CircleDotIcon";
import CircleIcon from "@hugeicons/core-free-icons/CircleIcon";
import CircleXIcon from "@hugeicons/core-free-icons/CircleXIcon";
import ClipboardListIcon from "@hugeicons/core-free-icons/ClipboardListIcon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import CommandIcon from "@hugeicons/core-free-icons/CommandIcon";
import CornerDownRightIcon from "@hugeicons/core-free-icons/CornerDownRightIcon";
import CpuIcon from "@hugeicons/core-free-icons/CpuIcon";
import CreditCardIcon from "@hugeicons/core-free-icons/CreditCardIcon";
import CrossIcon from "@hugeicons/core-free-icons/CrossIcon";
import Database01Icon from "@hugeicons/core-free-icons/Database01Icon";
import DatabaseBackupIcon from "@hugeicons/core-free-icons/DatabaseBackupIcon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import Dollar01Icon from "@hugeicons/core-free-icons/Dollar01Icon";
import EllipsisIcon from "@hugeicons/core-free-icons/EllipsisIcon";
import ExternalLinkIcon from "@hugeicons/core-free-icons/ExternalLinkIcon";
import File02Icon from "@hugeicons/core-free-icons/File02Icon";
import GaugeIcon from "@hugeicons/core-free-icons/GaugeIcon";
import GithubIcon from "@hugeicons/core-free-icons/GithubIcon";
import Globe02Icon from "@hugeicons/core-free-icons/Globe02Icon";
import Grid02Icon from "@hugeicons/core-free-icons/Grid02Icon";
import GripHorizontalIcon from "@hugeicons/core-free-icons/GripHorizontalIcon";
import GripVerticalIcon from "@hugeicons/core-free-icons/GripVerticalIcon";
import HeartIcon from "@hugeicons/core-free-icons/HeartIcon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
import InboxUnreadIcon from "@hugeicons/core-free-icons/InboxUnreadIcon";
import LandmarkIcon from "@hugeicons/core-free-icons/LandmarkIcon";
import LaptopIcon from "@hugeicons/core-free-icons/LaptopIcon";
import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
import Layout01Icon from "@hugeicons/core-free-icons/Layout01Icon";
import LayoutTopIcon from "@hugeicons/core-free-icons/LayoutTopIcon";
import Link01Icon from "@hugeicons/core-free-icons/Link01Icon";
import Linkedin01Icon from "@hugeicons/core-free-icons/Linkedin01Icon";
import ListStartIcon from "@hugeicons/core-free-icons/ListStartIcon";
import LockIcon from "@hugeicons/core-free-icons/LockIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import Megaphone01Icon from "@hugeicons/core-free-icons/Megaphone01Icon";
import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import MinusSignIcon from "@hugeicons/core-free-icons/MinusSignIcon";
import MobileNavigator01Icon from "@hugeicons/core-free-icons/MobileNavigator01Icon";
import PaintBoardIcon from "@hugeicons/core-free-icons/PaintBoardIcon";
import PanelLeftCloseIcon from "@hugeicons/core-free-icons/PanelLeftCloseIcon";
import PanelLeftIcon from "@hugeicons/core-free-icons/PanelLeftIcon";
import PanelLeftOpenIcon from "@hugeicons/core-free-icons/PanelLeftOpenIcon";
import PercentIcon from "@hugeicons/core-free-icons/PercentIcon";
import PlusSignIcon from "@hugeicons/core-free-icons/PlusSignIcon";
import QuoteDownIcon from "@hugeicons/core-free-icons/QuoteDownIcon";
import QuotesIcon from "@hugeicons/core-free-icons/QuotesIcon";
import ReceiptCentIcon from "@hugeicons/core-free-icons/ReceiptCentIcon";
import ReceiptDollarIcon from "@hugeicons/core-free-icons/ReceiptDollarIcon";
import Refresh01Icon from "@hugeicons/core-free-icons/Refresh01Icon";
import RefreshDotIcon from "@hugeicons/core-free-icons/RefreshDotIcon";
import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
import Scroll01Icon from "@hugeicons/core-free-icons/Scroll01Icon";
import ScrollIcon from "@hugeicons/core-free-icons/ScrollIcon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import SearchMinusIcon from "@hugeicons/core-free-icons/SearchMinusIcon";
import ServerStack01Icon from "@hugeicons/core-free-icons/ServerStack01Icon";
import Settings01Icon from "@hugeicons/core-free-icons/Settings01Icon";
import Shield01Icon from "@hugeicons/core-free-icons/Shield01Icon";
import Shield02Icon from "@hugeicons/core-free-icons/Shield02Icon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import StarIcon from "@hugeicons/core-free-icons/StarIcon";
import Tablet01Icon from "@hugeicons/core-free-icons/Tablet01Icon";
import Task01Icon from "@hugeicons/core-free-icons/Task01Icon";
import TaskDone01Icon from "@hugeicons/core-free-icons/TaskDone01Icon";
import TelegramIcon from "@hugeicons/core-free-icons/TelegramIcon";
import TwitterIcon from "@hugeicons/core-free-icons/TwitterIcon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import UserCheck01Icon from "@hugeicons/core-free-icons/UserCheck01Icon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import UserMultipleIcon from "@hugeicons/core-free-icons/UserMultipleIcon";
import Video01Icon from "@hugeicons/core-free-icons/Video01Icon";
import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
import WebhookIcon from "@hugeicons/core-free-icons/WebhookIcon";
import ZapIcon from "@hugeicons/core-free-icons/ZapIcon";
import { QUE_ICON_POLICY_NAMES, strokeForPolicySize } from "../lib/icon-policy";

export type { QueIconPolicyName as QueIconName } from "../lib/icon-policy";

// ----------------------------- contract version -----------------------------

/** Pinned identity contract version — bumped when the family or scale changes. */
export const ICON_FAMILY = "hugeicons-stroke-rounded" as const;
export const ICON_ADAPTER_VERSION = "2.5.0" as const;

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
const GLYPH_MAP: Record<QueIconName, IconSvgElement> = {
  home: Home01Icon,
  activity: Activity01Icon,
  "calendar-check": CalendarCheckIcon,
  "clipboard-list": ClipboardListIcon,
  "file-text": File02Icon,
  "layout-grid": Grid02Icon,
  "layout-panel-top": LayoutTopIcon,
  "list-checks": TaskDone01Icon,
  megaphone: Megaphone01Icon,
  "message-square-text": Chat01Icon,
  "panel-left-close": PanelLeftCloseIcon,
  "panel-left-open": PanelLeftOpenIcon,
  percent: PercentIcon,
  wallet: Wallet01Icon,
  dollar: Dollar01Icon,
  "message-quote": QuoteDownIcon,
  building: Building01Icon,
  location: Location01Icon,
  "switch-view": ArrowDataTransferHorizontalIcon,
  "database-backup": DatabaseBackupIcon,
  "list-todo": Task01Icon,
  gauge: GaugeIcon,
  landmark: LandmarkIcon,
  badge: BadgeIcon,
  "badge-dollar-sign": Dollar01Icon,
  "receipt-text": ReceiptCentIcon,
  receipt: ReceiptDollarIcon,
  "scroll-text": Scroll01Icon,
  scroll: ScrollIcon,
  settings: Settings01Icon,
  heart: HeartIcon,
  "calendar-heart": CalendarHeartIcon,
  "calendar-love": CalendarLove01Icon,
  "users-round": UserMultipleIcon,
  calendar: Calendar01Icon,
  "calendar-range": CalendarRangeIcon,
  inbox: InboxIcon,
  mail: Mail01Icon,
  search: Search01Icon,
  plus: PlusSignIcon,
  close: CrossIcon,
  check: CheckIcon,
  "check-circle": CircleCheckIcon,
  "chevron-left": ChevronLeftIcon,
  "chevron-right": ChevronRightIcon,
  "chevron-up": ChevronUpIcon,
  "chevron-down": ChevronDownIcon,
  "arrow-left": ArrowLeft01Icon,
  "arrow-right": ArrowRight01Icon,
  "arrow-up": ArrowUp01Icon,
  "arrow-down": ArrowDown01Icon,
  menu: Menu01Icon,
  bell: BellIcon,
  user: UserIcon,
  users: UserMultipleIcon,
  clock: Clock01Icon,
  trash: Delete02Icon,
  dashboard: Layout01Icon,
  "panel-left": PanelLeftIcon,
  circle: CircleIcon,
  "circle-dot": CircleDotIcon,
  alert: Alert01Icon,
  "alert-circle": AlertCircleIcon,
  more: EllipsisIcon,
  "grip-vertical": GripVerticalIcon,
  "grip-horizontal": GripHorizontalIcon,
  layers: Layers01Icon,
  star: StarIcon,
  sparkles: SparklesIcon,
  shield: Shield01Icon,
  "shield-check": Shield02Icon,
  lock: LockIcon,
  globe: Globe02Icon,
  database: Database01Icon,
  server: ServerStack01Icon,
  cpu: CpuIcon,
  "credit-card": CreditCardIcon,
  message: Message01Icon,
  send: TelegramIcon,
  save: SaveIcon,
  "external-link": ExternalLinkIcon,
  list: ListStartIcon,
  archive: ArchiveIcon,
  refresh: Refresh01Icon,
  "corner-down-right": CornerDownRightIcon,
  quotes: QuotesIcon,
  chart: BarChartIcon,
  network: WebhookIcon,
  help: HelpCircleIcon,
  github: GithubIcon,
  linkedin: Linkedin01Icon,
  twitter: TwitterIcon,
  smartphone: MobileNavigator01Icon,
  zap: ZapIcon,
  minus: MinusSignIcon,
  "x-circle": CircleXIcon,
  "calendar-clock": CalendarClockIcon,
  "calendar-days": CalendarDaysIcon,
  "user-add": UserAdd01Icon,
  "user-check": UserCheck01Icon,
  "bell-off": BellOffIcon,
  "calendar-plus": CalendarPlusIcon,
  "calendar-x": CalendarXIcon,
  "inbox-unread": InboxUnreadIcon,
  "search-minus": SearchMinusIcon,
  "refresh-dot": RefreshDotIcon,
  // Phase C follow-up (perf): names product surfaces already rendered at
  // runtime but never entered the closed set (see icon-policy.ts).
  video: Video01Icon,
  command: CommandIcon,
  x: CrossIcon,
  laptop: LaptopIcon,
  tablet: Tablet01Icon,
  palette: PaintBoardIcon,
  link: Link01Icon,
};

/**
 * Props the adapter passes to a vendored animated icon. Narrow on purpose:
 * the adapter only ever drives size, colour, stroke, and the three
 * sanctioned triggers — never loop, delay, or view triggers.
 */
export interface QueAnimatedIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number | string;
  className?: string;
  /** Boolean triggers only: the adapter never names an animation. */
  animate?: boolean;
  animateOnHover?: boolean;
  animateOnTap?: boolean;
}

/**
 * The role → animated-component table (adapter v2.5.0). The closed set is
 * owned by `src/lib/icon-policy.ts` (`QUE_ANIMATED_ICONS` — name, registry
 * slug, shipped glyph, verification basis); this map is the component side
 * of the same decision, and the audit test asserts the two agree. A role
 * absent here renders its static GLYPH_MAP glyph and ignores trigger
 * props — there is no fallback animated family and no second drawing.
 */
const ANIMATED_MAP: Partial<Record<QueIconName, ComponentType<QueAnimatedIconProps>>> = {
  "calendar-plus": AnimatedCalendarPlusIcon,
  check: AnimatedCheckIcon,
  plus: AnimatedPlusSignIcon,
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
   * State-driven animation for a role with an animated variant: plays
   * while true. Used only for genuine state changes — e.g. the check
   * draws when a booking is confirmed. When undefined the icon inherits
   * its parent `<QueIconTrigger>`'s triggers, or stays static. Roles
   * without an animated variant ignore all three trigger props and
   * render their static glyph.
   */
  animate?: boolean;
  /**
   * Animate while the pointer is over the icon. Prefer
   * `<QueIconTrigger>` at the control (nav link, button) so hovering
   * the whole control animates the icon; this prop is the icon-level
   * form for icon-only controls. Never pass `false` explicitly — false
   * counts as "provided" to the animation core and would detach the
   * icon from a parent trigger. Omit it instead.
   */
  animateOnHover?: boolean;
  /** Animate while pressed — the touch form of `animateOnHover`. */
  animateOnTap?: boolean;
  /**
   * Escape hatch for status-driven sizing (e.g. 32px panel icons). Values
   * below 12 or above 48 are rejected; the product scale stays 16–24.
   */
}

/** Icon size band: nothing decorative smaller than 12, nothing larger than 48. */
const ICON_SIZE_MIN = 12;
const ICON_SIZE_MAX = 48;

// --------------------------------- render -----------------------------------

// --------------------------------- loading ----------------------------------
// Phase C follow-up (perf): glyphs are STATIC imports, not dynamic import().
// The old lazy map fired one HTTP request per glyph (~104 chunks, ~17 s of
// icon traffic on a 150 ms-RTT link — the dominant cost of every first
// paint). That laziness bought nothing: the old eager preloader already imported
// every glyph in the map up front on every page, so the bundle already
// contained all 104 glyphs; the split only multiplied the request count.
// Static imports collapse them into the shared chunk (~150 kB raw,
// ~50 kB gzip) and render synchronously on first paint, identically on
// the server and the client — so there is no placeholder, no post-mount
// adoption, and no SSR/client mismatch to guard against.
/**
 * `<QueIcon>` — the only sanctioned icon component in product surfaces.
 *
 * Decorative usage (default, paired with a visible text label):
 *   <QueIcon name="calendar" size={16} />
 *
 * Icon-only control usage (requires label):
 *   <QueIcon name="close" size={16} label="Dismiss dialog" />
 *
 * Animated usage (roles in `QUE_ANIMATED_ICONS` only):
 *   <QueIconTrigger animateOnHover animateOnTap>
 *     <button type="button"><QueIcon name="plus" size={16} /> Add</button>
 *   </QueIconTrigger>
 *   <QueIcon name="check" size={16} animate />
 */
export function QueIcon({
  name,
  size = 24,
  className,
  label,
  color = "currentColor",
  animate,
  animateOnHover,
  animateOnTap,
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

  // Animated variant (adapter v2.5.0): the same glyph, animated. The
  // vendored component's default stroke (2) is overridden with the
  // adapter's size-derived stroke, and only the trigger props the caller
  // actually set are forwarded — an explicit `false` would detach the
  // icon from a parent `<QueIconTrigger>`, so unset props stay unset.
  // The wrapper span is identical to the static path (same data hooks,
  // same decorative/labelled contract) so hover-colour rules and tests
  // treat animated and static icons alike. `data-que-icon-animated`
  // marks the animated renders for inspection.
  const Animated = ANIMATED_MAP[name];
  if (Animated) {
    const triggerProps = {
      ...(animate !== undefined ? { animate } : {}),
      ...(animateOnHover !== undefined ? { animateOnHover } : {}),
      ...(animateOnTap !== undefined ? { animateOnTap } : {}),
    };
    const animatedNode = (
      <Animated size={size} color={color} strokeWidth={stroke} {...triggerProps} />
    );
    if (label) {
      return (
        <span
          className={className}
          role="img"
          aria-label={label}
          style={box}
          data-que-icon={name}
          data-que-icon-labeled
          data-que-icon-animated
        >
          {animatedNode}
        </span>
      );
    }
    return (
      <span
        className={className}
        aria-hidden="true"
        style={box}
        data-que-icon={name}
        data-que-icon-animated
      >
        {animatedNode}
      </span>
    );
  }

  // Static map: the glyph is present on first render, server and client
  // alike, for every name in the closed set. There is no loading state.
  // Call sites outside the set still exist at runtime (CMS block data,
  // `as any` casts — the icon widget's `props.name`, the container
  // picker's `icon`), so an unknown name must degrade to an inert slot,
  // never a crash: passing `undefined` to HugeiconsIcon throws React #520
  // ("currentIcon is not iterable"). The slot keeps the old lazy map's
  // runtime behaviour for unknown names (invisible, same geometry).
  const glyph = GLYPH_MAP[name];
  if (!glyph) {
    console.error(`[QueIcon] unknown icon name "${name}" — rendering an inert slot`);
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
          <UnknownIconSlot name={name} size={size} />
        </span>
      );
    }
    return (
      <span className={className} aria-hidden="true" style={box} data-que-icon={name}>
        <UnknownIconSlot name={name} size={size} />
      </span>
    );
  }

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
        <HugeiconsIcon icon={glyph} size={size} color={color} strokeWidth={stroke} />
      </span>
    );
  }

  return (
    <span className={className} aria-hidden="true" style={box} data-que-icon={name}>
      <HugeiconsIcon icon={glyph} size={size} color={color} strokeWidth={stroke} />
    </span>
  );
}

/**
 * `<QueIconTrigger>` — parent-owned animation triggers for one control.
 *
 * Wrap exactly one control (a nav link, a button) so hovering or pressing
 * the WHOLE control animates the animated `<QueIcon>`s inside it. The
 * triggers merge onto the child element (`asChild`), so the control's
 * layout, navigation, and handlers are untouched — only pointer
 * enter/leave/down/up are observed. Animated icons with no trigger props
 * of their own inherit these triggers from context; static icons are
 * unaffected; an icon with its own explicit trigger props keeps them.
 *
 * Only hover and tap are offered here, both on by default. There is no
 * loop and no view trigger to pass: a looping status icon would read as
 * an unread alert, and ambient animation is out of the workspace
 * contract. Reduced motion is respected by the animation core.
 *
 *   <QueIconTrigger animateOnHover animateOnTap>
 *     <Link to="/dashboard/bookings"><QueIcon name="plus" size={16} /> Bookings</Link>
 *   </QueIconTrigger>
 */
export function QueIconTrigger({
  children,
  animateOnHover = true,
  animateOnTap = true,
}: {
  /** Exactly one control element (a link, a button, an anchor). */
  children: ReactElement;
  /** Animate while the pointer is over the control (ignored on touch). */
  animateOnHover?: boolean;
  /** Animate while the control is pressed. */
  animateOnTap?: boolean;
}) {
  return (
    <AnimateIcon asChild animateOnHover={animateOnHover} animateOnTap={animateOnTap}>
      {children}
    </AnimateIcon>
  );
}

/**
 * Inert layout slot for names outside the closed set (CMS data, `as any`
 * casts). Same geometry as a rendered glyph so surrounding content never
 * reflows; invisible; never a crash. This is an ERROR fallback, not a
 * loading state — known names always render their glyph synchronously.
 */
function UnknownIconSlot({ name, size }: { name: string; size: number }) {
  return (
    <span
      aria-hidden="true"
      data-que-icon-unknown={name}
      style={{ display: "inline-block", width: size, height: size, visibility: "hidden" }}
    />
  );
}

// ---------------------------- name-set helpers ------------------------------
