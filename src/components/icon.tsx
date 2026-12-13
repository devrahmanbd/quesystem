/**
 * QUE icon adapter — the single sanctioned path for product icons.
 *
 * ICON SOURCE OF TRUTH (adapter 3.0.0, owner direction 2026-12-14:
 * "use the same icon and style from code.html"): the Stitch reference
 * HTML committed at
 * `docs/design/stitch-que-dashboard-visual-refinement/que_*_desktop/code.html`.
 * The six desktop references carry 81 inline SVGs / 14 distinct drawings
 * (QUE mark, collapse + calendar chevrons, Home, Calendar, Bookings
 * clipboard-list, Recovery rotate-ccw, Services file-text, Customers
 * user, Team users, Availability clock, Workspace-settings gear,
 * topbar search, location/account chevron-down). Those 14 drawings are
 * vendored VERBATIM below as `Reference*` components — same paths,
 * circles and rects, 24 viewBox, stroke-width 1.8 (QUE mark 2.2 with
 * its ink/blue two-colour strokes), round linecap/linejoin. They are
 * NOT the current lucide-react drawings of the same names (the
 * reference gear, home, calendar, user, clock and search all differ
 * from lucide 0.575 geometry), so they must never be "simplified"
 * back to library imports.
 *
 * Roles with no reference counterpart (plus, check, calendar-plus,
 * table/filter/status actions, builder and marketing roles, …) render
 * the canonical Lucide glyph for that role (ISC-licensed,
 * lucide-react, already a dependency) in the same stroke system:
 * 24 viewBox, constant 1.8 stroke, round caps/joins. No Hugeicons
 * glyphs remain in the adapter; the previous family is retired.
 *
 * Rules (enforced by tests/unit/icon-adapter.test.ts):
 *   1. A CLOSED name set (`QUE_ICON_POLICY_NAMES` in
 *      `src/lib/icon-policy.ts`). Call sites reference roles, never raw
 *      SVG or library glyphs; glyph swaps stay in GLYPH_MAP.
 *   2. ONE stroke width: constant 1.8 on the 24 viewBox at every
 *      rendered size, so painted stroke scales with the glyph —
 *      18px nav icons paint 1.35px, 16px control icons 1.2px,
 *      exactly as the reference renders. The QUE mark is the sole
 *      exception (reference stroke 2.2, fixed ink/blue colours).
 *   3. Decorative by default (`aria-hidden="true"`). Icon-only
 *      controls MUST pass `label`; the adapter then sets role="img"
 *      + aria-label. Text labels remain mandatory for navigation and
 *      destructive controls.
 *   4. No animated variants. The previously vendored Animate UI
 *      Hugeicons (calendar-plus, check, plus) drew the retired
 *      family; the reference glyph wins, so those roles now render
 *      static Lucide glyphs and trigger props are accepted for API
 *      compatibility but inert. `QUE_ANIMATED_ICONS` is empty.
 *   5. Direct lucide-react imports belong ONLY here (and the vendored
 *      shadcn ui/* library); product surfaces use this adapter or the
 *      `icons.tsx` shim.
 */

import type { ComponentType, CSSProperties, ReactElement, ReactNode } from "react";
import {
  Activity,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Badge,
  BadgeDollarSign,
  Bell,
  BellOff,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  CalendarPlus,
  CalendarRange,
  CalendarX,
  ChartColumn,
  Check,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDot,
  CircleHelp,
  CircleX,
  Command,
  CornerDownRight,
  Cpu,
  CreditCard,
  Database,
  DatabaseBackup,
  DollarSign,
  Ellipsis,
  ExternalLink,
  Gauge,
  Github,
  Globe,
  GripHorizontal,
  GripVertical,
  Heart,
  Inbox,
  Landmark,
  Laptop,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LayoutPanelTop,
  Link,
  Linkedin,
  List,
  ListChecks,
  ListTodo,
  Lock,
  Mail,
  MailOpen,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquareQuote,
  MessageSquareText,
  Minus,
  Network,
  Palette,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  Plus,
  Quote,
  Receipt,
  ReceiptText,
  RefreshCcwDot,
  Save,
  Scroll,
  ScrollText,
  SearchX,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Tablet,
  Trash2,
  TriangleAlert,
  Twitter,
  UserCheck,
  UserPlus,
  UsersRound,
  Video,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { QUE_ICON_POLICY_NAMES, strokeForPolicySize } from "../lib/icon-policy";

export type { QueIconPolicyName as QueIconName } from "../lib/icon-policy";

/** Pinned identity contract version — bumped when the family changes. */
export const ICON_FAMILY = "stitch-reference" as const;
export const ICON_ADAPTER_VERSION = "3.0.0" as const;

/** The sanctioned stroke width: one constant value at every size. */
const ICON_STROKE_MIN = 1.8 as const;
const ICON_STROKE_MAX = 1.8 as const;
void ICON_STROKE_MIN;
void ICON_STROKE_MAX;

const QUE_ICON_NAMES = QUE_ICON_POLICY_NAMES;
type QueIconName = (typeof QUE_ICON_NAMES)[number];

/** Props every glyph in GLYPH_MAP accepts (Lucide and reference alike). */
interface GlyphProps {
  size?: number;
  color?: string;
  strokeWidth?: number | string;
}
type GlyphComponent = ComponentType<GlyphProps>;

/**
 * Build a reference glyph: the exact inner SVG markup from the Stitch
 * code.html files, on the reference root attributes (24 viewBox, fill
 * none, stroke currentColor, stroke-width 1.8, round linecap/linejoin).
 * The home reference declares round caps/joins explicitly; the other
 * files omit them, and round is the reference stroke system the owner
 * directed, so it is applied uniformly.
 */
function referenceIcon(children: ReactNode): GlyphComponent {
  function ReferenceGlyph({ size = 24, color = "currentColor", strokeWidth = 1.8 }: GlyphProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
    );
  }
  return ReferenceGlyph;
}

/* ---- Exact reference drawings (verbatim from code.html) ---- */

/** QUE mark — sidebar brand block, 18px, stroke 2.2, ink circle + blue slash. */
const ReferenceQueMark: GlyphComponent = function ReferenceQueMark({ size = 18 }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" stroke="#07111F" strokeWidth="2.2" />
      <path d="M15.5 15.5L20 20" stroke="#2F6BFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

/** Home — sidebar nav, 18px. */
const ReferenceHome = referenceIcon(
  <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
);
/** Calendar — sidebar nav, 18px. */
const ReferenceCalendar = referenceIcon(
  <>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18" />
  </>,
);
/** Bookings (clipboard-list) — sidebar nav, 18px. */
const ReferenceClipboardList = referenceIcon(
  <>
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="4" rx="1" />
    <path d="M9 12h6M9 16h4" />
  </>,
);
/** Recovery (rotate-ccw) — sidebar nav, 18px. */
const ReferenceRefresh = referenceIcon(
  <>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </>,
);
/** Services (file-text) — sidebar nav, 18px. */
const ReferenceFileText = referenceIcon(
  <>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6M9 13h6M9 17h4" />
  </>,
);
/** Customers (user) — sidebar nav, 18px. */
const ReferenceUser = referenceIcon(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0 1 16 0" />
  </>,
);
/** Team (users) — sidebar nav, 18px. */
const ReferenceUsers = referenceIcon(
  <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </>,
);
/** Availability (clock) — sidebar nav, 18px. */
const ReferenceClock = referenceIcon(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>,
);
/** Workspace settings (gear) — sidebar footer, 18px. */
const ReferenceSettings = referenceIcon(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>,
);
/** Search — topbar trigger, 16px. */
const ReferenceSearch = referenceIcon(
  <>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </>,
);
/** Chevron-left — sidebar collapse + calendar toolbar, 16px. */
const ReferenceChevronLeft = referenceIcon(<path d="M15 18l-6-6 6-6" />);
/** Chevron-right — calendar toolbar, 16px. */
const ReferenceChevronRight = referenceIcon(<path d="m9 18 6-6-6-6" />);
/** Chevron-down — location/account menus, 16px. */
const ReferenceChevronDown = referenceIcon(<path d="m6 9 6 6 6-6" />);
/**
 * Chevron-up — no reference counterpart; the exact mirror of the
 * reference chevron-down in the same stroke system.
 */
const ReferenceChevronUp = referenceIcon(<path d="m18 15-6-6-6 6" />);

/**
 * The role → glyph table. Reference roles point at the verbatim
 * `Reference*` drawings above; every other role points at the
 * canonical Lucide glyph for that role. Choosing a different glyph
 * for an existing role is a documented decision: update this table
 * and the audit test will enforce the new shape.
 */
const GLYPH_MAP: Record<QueIconName, GlyphComponent> = {
  home: ReferenceHome,
  calendar: ReferenceCalendar,
  "calendar-range": CalendarRange,
  inbox: Inbox,
  mail: Mail,
  search: ReferenceSearch,
  plus: Plus,
  close: X,
  check: Check,
  "check-circle": CircleCheck,
  "chevron-left": ReferenceChevronLeft,
  "chevron-right": ReferenceChevronRight,
  "chevron-up": ReferenceChevronUp,
  "chevron-down": ReferenceChevronDown,
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  "arrow-up": ArrowUp,
  "arrow-down": ArrowDown,
  menu: Menu,
  bell: Bell,
  user: ReferenceUser,
  users: ReferenceUsers,
  "users-round": UsersRound,
  clock: ReferenceClock,
  trash: Trash2,
  building: Building2,
  location: MapPin,
  "switch-view": ArrowLeftRight,
  dashboard: LayoutDashboard,
  "panel-left": PanelLeft,
  "panel-left-close": PanelLeftClose,
  "panel-left-open": PanelLeftOpen,
  "layout-panel-top": LayoutPanelTop,
  "layout-grid": LayoutGrid,
  "clipboard-list": ReferenceClipboardList,
  "file-text": ReferenceFileText,
  circle: Circle,
  "circle-dot": CircleDot,
  alert: TriangleAlert,
  "alert-circle": CircleAlert,
  more: Ellipsis,
  "grip-vertical": GripVertical,
  "grip-horizontal": GripHorizontal,
  layers: Layers,
  star: Star,
  sparkles: Sparkles,
  shield: Shield,
  "shield-check": ShieldCheck,
  landmark: Landmark,
  badge: Badge,
  lock: Lock,
  globe: Globe,
  database: Database,
  "database-backup": DatabaseBackup,
  server: Server,
  cpu: Cpu,
  "credit-card": CreditCard,
  "badge-dollar-sign": BadgeDollarSign,
  message: MessageSquare,
  send: Send,
  save: Save,
  "external-link": ExternalLink,
  list: List,
  "list-todo": ListTodo,
  "list-checks": ListChecks,
  archive: Archive,
  refresh: ReferenceRefresh,
  "corner-down-right": CornerDownRight,
  quotes: Quote,
  chart: ChartColumn,
  activity: Activity,
  gauge: Gauge,
  megaphone: Megaphone,
  network: Network,
  help: CircleHelp,
  github: Github,
  linkedin: Linkedin,
  twitter: Twitter,
  smartphone: Smartphone,
  zap: Zap,
  minus: Minus,
  "x-circle": CircleX,
  "calendar-clock": CalendarClock,
  "calendar-days": CalendarDays,
  "user-add": UserPlus,
  "user-check": UserCheck,
  "bell-off": BellOff,
  "calendar-plus": CalendarPlus,
  "calendar-x": CalendarX,
  "calendar-check": CalendarCheck,
  "calendar-heart": CalendarHeart,
  "calendar-love": CalendarHeart,
  "inbox-unread": MailOpen,
  "search-minus": SearchX,
  "refresh-dot": RefreshCcwDot,
  "receipt-text": ReceiptText,
  receipt: Receipt,
  "scroll-text": ScrollText,
  scroll: Scroll,
  settings: ReferenceSettings,
  heart: Heart,
  dollar: DollarSign,
  "message-square-text": MessageSquareText,
  "message-quote": MessageSquareQuote,
  percent: Percent,
  wallet: Wallet,
  video: Video,
  command: Command,
  x: X,
  laptop: Laptop,
  tablet: Tablet,
  palette: Palette,
  link: Link,
  "que-mark": ReferenceQueMark,
};

/** The single stroke width: constant 1.8 at every size. */
function strokeForSize(size: number): number {
  return strokeForPolicySize(size);
}

export interface QueIconProps {
  /** Closed icon name — the role, not the glyph. */
  name: QueIconName;
  /** Rendered size in px (nav 18, topbar/toolbar 16 per the reference). */
  size?: number;
  /** Optional extra classes on the wrapper span. */
  className?: string;
  /** Icon-only controls MUST set this (accessible name). */
  label?: string;
  /** Color override — defaults to currentColor so text tokens rule. */
  color?: string;
  /**
   * Retired animation triggers (adapter 3.0.0): accepted so existing
   * call sites keep compiling, but inert — the reference glyphs are
   * static and no animated variant is wired. Do not add new uses.
   */
  animate?: boolean;
  animateOnHover?: boolean;
  animateOnTap?: boolean;
}

/** Icon size band: nothing decorative smaller than 12, nothing larger than 48. */
const ICON_SIZE_MIN = 12;
const ICON_SIZE_MAX = 48;

/**
 * `<QueIcon>` — the only sanctioned icon component in product surfaces.
 *
 * Decorative usage (default, paired with a visible text label):
 *   <QueIcon name="calendar" size={18} />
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
  animate,
  animateOnHover,
  animateOnTap,
}: QueIconProps) {
  void animate;
  void animateOnHover;
  void animateOnTap;
  if (size < ICON_SIZE_MIN || size > ICON_SIZE_MAX) {
    console.error(
      `[QueIcon] icon size name="${name}" size=${size} is outside the sanctioned band (${ICON_SIZE_MIN}–${ICON_SIZE_MAX})`,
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

  // Unknown names exist at runtime (CMS block data, `as any` casts):
  // degrade to an inert slot, never a crash.
  const Glyph = GLYPH_MAP[name];
  if (!Glyph) {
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

  const glyph = <Glyph size={size} color={color} strokeWidth={stroke} />;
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
        {glyph}
      </span>
    );
  }
  return (
    <span className={className} aria-hidden="true" style={box} data-que-icon={name}>
      {glyph}
    </span>
  );
}

/**
 * `<QueIconTrigger>` — retained API, now a pass-through (adapter
 * 3.0.0 retired the animated variants; see the header). It renders
 * its single control child untouched so layout, navigation and
 * handlers are unchanged. Do not add new uses.
 */
export function QueIconTrigger({
  children,
}: {
  children: ReactElement;
  animateOnHover?: boolean;
  animateOnTap?: boolean;
}) {
  return children;
}

/**
 * Inert layout slot for names outside the closed set. Same geometry
 * as a rendered glyph so surrounding content never reflows.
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
