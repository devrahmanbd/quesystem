/**
 * Prism Control shell — contract v5.0.0.
 *
 * This module is the single source of truth for the Phase 4.1 "Subscriber
 * Operating System" shell requirements. Every rule below is machine-checked
 * by `tests/unit/prism-shell.test.ts`; editing this file without updating the
 * audit (or vice versa) fails the build. The shell is rebuilt around a compact,
 * fixed desktop rail and a separate labelled mobile sheet; there is no
 * intermediate or hover-expanded rail state to make the navigation ambiguous.
 * Navigation, header cluster, spacing, and panel surfaces are all
 * governed here — no page may introduce arbitrary width, padding, or shadow
 * values, and no authenticated shell may borrow `RootShell` components, root
 * tokens, or root navigation.
 *
 * Design language summary (from the design brief):
 * - The rail and the top bar are material surfaces that separate navigation
 *   from content. Content regions are legible mineral panels — opaque,
 *   hairline-ruled, ink on stone — never glass containers.
 * - The header cluster carries exactly four things: company identity, the
 *   active role, account/profile control, and a contextual live signal.
 * - Owner-directed Stitch composition (2026-12-13): the rail is exactly
 *   Daily work — Home, Calendar, Bookings, Recovery — then Catalog &
 *   people — Services, Customers, Team, Availability — with Workspace
 *   settings as the sidebar footer utility. Locations and Reports left
 *   primary navigation in this round (live routes, reachable by direct
 *   URL, the settings hub, and the command palette); Inbox, Meetings,
 *   Leads, Content/Pages/Forms/Newsletter, Booking embed, Billing, and
 *   Integrations likewise remain live routes, not primary navigation.
 *   Staged capabilities (Communications, QUE Agent, MCP) are never daily
 *   nav: they are discoverable through the command palette only.
 */

export const PRISM_SHELL_CONTRACT_VERSION = "5.0.0";

/* ---------------------------------------------------------------------------
 * 1. Shell separation.
 *
 * TeamShell remains dedicated to the subscriber workspace. RootShell owns the
 * marketing/admin roots. The two must never share components, tokens, or
 * navigation; the audit scans for forbidden cross-imports.
 * --------------------------------------------------------------------------- */

/** Files belonging to the dedicated team (workspace) shell. */
export const TEAM_SHELL_FILES = ["src/components/team-shell.tsx"] as const;

/** Files belonging to the root/marketing shell. */
export const ROOT_SHELL_FILES = ["src/components/root-shell.tsx"] as const;

/** Root-shell components a team shell must never import. */
export const FORBIDDEN_TEAM_IMPORTS_FROM_ROOT = [
  "root-shell",
  "site-nav",
  "marketing-page",
  "cookie-consent",
] as const;

/** Team-shell components/marketing surfaces that must never enter a root shell. */
export const FORBIDDEN_ROOT_IMPORTS_FROM_TEAM = [
  "team-shell",
  "live-workline",
  "workspace-foundation",
] as const;

/* ---------------------------------------------------------------------------
 * 2. Navigation modes.
 *
 * The desktop rail stays at one predictable width. Small screens use the
 * labelled, focus-managed mobile sheet. Hover must never reveal a hidden
 * navigation state, avoiding the old half-collapsed rail failure mode.
 * --------------------------------------------------------------------------- */

export const WORKSPACE_NAVIGATION_MODES = ["fixed-desktop-rail", "mobile-sheet"] as const;

/* ---------------------------------------------------------------------------
 * 3. Header cluster.
 *
 * Exactly four responsibilities, one per element group. Anything else in the
 * header is decorative at most and interactive at worst — both are audited.
 *
 * Phase C design direction: status pills left the header entirely. The
 * fourth member was the page's single primary action (Book on Today);
 * workspace status lives in a status card inside the page content.
 * Step 2 moved that single primary action into the Today page header
 * (New booking, in the decision deck), so the shell cluster is three
 * members and the page header owns the action.
 * --------------------------------------------------------------------------- */

export const HEADER_CLUSTER_MEMBERS = [
  "company-identity",
  "active-role",
  "account-profile-control",
] as const;

/* ---------------------------------------------------------------------------
 * 4. Content surfaces — mineral panels, not glass.
 *
 * "Glass" = translucent layers that blur content behind them (backdrop-blur
 * large values, opacity-driven translucency for content containers). Mineral
 * panels are opaque stone surfaces with hairline rules and inset light. The
 * rail/top bar may be material (lightly tinted, like paper on a desk); the
 * content they separate must be mineral.
 * --------------------------------------------------------------------------- */

/** CSS class that content regions must use for mineral panel surfaces. */
export const MINERAL_PANEL_CLASS = "workspace-panel";

/** Glass-pattern fragments the audit fails on inside content regions. */
export const GLASS_TOKEN_PATTERNS = ["backdrop-blur-xl", "backdrop-blur-2xl", "backdrop-blur-3xl"];

/* ---------------------------------------------------------------------------
 * 5. Navigation order.
 *
 * The owner rail sequence is the Stitch composition, exactly: Home,
 * Calendar, Bookings, Recovery (Daily work), then Services, Customers,
 * Team, Availability (Catalog & people). The mobile dock carries the
 * first five destinations of this sequence. Role filtering and
 * `preload="intent"` remain in force.
 * --------------------------------------------------------------------------- */

export type NavGroupId = "Work" | "Business" | "Growth" | "System";

export const NAV_GROUP_ORDER: readonly NavGroupId[] = ["Work", "Business", "Growth", "System"];

export type DailyNavKey =
  | "home"
  | "calendar"
  | "bookings"
  | "recovery"
  | "services"
  | "customers"
  | "team"
  | "availability";

/**
 * The daily-work sequence the audit pins against `teamLinks`. Paths are the
 * source of truth; labels and icons live next to them so the audit can verify
 * both identity and order in one pass.
 */
export const DAILY_NAV_ORDER: readonly { key: DailyNavKey; to: string; label: string }[] = [
  { key: "home", to: "/dashboard", label: "Home" },
  { key: "calendar", to: "/dashboard/calendar", label: "Calendar" },
  { key: "bookings", to: "/dashboard/bookings", label: "Bookings" },
  { key: "recovery", to: "/dashboard/recovery", label: "Recovery" },
  { key: "services", to: "/dashboard/services", label: "Services" },
  { key: "customers", to: "/dashboard/customers", label: "Customers" },
  { key: "team", to: "/dashboard/staff", label: "Team" },
  { key: "availability", to: "/dashboard/availability", label: "Availability" },
];

export const DAILY_NAV_PATHS: readonly string[] = DAILY_NAV_ORDER.map((entry) => entry.to);

/* ---------------------------------------------------------------------------
 * 6. Mobile sheet accessibility invariants.
 *
 * The sheet must be focus-trapped, return focus to its trigger on close,
 * announce route changes, and lock body scroll without causing layout shift
 * (the lock is an `overflow` style on the same element across open/close —
 * never a scrollbar-gutter swap that moves content).
 * --------------------------------------------------------------------------- */

export const MOBILE_SHEET_INVARIANTS = [
  "focus-trap",
  "return-focus-to-trigger",
  "route-change-announcement",
  "scroll-lock-no-shift",
] as const;

/* ---------------------------------------------------------------------------
 * 7. Explicit spacing grid.
 *
 * Content regions use the grid below. Pages render panels with
 * `workspace-panel` + the panel spacing tokens; arbitrary `p-[37px]`,
 * `w-[415px]`, or `shadow-[0_2px_8px_...]` values anywhere under
 * `src/routes/_authenticated` or inside shell components fail the audit.
 * --------------------------------------------------------------------------- */

export const SPACING_GRID = {
  /** Space steps content regions may use (rem). Anything else is arbitrary. */
  spaceStepsRem: [0, 0.25, 0.375, 0.5, 0.625, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 6, 8] as const,
  /** Panel inner padding (rem) at desktop and collapsed mobile. */
  panelPaddingDesktopRem: 1.5,
  panelPaddingMobileRem: 1,
  /** Main region horizontal padding (rem) at desktop and mobile. */
  mainPaddingDesktopRem: 2,
  mainPaddingMobileRem: 1,
} as const;

/** Arbitrary-value patterns (Tailwind bracket notation) the audit fails on. */
export const ARBITRARY_VALUE_PATTERN = /[pwsh]-\[[^\]]+\]/;

/* ---------------------------------------------------------------------------
 * 8. Preload policy (inherited from Phase 2.x shell contracts). */
export const PRELOAD_POLICY = "intent" as const;

/* ---------------------------------------------------------------------------
 * Helpers consumed by the TeamShell. Exported so the audit can verify the
 * same constants power the component.
 * --------------------------------------------------------------------------- */

/** Order a raw link array into the daily-work-first sequence (pure). */
export function orderNavLinks<T extends { to: string; group: NavGroupId }>(
  links: readonly T[],
): T[] {
  const byPath = new Map(DAILY_NAV_ORDER.map((entry, index) => [entry.to, index]));
  const groupRank = new Map(NAV_GROUP_ORDER.map((g, i) => [g, i])) as Map<
    NavGroupId,
    number
  > as Map<string, number>;
  return [...links].sort((a, b) => {
    const ai = byPath.has(a.to) ? 0 : 1;
    const bi = byPath.has(b.to) ? 0 : 1;
    if (ai !== bi) return ai - bi;
    const aDaily = byPath.get(a.to);
    const bDaily = byPath.get(b.to);
    if (aDaily !== undefined && bDaily !== undefined && aDaily !== bDaily) return aDaily - bDaily;
    const ag = groupRank.get(a.group) ?? 99;
    const bg = groupRank.get(b.group) ?? 99;
    if (ag !== bg) return ag - bg;
    return 0;
  });
}

/**
 * Validate that a link list satisfies the daily-work-first invariant. Returns
 * a classified result rather than throwing — the audit and runtime checks
 * share the same rule.
 */
export function validateNavOrder<T extends { to: string; group: NavGroupId }>(
  links: readonly T[],
): { ok: true } | { ok: false; reason: string; expectedTo: string; actualTo: string } {
  const ordered = orderNavLinks(links);
  for (let i = 0; i < ordered.length; i += 1) {
    if (ordered[i].to !== links[i].to) {
      return {
        ok: false,
        reason: "daily-work-first order violated",
        expectedTo: ordered[i].to,
        actualTo: links[i].to,
      };
    }
  }
  return { ok: true };
}

export function isWorkspaceHomePath(path: string): boolean {
  return path === "/dashboard" || path === "/manager" || path === "/staff";
}
