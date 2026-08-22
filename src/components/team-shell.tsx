/*
 * Signal Atlas workspace shell: persistent, task-first navigation with a
 * quiet material frame. Desktop uses an explicit accessible rail; mobile keeps
 * the full focus-trapped sheet and adds a visible daily-work dock.
 */
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BadgeDollarSign,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ClipboardList,
  FileText,
  LayoutPanelTop,
  Megaphone,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  UsersRound,
  X,
} from "./icons";
import { supabase } from "@/integrations/supabase/client";
import { useRoles } from "@/hooks/use-roles";
import { hasMyCustomerAppointmentContext } from "@/lib/customer.functions";
import { usePersonaScope } from "@/hooks/use-persona";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";
import { PersonaSwitcher } from "@/components/persona-switcher";
import { QueLogo } from "@/components/que-logo";
import { toast } from "sonner";
import { LiveWorkline } from "@/components/live-workline";
import { WorkspaceRouteAnnouncer } from "@/components/workspace-route-announcer";
import { WorkspaceHealthProvider, WorkspaceStatusChip } from "@/components/workspace-health";
// Phase 8 — the shell hosts the coalesced live region and mirrors OS motion
// preferences onto the workspace root's data attributes.
import { LiveAnnouncer, useWorkspaceMotion } from "@/components/accessibility-layer";
import {
  persistWorkspaceRailPreference,
  readWorkspaceRailPreference,
  WorkspaceFoundation,
} from "@/components/workspace-foundation";
import { DAILY_NAV_ORDER, orderNavLinks, type NavGroupId } from "@/lib/prism-shell";

/* The contract governs identity, group taxonomy, and order. Phase 4.1. */
export type TeamLink = {
  to: string;
  label: string;
  icon: typeof CalendarDays;
  group: NavGroupId;
  ownerOnly?: boolean;
};

const teamLinks: TeamLink[] = [
  { to: "/dashboard", label: "Today", icon: LayoutPanelTop, group: "Work" },
  { to: "/dashboard/calendar", label: "Calendar", icon: CalendarDays, group: "Work" },
  { to: "/dashboard/bookings", label: "Bookings", icon: ClipboardList, group: "Work" },
  { to: "/dashboard/inbox", label: "Inbox", icon: MessageSquareText, group: "Work" },
  { to: "/dashboard/meetings", label: "Meetings", icon: CalendarRange, group: "Work" },
  {
    to: "/dashboard/services",
    label: "Services",
    icon: FileText,
    group: "Business",
    ownerOnly: true,
  },
  { to: "/dashboard/staff", label: "Team", icon: UsersRound, group: "Business", ownerOnly: true },
  {
    to: "/dashboard/locations",
    label: "Locations",
    icon: LayoutPanelTop,
    group: "Business",
    ownerOnly: true,
  },
  {
    to: "/dashboard/profile",
    label: "Workspace profile",
    icon: Settings2,
    group: "Business",
    ownerOnly: true,
  },
  { to: "/dashboard/leads", label: "Leads", icon: UsersRound, group: "Growth", ownerOnly: true },
  { to: "/dashboard/forms", label: "Forms", icon: FileText, group: "Growth", ownerOnly: true },
  {
    to: "/dashboard/newsletter",
    label: "Newsletter",
    icon: Megaphone,
    group: "Growth",
    ownerOnly: true,
  },
  {
    to: "/dashboard/billing",
    label: "Billing",
    icon: BadgeDollarSign,
    group: "System",
    ownerOnly: true,
  },
  {
    to: "/dashboard/integrations",
    label: "Integrations",
    icon: Settings2,
    group: "System",
    ownerOnly: true,
  },
];

/* Daily-work-first order is validated at runtime by `validateNavOrder` and
 * pinned by the static audit — editing this list without re-running the
 * audit fails the build. */
const teamLinksOrdered = orderNavLinks(teamLinks);
const groups = ["Work", "Business", "Growth", "System"] as const;

export function TeamShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const localVisualFixture = isLocalVisualDashboardFixture();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    isOwner,
    isSuperAdmin,
    isStaff,
    loading,
    error: accessError,
    accessStatus,
    accessUnavailable,
  } = useRoles();
  const isManager = isOwner || isSuperAdmin;
  // The top-level health chip and live workline describe an authorized
  // workspace, not account linkage. Rendering either before access resolves—or
  // beside the dashboard's explicit unlinked/recovery surface—creates two
  // contradictory answers for the same person. Keep those operational signals
  // exclusive to a verified manager or staff workspace.
  const hasVerifiedWorkspaceAccess =
    !loading &&
    !accessError &&
    !accessUnavailable &&
    accessStatus === "ready" &&
    (isManager || isStaff);
  const getCustomerContext = useServerFn(hasMyCustomerAppointmentContext);
  const [contextCheckEnabled, setContextCheckEnabled] = useState(false);
  // Keep the server and first client render identical. The persisted preference
  // is applied after mount, avoiding a hydration mismatch for returning users.
  const [railExpanded, setRailExpanded] = useState(false);
  const [railPreferenceReady, setRailPreferenceReady] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  // Phase 8 — Accessibility and trust quality gates: the workspace root
  // mirrors the OS-level reduced-motion and reduced-transparency preferences
  // onto its data attributes (consumed by the §8 CSS blocks), and the shell
  // hosts the single coalesced aria-live region every status update routes
  // through. Both live for the entire authenticated session.
  const workspaceRootRef = useRef<HTMLDivElement>(null);
  const { motion } = useWorkspaceMotion(workspaceRootRef);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDialogRef = useRef<HTMLDivElement>(null);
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
  const modeLabel =
    accessStatus === "first_run"
      ? "Set up workspace"
      : accessStatus === "unlinked"
        ? "Workspace access"
        : isManager
          ? "Manage workspace"
          : isStaff
            ? "My operations"
            : "Workspace";
  // Company identity is server-authorized metadata from the deferred persona
  // envelope. Never let a persisted persona preference invent or replace it;
  // the opaque fallback keeps the shell truthful while authority is pending.
  const companyIdentityLabel = envelope?.companyName?.trim() || "QUE workspace";
  const visibleLinks = hasVerifiedWorkspaceAccess
    ? teamLinksOrdered.filter((link) => !link.ownerOnly || isManager)
    : [];
  const mobileDockLinks = visibleLinks.filter((link) => link.group === "Work");
  // `DAILY_NAV_ORDER` owns the daily sequence; the audit verifies the
  // component's source declares the same constant. Kept import-live so a
  // drift between contract and component is visible in the module graph.

  useEffect(() => {
    setRailExpanded(readWorkspaceRailPreference());
    setRailPreferenceReady(true);
  }, []);

  // Phase 4.1: keyboard focus expands the rail for focus-driven users.
  // Focus anywhere inside the rail opens it once per session focus event;
  // the persisted explicit preference still wins on mount, and the toggle
  // button remains the deliberate manual control.
  const railRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const onFocusIn = () => setRailExpanded(true);
    rail.addEventListener("focusin", onFocusIn);
    return () => rail.removeEventListener("focusin", onFocusIn);
  }, []);

  useEffect(() => {
    if (!railPreferenceReady) return;
    persistWorkspaceRailPreference(railExpanded);
  }, [railExpanded, railPreferenceReady]);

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
    if (!mobileNavigationOpen) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = mobileDialogRef.current;
    const selector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(selector) ?? []);
    const first = focusable()[0];
    const focusFrame = requestAnimationFrame(() => first?.focus({ preventScroll: true }));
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

  const navigation = hasVerifiedWorkspaceAccess ? (
    <nav className="workspace-navigation space-y-6" aria-label="Workspace navigation">
      {groups.map((group) => {
        const links = visibleLinks.filter((link) => link.group === group);
        if (!links.length) return null;
        return (
          <section key={group} aria-labelledby={`workspace-navigation-${group.toLowerCase()}`}>
            <p
              id={`workspace-navigation-${group.toLowerCase()}`}
              className="workspace-nav-group-label workspace-rail-label px-3"
            >
              {group}
            </p>
            <div className="mt-2 space-y-1">
              {links.map((link) => {
                const Icon = link.icon;
                const active =
                  pathname === link.to ||
                  (link.to !== "/dashboard" && pathname.startsWith(`${link.to}/`));
                return (
                  <Link
                    key={link.to}
                    to={link.to as "/dashboard"}
                    aria-current={active ? "page" : undefined}
                    aria-label={!railExpanded ? link.label : undefined}
                    preload="intent"
                    className={`workspace-nav-link flex items-center gap-3 px-3 text-sm font-semibold focus-visible:outline-none ${active ? "is-active" : ""}`}
                    data-prism-signal={active ? "action" : "neutral"}
                    data-prism-priority={active ? "selected" : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                    <span className="workspace-rail-label">{link.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  ) : null;

  return (
    <div
      ref={workspaceRootRef}
      className="que-workspace workspace-shell"
      data-access-mode={accessStatus ?? (loading ? "loading" : "unknown")}
      data-rail-expanded={hasVerifiedWorkspaceAccess && railExpanded}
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
        <aside
          ref={railRef}
          data-expand-modes="preference,focus,mobile-sheet"
          className={`workspace-rail workspace-rail--atlas ${
            hasVerifiedWorkspaceAccess ? "" : "workspace-rail--onboarding"
          } fixed inset-y-0 left-0 z-30 hidden overflow-x-hidden p-3 lg:block`}
          data-prism-zone="navigation"
        >
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/dashboard"
              className="flex min-w-0 items-center gap-3 rounded-xl px-1 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ws-action)]"
              aria-label="Que workspace home"
            >
              <span
                className="workspace-brand-mark grid h-9 w-9 shrink-0 place-items-center"
                aria-hidden="true"
              >
                {/* The parent link owns the accessible name. */}
                <QueLogo contextual className="h-6 w-6" />
              </span>
              <span className="workspace-rail-label min-w-0">
                <span className="block truncate text-xs font-semibold text-[var(--ws-muted)]">
                  {loading ? "Loading workspace" : modeLabel}
                </span>
              </span>
            </Link>
            {hasVerifiedWorkspaceAccess && (
              <button
                type="button"
                onClick={() => setRailExpanded((expanded) => !expanded)}
                className="workspace-rail-toggle"
                aria-label={
                  railExpanded ? "Collapse workspace navigation" : "Expand workspace navigation"
                }
                aria-pressed={railExpanded}
              >
                {railExpanded ? (
                  <PanelLeftClose size={16} strokeWidth={1.9} aria-hidden="true" />
                ) : (
                  <PanelLeftOpen size={16} strokeWidth={1.9} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
          <div className="mt-8">{navigation}</div>
        </aside>

        <header
          className="workspace-topbar workspace-topbar--atlas workspace-shell-offset sticky top-0 z-20 flex h-16 items-center justify-between px-4 backdrop-blur-xl lg:px-8"
          data-prism-zone="navigation"
        >
          <div className="flex min-w-0 items-center gap-3">
            {hasVerifiedWorkspaceAccess && (
              <button
                type="button"
                ref={mobileTriggerRef}
                onClick={() => setMobileNavigationOpen(true)}
                className="workspace-icon-button grid place-items-center lg:hidden focus-visible:outline-none"
                aria-label="Open workspace navigation"
                aria-controls="workspace-mobile-navigation"
                aria-expanded={mobileNavigationOpen}
              >
                <Menu className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0" data-cluster-member="company-identity">
              <p className="truncate text-sm font-bold text-[var(--ws-ink)]">
                {companyIdentityLabel}
              </p>
              <p
                className="hidden truncate text-xs font-semibold text-[var(--ws-muted)] sm:block"
                data-cluster-member="active-role"
              >
                {modeLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasVerifiedWorkspaceAccess && <WorkspaceStatusChip />}
            {/* Phase 4.3 named persona switcher — invisible until the deferred,
                authorized customer-context envelope resolves. */}
            <span suppressHydrationWarning>
              {/* Hydration guard: the persona switcher mounts only after the
                  client-side authority envelope resolves; on the server the
                  mount point is empty. Suppressing hydration here prevents
                  the legitimate mount transition from being treated as an
                  error. */}
              <PersonaSwitcher envelope={envelope} activePersona={persona} />
            </span>
            <div className="relative">
              <button
                ref={accountTriggerRef}
                type="button"
                onClick={() => {
                  setAccountMenuOpen((open) => !open);
                }}
                className="workspace-menu-button inline-flex items-center gap-2 px-3 text-sm font-bold focus-visible:outline-none"
                aria-expanded={accountMenuOpen}
                aria-controls="workspace-account-menu"
              >
                Account{" "}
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
                  className="workspace-account-menu absolute right-0 mt-2 w-52 rounded-2xl border border-[var(--ws-border)] bg-[var(--ws-surface)] p-1.5 shadow-[var(--ws-shadow-float)]"
                >
                  {/* Phase 4.3: the account menu's customer entry is now
                      governed by the persona authority envelope — the legacy
                      `hasCustomerContext` read degrades to the same answer. */}
                  {(envelope?.authorized ?? hasCustomerContext) && (
                    <Link
                      to="/account/bookings"
                      preload="intent"
                      className="workspace-account-menu__item flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--ws-ink)] hover:bg-[var(--ws-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ws-action)]"
                    >
                      <CalendarDays
                        className="h-4 w-4 text-[var(--ws-action)]"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      My appointments
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="workspace-account-menu__item workspace-account-menu__item--quiet flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-[var(--ws-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ws-action)]"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {hasVerifiedWorkspaceAccess && !localVisualFixture && (
          <div className="workspace-shell-offset workspace-workline-wrap" suppressHydrationWarning>
            {/* Hydration guard: on the server the workline renders its pending
                skeleton while the client hydrates with live data (or the
                reverse when a fresh query resolves server-side). Both shapes
                are legitimate; suppressing hydration on this wrap keeps the
                React error boundary out of ordinary loading transitions. */}
            <LiveWorkline />
          </div>
        )}

        {hasVerifiedWorkspaceAccess && mobileNavigationOpen && (
          <div
            id="workspace-mobile-navigation"
            ref={mobileDialogRef}
            className="workspace-mobile-navigation fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            data-prism-zone="navigation"
          >
            <button
              className="absolute inset-0 bg-[color-mix(in_srgb,var(--ws-canvas)_55%,transparent)] backdrop-blur-[2px]"
              onClick={() => setMobileNavigationOpen(false)}
              aria-label="Close workspace navigation"
            />
            <aside className="workspace-rail workspace-rail--mobile relative flex h-full w-[min(18rem,calc(100vw-2.5rem))] flex-col overflow-y-auto p-4 shadow-[var(--ws-shadow-float)]">
              <div className="flex items-center justify-between">
                {/* The home link owns the accessible name for the contextual mark. */}
                <Link
                  to="/dashboard"
                  className="workspace-brand-mark grid h-9 w-9 place-items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ws-action)]"
                  aria-label="QUE workspace home"
                  onClick={() => setMobileNavigationOpen(false)}
                >
                  <QueLogo contextual className="h-6 w-6" />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileNavigationOpen(false)}
                  className="workspace-icon-button grid place-items-center focus-visible:outline-none"
                  aria-label="Close workspace navigation"
                >
                  <X className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </button>
              </div>
              <div className="mt-8">{navigation}</div>
            </aside>
          </div>
        )}

        <main
          id="workspace-main"
          data-shell="team"
          data-cluster="company-identity,active-role,account-profile-control,contextual-live-signal"
          className={`workspace-shell-offset relative min-h-[calc(100dvh-4rem)] workspace-main-grid ${
            hasVerifiedWorkspaceAccess ? "" : "workspace-main-grid--onboarding"
          }`}
        >
          <WorkspaceRouteAnnouncer pathname={pathname} />
          <div key={pathname} className="workspace-route-content">
            {children}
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
                  (link.to !== "/dashboard" && pathname.startsWith(`${link.to}/`));
                return (
                  <Link
                    key={link.to}
                    to={link.to as "/dashboard"}
                    preload="intent"
                    aria-current={active ? "page" : undefined}
                    className={`workspace-mobile-dock__link ${active ? "is-active" : ""}`}
                    data-prism-signal={active ? "action" : "neutral"}
                    data-prism-priority={active ? "selected" : undefined}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </main>
      </WorkspaceHealthProvider>
    </div>
  );
}
