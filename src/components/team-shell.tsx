/*
 * Daylight Relay design reminder: capability-led navigation uses opaque,
 * compact materials and semantic icons to orient operational work. It remains
 * truthful to server-authorized access and never renders in document flow
 * above workspace content.
 */
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createIsomorphicFn, useServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Plus,
  LocationPin,
  Clock,
  Calendar,
  FileText,
  RefreshCcw,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  CircleHelp,
  Layers,
  Home,
  Menu,
  Lock,
  MessageSquareText,
  Network,
  Sparkles,
  User,
  Users,
} from "./icons";
import { supabase } from "@/integrations/supabase/client";
import { useRoles } from "@/hooks/use-roles";
import { usePermissions } from "@/hooks/use-permissions";
import { hasMyCustomerAppointmentContext } from "@/lib/customer.functions";
import { usePersonaScope } from "@/hooks/use-persona";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";
import { canDiscoverCapabilityRequirement, routePolicyForPath } from "@/lib/capability-registry";
import { PersonaSwitcher } from "@/components/persona-switcher";
import { QueIconTrigger } from "@/components/icon";
import { QueLogo } from "@/components/que-logo";
import { toast } from "sonner";
import { WorkspaceRouteAnnouncer } from "@/components/workspace-route-announcer";
// Shell style delivery: dashboard-fixes.css was previously loaded only by
// the dashboard route head, so direct Manager/Staff entry rendered without
// it (search trigger wrapped, dock unstyled). Importing it here, before the
// Stitch navigation layer, gives every TeamShell route the same styles.
import "../styles/dashboard-fixes.css";
import "./workspace-navigation.css";
import { WorkspaceSidebarV2 } from "@/components/workspace-sidebar-v2";
import { WorkspaceCommandPalette } from "@/components/workspace-command-palette";
import { OwnerNotificationsBell } from "@/components/owner-notifications-bell";
import { WorkspaceHealthProvider } from "@/components/workspace-health";
// Phase 8 — the shell hosts the coalesced live region and mirrors OS motion
// preferences onto the workspace root's data attributes.
import { LiveAnnouncer, useWorkspaceMotion } from "@/components/accessibility-layer";
import {
  type WorkspaceDensity,
  WorkspaceFoundation,
  persistWorkspaceDensityPreference,
  readWorkspaceDensityPreference,
} from "@/components/workspace-foundation";
import {
  DAILY_NAV_ORDER,
  isWorkspaceHomePath,
  orderNavLinks,
  type NavGroupId,
} from "@/lib/prism-shell";

/* The contract governs identity, group taxonomy, and order. Owner-directed
 * Stitch composition (2026-12-13): the owner rail is exactly Daily work —
 * Home, Calendar, Bookings, Recovery — then Catalog & people — Services,
 * Customers, Team, Availability — with Workspace settings separated as the
 * sidebar footer utility (not a nav item). Locations and Reports are live,
 * guard-registered routes but no longer primary navigation: they stay
 * reachable by direct URL, from the settings hub, and through the command
 * palette (stagedLinks below). Every destination is permission-filtered
 * before it renders; the rail never promises a page the session cannot
 * open. */
export type TeamLink = {
  to: string;
  label: string;
  icon: typeof CalendarDays;
  group: NavGroupId;
};

const teamLinks: TeamLink[] = [
  { to: "/dashboard", label: "Home", icon: Home, group: "Work" },
  { to: "/dashboard/calendar", label: "Calendar", icon: Calendar, group: "Work" },
  { to: "/dashboard/bookings", label: "Bookings", icon: ClipboardList, group: "Work" },
  { to: "/dashboard/recovery", label: "Recovery", icon: RefreshCcw, group: "Work" },
  { to: "/dashboard/services", label: "Services", icon: FileText, group: "Business" },
  { to: "/dashboard/customers", label: "Customers", icon: User, group: "Business" },
  { to: "/dashboard/staff", label: "Team", icon: Users, group: "Business" },
  { to: "/dashboard/availability", label: "Availability", icon: Clock, group: "Business" },
];

/* Non-rail capabilities are NOT daily navigation and never enter teamLinks
 * or the rail. They stay discoverable through the command palette (listed
 * by name only, with no internal marker) and through the surfaces that own
 * them. Locations/Reports joined this list when the Stitch composition
 * removed them from primary navigation; their routes are unchanged. */
const stagedLinks: TeamLink[] = [
  { to: "/dashboard/locations", label: "Locations", icon: LocationPin, group: "Business" },
  { to: "/dashboard/reports", label: "Reports", icon: ClipboardList, group: "Business" },
  {
    to: "/dashboard/communications",
    label: "Communications",
    icon: MessageSquareText,
    group: "System",
  },
  { to: "/dashboard/agent", label: "QUE Agent", icon: Sparkles, group: "System" },
  { to: "/dashboard/mcp", label: "MCP", icon: Network, group: "System" },
];

/* Daily-work-first order is validated at runtime by `validateNavOrder` and
 * pinned by the static audit — editing this list without re-running the
 * audit fails the build. */
const teamLinksOrdered = orderNavLinks(teamLinks);
const groups = ["Work", "Business"] as const;
const staffCalendarLink: TeamLink = {
  to: "/staff/calendar",
  label: "My Calendar",
  icon: CalendarDays,
  group: "Work",
};
const staffBookingsLink: TeamLink = {
  to: "/staff/bookings",
  label: "My Bookings",
  icon: ClipboardList,
  group: "Work",
};
const staffAvailabilityLink: TeamLink = {
  to: "/staff/availability",
  label: "My Availability",
  icon: CalendarDays,
  group: "Business",
};
const staffProfileLink: TeamLink = {
  to: "/staff/profile",
  label: "My Profile",
  icon: User,
  group: "Business",
};
const staffServicesLink: TeamLink = {
  to: "/staff/services",
  label: "My Services",
  icon: Layers,
  group: "Business",
};

const staffLinks: TeamLink[] = [
  { to: "/staff", label: "My Day", icon: Home, group: "Work" },
  staffCalendarLink,
  staffBookingsLink,
  { to: "/staff/customers", label: "Customers", icon: User, group: "Work" },
  staffAvailabilityLink,
  staffServicesLink,
  staffProfileLink,
];

// Presentation preference only. Read the same first-party cookie during SSR
// and hydration so a saved Owner rail width is applied before the first paint.
const ownerRailCookie = "que_owner_rail";
const readOwnerRailCollapsed = createIsomorphicFn()
  .server(() => hasCollapsedOwnerRail(getRequestHeader("cookie") ?? ""))
  .client(() => hasCollapsedOwnerRail(document.cookie));

function hasCollapsedOwnerRail(cookies: string) {
  return cookies.split(";").some((cookie) => cookie.trim() === `${ownerRailCookie}=collapsed`);
}

const ownerShellLinks: TeamLink[] = [
  ...teamLinks.slice(0, 3),
  { to: "/dashboard/customers", label: "Customers", icon: User, group: "Work" },
  ...teamLinks.filter((link) => ["/dashboard/services", "/dashboard/staff"].includes(link.to)),
  { to: "/dashboard/locations", label: "Locations", icon: LocationPin, group: "Business" },
];

export function TeamShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Beta v1 residual: child routes carry no pendingComponent, so during a
  // navigation the router holds the previous page at the new URL. Surface
  // the in-flight state so the shell can cover it with a skeleton instead.
  const isNavigating = useRouterState({ select: (state) => state.isLoading });
  const localVisualFixture = isLocalVisualDashboardFixture();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    isOwner,
    isSuperAdmin,
    isStaff,
    isManager: hasScopedManagerRole,
    loading,
    error: accessError,
    accessStatus,
    accessUnavailable,
    retry: retryRoles,
  } = useRoles();
  const isDashboardPath = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  // Owner chrome only for a verified owner. While access resolves, a neutral
  // pending frame reserves the same geometry without showing Owner identity,
  // destinations, or controls — manager/staff/first-run never see the Owner
  // shell flip away, and the content offset does not bounce on resolution.
  const ownerShell = isDashboardPath && isOwner;
  const shellPending = isDashboardPath && loading && !isOwner;
  const isManager = isOwner || isSuperAdmin;
  const isScopedManager = hasScopedManagerRole && !isManager;
  const isStaffWorkspace = isStaff && !isManager && !isScopedManager;
  // Phase C design direction: the header carries identity, role, the
  // account control, and one primary action — never status pills. The
  // health chip and the live workline strip left the header; status now
  // lives in a status card inside the page content. Keep the remaining
  // header signals exclusive to a verified manager or staff workspace.
  // Last-known access survives a refetch error: React Query retains the
  // previous envelope, so a transient failure must not blank the rail.
  const hasVerifiedWorkspaceAccess =
    accessStatus === "ready" && (isManager || isStaff || isScopedManager);
  const {
    has: hasPermission,
    hasAny: hasAnyPermission,
    loading: permissionsLoading,
    error: permissionsError,
    retry: retryPermissions,
    hasPermissionData,
  } = usePermissions({ enabled: !localVisualFixture });
  const getCustomerContext = useServerFn(hasMyCustomerAppointmentContext);
  // Step 2: the Today header's single primary action (New booking) lives in
  // the decision deck, which resolves the company slug from its own deck
  // payload — the shell no longer resolves a primary company or renders a
  // Book action, so the topbar cluster is three members.
  const [contextCheckEnabled, setContextCheckEnabled] = useState(false);
  const [legacyRailCollapsed, setLegacyRailCollapsed] = useState(false);
  const [ownerRailCollapsed, setOwnerRailCollapsed] = useState(
    () => isDashboardPath && readOwnerRailCollapsed(),
  );
  const sidebarCollapsed = ownerShell || shellPending ? ownerRailCollapsed : legacyRailCollapsed;
  useEffect(() => {
    try {
      setLegacyRailCollapsed(localStorage.getItem("que.sidebar.collapsed") === "true");
    } catch {
      // Storage may be disabled.
    }
  }, []);

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    if (ownerShell) {
      setOwnerRailCollapsed(next);
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${ownerRailCookie}=${next ? "collapsed" : "expanded"}; Path=/dashboard; Max-Age=31536000; SameSite=Lax${secure}`;
      return;
    }
    setLegacyRailCollapsed(next);
    try {
      localStorage.setItem("que.sidebar.collapsed", String(next));
    } catch {
      // The sidebar can still be toggled for this session.
    }
  }

  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  // Account menu identity: who is signed in. Read from the local session
  // (no network round-trip) the first time the menu opens; name comes from
  // auth metadata when present, email always identifies the account.
  const [accountIdentity, setAccountIdentity] = useState<{
    name: string | null;
    email: string | null;
  } | null>(null);
  useEffect(() => {
    if (!accountMenuOpen || accountIdentity || localVisualFixture) return;
    let cancelled = false;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        const user = data.session?.user;
        const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
        const rawName = meta.full_name ?? meta.name ?? meta.display_name;
        setAccountIdentity({
          name: typeof rawName === "string" && rawName.trim() ? rawName.trim() : null,
          email: user?.email ?? null,
        });
      })
      .catch(() => {
        if (!cancelled) setAccountIdentity({ name: null, email: null });
      });
    return () => {
      cancelled = true;
    };
  }, [accountMenuOpen, accountIdentity, localVisualFixture]);
  const [workspaceDensity, setWorkspaceDensity] = useState<WorkspaceDensity>("comfortable");
  // Phase 8 — Accessibility and trust quality gates: the workspace root
  // mirrors the OS-level reduced-motion and reduced-transparency preferences
  // onto its data attributes (consumed by the §8 CSS blocks), and the shell
  // hosts the single coalesced aria-live region every status update routes
  // through. Both live for the entire authenticated session.
  const workspaceRootRef = useRef<HTMLDivElement>(null);
  const { motion } = useWorkspaceMotion(workspaceRootRef);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const { data: hasCustomerContext = false } = useQuery({
    queryKey: ["customer-appointment-context"],
    queryFn: () => getCustomerContext(),
    enabled: contextCheckEnabled && !loading && (isManager || isStaff) && !localVisualFixture,
    staleTime: 10 * 60_000,
    retry: 0,
  });
  // Phase 4.3: the persona scope comes from the deferred authority check
  // owned by `usePersonaScope`. The old `hasCustomerContext` read is kept as
  // a legacy guard for the account menu link until the persona envelope is
  // the sole source of authority (Phase 4.3 deprecation).
  const { persona, envelope } = usePersonaScope();
  // Company identity is server-authorized metadata from the deferred persona
  // envelope. Never let a persisted persona preference invent or replace it;
  // the opaque fallback keeps the shell truthful while authority is pending.
  const companyIdentityLabel = envelope?.companyName?.trim() ?? "";
  const canNavigateTo = (to: string) => {
    const policy = routePolicyForPath(to);
    if (!policy || policy.kind === "entry") return Boolean(policy);
    if (localVisualFixture) return true;
    const required =
      typeof policy.requirement === "string" ? [policy.requirement] : policy.requirement;
    const granted = required.filter((capability) => hasPermission(capability));
    return canDiscoverCapabilityRequirement(granted, policy.requirement, policy.mode, isSuperAdmin);
  };
  // The rail is an access promise, not a role-shaped approximation. Hold it
  // until the same server-authorized permission envelope used by the route
  // guard resolves, then show only destinations this session can actually open.
  const visibleLinks =
    isScopedManager && hasVerifiedWorkspaceAccess
      ? ([
          { to: "/manager", label: "Dashboard", icon: Home, group: "Work" },
          { to: "/manager/calendar", label: "Calendar", icon: Calendar, group: "Work" },
          { to: "/manager/bookings", label: "Bookings", icon: ClipboardList, group: "Work" },
          { to: "/manager/services", label: "Services", icon: FileText, group: "Business" },
          { to: "/manager/customers", label: "Customers", icon: User, group: "Business" },
          { to: "/manager/team", label: "Team", icon: Users, group: "Business" },
          {
            to: "/manager/availability",
            label: "Availability",
            icon: Clock,
            group: "Business",
          },
        ] satisfies TeamLink[])
      : hasVerifiedWorkspaceAccess && hasPermissionData
        ? (ownerShell ? ownerShellLinks : isStaffWorkspace ? staffLinks : teamLinksOrdered).filter(
            (link) => canNavigateTo(link.to),
          )
        : [];
  // Staged capabilities surface only for a manager (owner / super admin),
  // and only where the same permission check passes — the section is
  // discoverability for honest previews, never a second nav. They live in
  // the command palette only; the rail never carries them.
  const visibleStagedLinks =
    hasVerifiedWorkspaceAccess && hasPermissionData && isManager
      ? (ownerShell
          ? [
              ...teamLinks.filter((link) => !ownerShellLinks.some((item) => item.to === link.to)),
              ...stagedLinks.filter((link) => link.to !== "/dashboard/locations"),
            ]
          : stagedLinks
        ).filter((link) => canNavigateTo(link.to))
      : [];
  // The fixed mobile dock intentionally stays on the first five audited
  // destinations of the Stitch sequence (DAILY_NAV_ORDER): Home, Calendar,
  // Bookings, Recovery, Services. This prevents a sixth destination from
  // compressing touch targets or undermining the canonical sequence.
  const mobileDockLinks =
    isScopedManager || isStaffWorkspace
      ? visibleLinks.filter((link) => link.group === "Work")
      : DAILY_NAV_ORDER.flatMap(({ to }, index) => {
          if (index >= 5) return [];
          const link = visibleLinks.find((candidate) => candidate.to === to);
          return link ? [link] : [];
        });
  // `DAILY_NAV_ORDER` owns the daily sequence; the audit verifies the
  // component's source declares the same constant. Kept import-live so a
  // drift between contract and component is visible in the module graph.

  // Stitch shell context: desktop breadcrumb (company / group / page) and a
  // mobile title block, both derived from the authorized navigation links.
  const currentLink =
    visibleLinks.find((link) => pathname === link.to) ??
    visibleLinks.find(
      (link) => !isWorkspaceHomePath(link.to) && pathname.startsWith(`${link.to}/`),
    );
  const currentGroupLabel =
    currentLink?.group === "Business"
      ? "Catalog & people"
      : currentLink?.group === "Work"
        ? "Daily work"
        : null;

  useEffect(() => {
    if (loading || (!isManager && !isStaff)) {
      setContextCheckEnabled(false);
      return;
    }
    const browserWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const idleId = browserWindow.requestIdleCallback?.(() => setContextCheckEnabled(true), {
      timeout: 1_200,
    });
    const timeoutId =
      idleId === undefined ? window.setTimeout(() => setContextCheckEnabled(true), 300) : undefined;
    return () => {
      if (idleId !== undefined) browserWindow.cancelIdleCallback?.(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [loading, isManager, isStaff]);

  useEffect(() => {
    setMobileNavigationOpen(false);
    setAccountMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    setWorkspaceDensity(readWorkspaceDensityPreference());
  }, []);

  function updateWorkspaceDensity(density: WorkspaceDensity) {
    setWorkspaceDensity(density);
    persistWorkspaceDensityPreference(density);
    workspaceRootRef.current?.setAttribute("data-density", density);
  }

  useEffect(() => {
    if (!mobileNavigationOpen) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = () => {
      const dialog = document.getElementById("workspace-sidebar-v2-mobile");
      return Array.from(dialog?.querySelectorAll<HTMLElement>(selector) ?? []);
    };
    const focusFrame = requestAnimationFrame(() => focusable()[0]?.focus({ preventScroll: true }));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      const active = document.activeElement;
      const isTextEntry =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLElement && active.isContentEditable);
      // Route changes and unmounts must not steal focus from an operator who is
      // actively typing. Otherwise return to the exact trigger without moving
      // the viewport, even when the mobile sheet closed during a transition.
      // The guarded call below is the no-scroll form of previousFocus?.focus().
      if (!isTextEntry) previousFocus?.focus({ preventScroll: true });
    };
  }, [mobileNavigationOpen]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        accountMenuOpen &&
        !accountMenuRef.current?.contains(target) &&
        !accountTriggerRef.current?.contains(target)
      )
        setAccountMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (accountMenuOpen) accountTriggerRef.current?.focus();
      setMobileNavigationOpen(false);
      setAccountMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  async function signOut() {
    setAccountMenuOpen(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await queryClient.cancelQueries();
      queryClient.clear();
      navigate({ to: "/auth", replace: true });
    } catch {
      toast.error("We couldn't sign you out. Please try again.");
    }
  }

  const navReady = hasVerifiedWorkspaceAccess && (hasPermissionData || isScopedManager);
  const navLoading =
    !navReady &&
    (loading || (hasVerifiedWorkspaceAccess && permissionsLoading && !hasPermissionData));
  const navFailed =
    !navReady &&
    !navLoading &&
    Boolean(
      accessError ||
      accessUnavailable ||
      (hasVerifiedWorkspaceAccess && permissionsError && !hasPermissionData),
    );

  return (
    <>
      <div
        ref={workspaceRootRef}
        data-sidebar-collapsed={sidebarCollapsed}
        className={`que-workspace workspace-shell que-workspace--mineral que-stitch-navigation min-h-screen w-full min-w-0 overflow-x-clip${ownerShell ? " que-owner-shell" : ""}${shellPending ? " que-shell-pending" : ""}`}
        data-access-mode={accessStatus ?? (loading ? "loading" : "unknown")}
        data-motion={motion}
        suppressHydrationWarning
      >
        <WorkspaceFoundation />
        <WorkspaceHealthProvider>
          {/* Hydration guard: the health state (status chip) is driven by a
              client-side diagnostics query that resolves after hydration.
              The subtree may legitimately differ between server and client
              paint; suppressing hydration keeps that transition benign. */}
          <LiveAnnouncer />
          <div className="workspace-aurora" aria-hidden="true" />
          {navLoading && (
            <aside
              className="workspace-sidebar-v2"
              aria-label="Workspace sidebar"
              aria-busy="true"
              data-testid="workspace-nav-skeleton"
            >
              <div className="space-y-3 p-4" aria-hidden="true">
                <div className="workspace-skeleton h-8 w-32 animate-pulse" />
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="workspace-skeleton h-9 w-full animate-pulse" />
                ))}
              </div>
              <span className="sr-only" role="status">
                Loading workspace navigation…
              </span>
            </aside>
          )}
          {navFailed && (
            <aside
              className="workspace-sidebar-v2"
              aria-label="Workspace sidebar"
              data-testid="workspace-nav-retry"
            >
              <div className="space-y-3 p-4">
                <p className="text-sm text-muted-foreground" role="alert">
                  Navigation couldn't be loaded. Your workspace data is unaffected.
                </p>
                <button
                  type="button"
                  className="workspace-button workspace-button--secondary"
                  onClick={() => {
                    void retryRoles();
                    void retryPermissions();
                  }}
                >
                  Try again
                </button>
              </div>
            </aside>
          )}
          {navReady && (
            <WorkspaceSidebarV2
              ownerShell={ownerShell}
              collapsed={sidebarCollapsed}
              onToggleCollapse={toggleSidebar}
              companyIdentityLabel={companyIdentityLabel}
              groups={groups}
              isManager={isManager}
              links={visibleLinks}
              navigationOpen={mobileNavigationOpen}
              onNavigationOpenChange={setMobileNavigationOpen}
              pathname={pathname}
              homePath={isScopedManager ? "/manager" : isStaffWorkspace ? "/staff" : "/dashboard"}
              settingsPath={isOwner ? "/dashboard/settings" : "/dashboard/profile"}
            />
          )}
          {/* Command palette: keyboard-only jump (Cmd/Ctrl+K) across the
              destinations this session can actually open. It carries no
              header button — the header cluster stays the three governed
              members (identity, role, account) and the palette never lists
              a destination the permission envelope withholds. There is no
              notifications bell: the product has no notification source
              (the notifications table is empty and the route is a shell),
              so the Workline on Today is the notification surface. */}

          <header
            className="workspace-topbar workspace-topbar--sidebar sticky top-0 z-20 flex h-14 min-w-0 items-center justify-between px-4 lg:h-14 lg:px-6"
            data-prism-zone="navigation"
          >
            <div className="workspace-topbar__leading flex min-w-0 items-center gap-3">
              {(hasVerifiedWorkspaceAccess || ownerShell || shellPending) && (
                <button
                  type="button"
                  ref={mobileTriggerRef}
                  disabled={(ownerShell || shellPending) && !navReady}
                  onClick={() => setMobileNavigationOpen(true)}
                  className="workspace-sidebar-v2__mobile-trigger inline-flex min-h-11 min-w-11 items-center justify-center focus-visible:outline-none lg:hidden"
                  aria-label="Open workspace navigation"
                  title="Open workspace navigation"
                  aria-controls="workspace-sidebar-v2-mobile"
                  aria-expanded={mobileNavigationOpen}
                >
                  <Menu className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                </button>
              )}
              {ownerShell && (
                <Link to="/dashboard" className="owner-shell-brand" aria-label="QUE Home">
                  <span aria-hidden="true">Q</span>
                </Link>
              )}
              {!ownerShell && currentLink && (
                <nav className="workspace-topbar__breadcrumb" aria-label="Breadcrumb">
                  {companyIdentityLabel && (
                    <>
                      <span className="workspace-topbar__breadcrumb-company">
                        {companyIdentityLabel}
                      </span>
                      <span aria-hidden="true">/</span>
                    </>
                  )}
                  {currentGroupLabel && (
                    <>
                      <span>{currentGroupLabel}</span>
                      <span aria-hidden="true">/</span>
                    </>
                  )}
                  <strong>{currentLink.label}</strong>
                </nav>
              )}
              {!ownerShell && !mobileNavigationOpen && (
                <span className="workspace-topbar__mobile-title">
                  <strong>{currentLink?.label ?? companyIdentityLabel}</strong>
                  <span className="workspace-topbar__mobile-identity truncate">
                    {companyIdentityLabel}
                  </span>
                </span>
              )}
            </div>
            <div className="workspace-topbar__search">
              <WorkspaceCommandPalette
                links={visibleLinks}
                stagedLinks={visibleStagedLinks}
                triggerLabel={ownerShell ? "Search QUE" : undefined}
              />
            </div>
            <div className="workspace-topbar__controls flex items-center gap-2">
              {ownerShell && (
                <span className="owner-shell-utility">
                  {navReady && canNavigateTo("/dashboard/bookings/new") && (
                    <Link
                      to="/dashboard/bookings/new"
                      className="owner-shell-utility"
                      aria-label="Quick add booking"
                      title="Quick add booking"
                    >
                      <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
                    </Link>
                  )}
                </span>
              )}
              <Link
                to="/docs"
                aria-label="Help"
                className="workspace-menu-button workspace-topbar__help inline-flex min-h-11 min-w-11 items-center justify-center"
              >
                <CircleHelp size={16} strokeWidth={1.8} aria-hidden="true" />
              </Link>
              {ownerShell && <OwnerNotificationsBell />}
              {/* Step 2: the shell topbar carries no primary action. The
                  Today header owns the single primary action (New booking);
                  rendering a second Book control here would compete with it. */}
              {/* Phase 4.3 named persona switcher — invisible until the deferred,
                  authorized customer-context envelope resolves. */}
              {!ownerShell && (
                <span className="workspace-topbar__persona" suppressHydrationWarning>
                  {/* Hydration guard: the persona switcher mounts only after the
                    client-side authority envelope resolves; on the server the
                    mount point is empty. Suppressing hydration here prevents
                    the legitimate mount transition from being treated as an
                    error. */}
                  <PersonaSwitcher envelope={envelope} activePersona={persona} compact />
                </span>
              )}
              <div className="relative">
                <button
                  ref={accountTriggerRef}
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((open) => !open);
                  }}
                  className="workspace-menu-button inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 text-sm font-semibold focus-visible:outline-none"
                  aria-label="Open account menu"
                  aria-expanded={accountMenuOpen}
                  aria-controls="workspace-account-menu"
                  data-cluster-member="account-profile-control"
                >
                  <span className="workspace-menu-button__avatar" aria-hidden="true">
                    <User className="h-4 w-4" strokeWidth={1.9} />
                  </span>
                  <span className="hidden xl:inline">
                    {ownerShell ? companyIdentityLabel || "Account" : "Account"}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${accountMenuOpen ? "rotate-180" : ""}`}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </button>
                {accountMenuOpen && (
                  <div
                    id="workspace-account-menu"
                    ref={accountMenuRef}
                    role="group"
                    aria-label="Account actions"
                    className="workspace-account-menu absolute right-0 mt-2 w-64 rounded-2xl border border-[var(--que-hairline)] bg-[var(--que-surface-opaque)] p-1.5 shadow-[var(--que-shadow-float)]"
                  >
                    {ownerShell && (
                      <PersonaSwitcher envelope={envelope} activePersona={persona} compact />
                    )}
                    {(accountIdentity?.name || accountIdentity?.email) && (
                      <div className="workspace-account-menu__identity">
                        {accountIdentity.name && <strong>{accountIdentity.name}</strong>}
                        {accountIdentity.email && <span>{accountIdentity.email}</span>}
                      </div>
                    )}
                    {/* Phase 4.3: the account menu's customer entry is now
                        governed by the persona authority envelope — the legacy
                        `hasCustomerContext` read degrades to the same answer. */}
                    {(envelope?.authorized ?? hasCustomerContext) && (
                      <Link
                        to="/account/bookings"
                        preload="intent"
                        className="workspace-account-menu__item flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--que-ink)] hover:bg-[var(--que-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--que-action)]"
                      >
                        <CalendarDays
                          className="h-4 w-4 text-[var(--que-action)]"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        My appointments
                      </Link>
                    )}
                    {isManager && (
                      <Link
                        to="/account/developers"
                        preload="intent"
                        className="workspace-account-menu__item flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--que-ink)] hover:bg-[var(--que-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--que-action)]"
                      >
                        <Lock
                          className="h-4 w-4 text-[var(--que-action)]"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        Developer keys
                      </Link>
                    )}
                    <div
                      className="workspace-account-menu__preference"
                      role="group"
                      aria-label="Workspace view"
                    >
                      <p>Workspace view</p>
                      <div
                        role="radiogroup"
                        aria-label="Content density"
                        className="workspace-density-control"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={workspaceDensity === "comfortable"}
                          className={workspaceDensity === "comfortable" ? "is-selected" : ""}
                          onClick={() => updateWorkspaceDensity("comfortable")}
                        >
                          Comfortable
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={workspaceDensity === "compact"}
                          className={workspaceDensity === "compact" ? "is-selected" : ""}
                          onClick={() => updateWorkspaceDensity("compact")}
                        >
                          Compact
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="workspace-account-menu__item workspace-account-menu__item--quiet flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-[var(--que-ink-muted)] hover:bg-[var(--que-surface-muted)] hover:text-[var(--que-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--que-action)]"
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main
            id="workspace-main"
            data-shell="team"
            data-cluster="company-identity,active-role,account-profile-control"
            className={`relative min-h-[calc(100dvh-4rem)] min-w-0 w-full max-w-full workspace-main-grid workspace-main-grid--sidebar ${
              hasVerifiedWorkspaceAccess || ownerShell ? "" : "workspace-main-grid--onboarding"
            }`}
          >
            <WorkspaceRouteAnnouncer pathname={pathname} />
            <div
              key={pathname}
              className="workspace-route-content relative min-w-0 max-w-full"
              aria-busy={isNavigating || undefined}
            >
              {children}
              {isNavigating && (
                <div className="workspace-route-pending" role="status" aria-label="Loading page">
                  <div className="space-y-3" aria-hidden="true">
                    <div className="workspace-skeleton h-4 w-24" />
                    <div className="workspace-skeleton h-9 w-[min(20rem,72vw)]" />
                    <div className="workspace-skeleton h-4 w-[min(28rem,88vw)]" />
                  </div>
                  <div className="mt-6 grid gap-4 lg:grid-cols-3" aria-hidden="true">
                    <div className="workspace-skeleton h-64 lg:col-span-2" />
                    <div className="workspace-skeleton h-64" />
                  </div>
                </div>
              )}
            </div>
            {hasVerifiedWorkspaceAccess && (
              <nav
                className="workspace-mobile-dock lg:hidden"
                aria-label="Daily workspace navigation"
                data-prism-zone="navigation"
              >
                {mobileDockLinks.map((link) => {
                  const Icon = link.icon;
                  const active =
                    pathname === link.to ||
                    (!isWorkspaceHomePath(link.to) && pathname.startsWith(`${link.to}/`));
                  // Plain anchor, not a router Link: a TanStack Link forces
                  // the router current-page marker on its active route,
                  // which would duplicate the sidebar single current item
                  // (harness check (i) counts document-wide). The dock
                  // keeps its visual is-active state only; navigation
                  // stays client-side via navigate(). Icon + colour
                  // refresh (2026-11-23): pressing a dock item animates
                  // the icons that have an animated variant.
                  return (
                    <QueIconTrigger key={link.to} animateOnHover animateOnTap>
                      <a
                        href={link.to}
                        onClick={(event) => {
                          if (
                            event.defaultPrevented ||
                            event.metaKey ||
                            event.ctrlKey ||
                            event.shiftKey ||
                            event.altKey ||
                            event.button !== 0
                          ) {
                            return;
                          }
                          event.preventDefault();
                          navigate({ to: link.to as "/dashboard" });
                        }}
                        className={`workspace-mobile-dock__link ${active ? "is-active" : ""}`}
                        aria-label={link.label}
                        data-prism-signal={active ? "action" : "neutral"}
                        data-prism-priority={active ? "selected" : undefined}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                        <span>{link.label}</span>
                      </a>
                    </QueIconTrigger>
                  );
                })}
              </nav>
            )}
          </main>
        </WorkspaceHealthProvider>
      </div>
    </>
  );
}
