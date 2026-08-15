import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BadgeDollarSign,
  Building2,
  CalendarDays,
  CalendarHeart,
  CalendarRange,
  Check,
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
import { QueLogo } from "@/components/que-logo";
import { toast } from "sonner";
import { LiveWorkline } from "@/components/live-workline";
import { WorkspaceRouteAnnouncer } from "@/components/workspace-route-announcer";
import { WorkspaceHealthProvider, WorkspaceStatusChip } from "@/components/workspace-health";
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
  { to: "/dashboard/meetings", label: "Meetings", icon: CalendarRange, group: "Work" },
  { to: "/dashboard/inbox", label: "Inbox", icon: MessageSquareText, group: "Work" },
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
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isOwner, isSuperAdmin, isStaff, loading } = useRoles();
  const isManager = isOwner || isSuperAdmin;
  const getCustomerContext = useServerFn(hasMyCustomerAppointmentContext);
  const [contextCheckEnabled, setContextCheckEnabled] = useState(false);
  // Keep the server and first client render identical. The persisted preference
  // is applied after mount, avoiding a hydration mismatch for returning users.
  const [railExpanded, setRailExpanded] = useState(false);
  const [railPreferenceReady, setRailPreferenceReady] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileDialogRef = useRef<HTMLDivElement>(null);
  const contextTriggerRef = useRef<HTMLButtonElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const { data: hasCustomerContext = false } = useQuery({
    queryKey: ["customer-appointment-context"],
    queryFn: () => getCustomerContext(),
    enabled: contextCheckEnabled && !loading && (isManager || isStaff),
    staleTime: 10 * 60_000,
    retry: 0,
  });
  const modeLabel = isManager ? "Manage workspace" : isStaff ? "My operations" : "Workspace";
  const visibleLinks = teamLinksOrdered.filter((link) => !link.ownerOnly || isManager);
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
    setContextMenuOpen(false);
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
    requestAnimationFrame(() => first?.focus());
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
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [mobileNavigationOpen]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        contextMenuOpen &&
        !contextMenuRef.current?.contains(target) &&
        !contextTriggerRef.current?.contains(target)
      )
        setContextMenuOpen(false);
      if (
        accountMenuOpen &&
        !accountMenuRef.current?.contains(target) &&
        !accountTriggerRef.current?.contains(target)
      )
        setAccountMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (contextMenuOpen) contextTriggerRef.current?.focus();
      if (accountMenuOpen) accountTriggerRef.current?.focus();
      setMobileNavigationOpen(false);
      setContextMenuOpen(false);
      setAccountMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen, contextMenuOpen]);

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

  const navigation = (
    <nav className="space-y-6" aria-label="Workspace navigation">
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
  );

  return (
    <div className="que-workspace workspace-shell" data-rail-expanded={railExpanded}>
      <WorkspaceFoundation />
      <WorkspaceHealthProvider>
        <div className="workspace-aurora" aria-hidden="true" />
        <aside
          ref={railRef}
          data-expand-modes="preference,focus,mobile-sheet"
          className="workspace-rail fixed inset-y-0 left-0 z-30 hidden overflow-x-hidden p-3 lg:block"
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
          </div>
          <div className="mt-8">{navigation}</div>
        </aside>

        <header className="workspace-topbar workspace-shell-offset sticky top-0 z-20 flex h-16 items-center justify-between px-4 backdrop-blur-xl lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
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
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[var(--ws-ink)]">{modeLabel}</p>
              <p className="hidden truncate text-xs text-[var(--ws-muted)] sm:block">
                Keep today’s appointments moving.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <WorkspaceStatusChip />
            {hasCustomerContext && (
              <div className="relative hidden sm:block">
                <button
                  ref={contextTriggerRef}
                  type="button"
                  onClick={() => {
                    setContextMenuOpen((open) => !open);
                    setAccountMenuOpen(false);
                  }}
                  className="workspace-context-trigger"
                  aria-expanded={contextMenuOpen}
                  aria-controls="workspace-context-menu"
                >
                  <Building2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                  <span className="max-w-36 truncate">{modeLabel}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${contextMenuOpen ? "rotate-180" : ""}`}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </button>
                {contextMenuOpen && (
                  <nav
                    id="workspace-context-menu"
                    ref={contextMenuRef}
                    aria-label="Switch workspace context"
                    className="workspace-context-menu"
                  >
                    <p className="workspace-context-menu__label">Choose your context</p>
                    <Link
                      to="/dashboard"
                      className="workspace-context-menu__item is-current"
                      aria-current="page"
                    >
                      <span className="workspace-context-menu__icon">
                        <Building2 size={16} strokeWidth={1.9} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">Manage workspace</span>
                        <span className="block truncate text-xs">Business operations</span>
                      </span>
                      <Check size={16} strokeWidth={2} aria-hidden="true" />
                    </Link>
                    <Link
                      to="/account/bookings"
                      preload="intent"
                      className="workspace-context-menu__item"
                    >
                      <span className="workspace-context-menu__icon">
                        <CalendarHeart size={16} strokeWidth={1.9} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">My appointments</span>
                        <span className="block truncate text-xs">Personal bookings</span>
                      </span>
                      <ChevronDown
                        className="h-4 w-4 -rotate-90"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    </Link>
                    <p className="workspace-context-menu__hint">
                      Changing context opens a separate, protected workspace.
                    </p>
                  </nav>
                )}
              </div>
            )}
            <div className="relative">
              <button
                ref={accountTriggerRef}
                type="button"
                onClick={() => {
                  setAccountMenuOpen((open) => !open);
                  setContextMenuOpen(false);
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
                  className="absolute right-0 mt-2 w-52 rounded-2xl border border-[var(--ws-border)] bg-[var(--ws-surface)] p-1.5 shadow-[var(--ws-shadow-float)]"
                >
                  {hasCustomerContext && (
                    <Link
                      to="/account/bookings"
                      preload="intent"
                      className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--ws-ink)] hover:bg-[var(--ws-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ws-action)]"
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
                    className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-[var(--ws-muted)] hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ws-action)]"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="workspace-shell-offset workspace-workline-wrap">
          <LiveWorkline />
        </div>

        {mobileNavigationOpen && (
          <div
            id="workspace-mobile-navigation"
            ref={mobileDialogRef}
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
          >
            <button
              className="absolute inset-0 bg-[#0b1220]/35 backdrop-blur-[2px]"
              onClick={() => setMobileNavigationOpen(false)}
              aria-label="Close workspace navigation"
            />
            <aside className="workspace-rail relative flex h-full w-[min(18rem,calc(100vw-2.5rem))] flex-col overflow-y-auto p-4 shadow-[var(--ws-shadow-float)]">
              <div className="flex items-center justify-between">
                {/* This mobile rail head has no container-level name, so the
                    mark here owns its own accessible name. */}
                <span
                  className="workspace-brand-mark grid h-9 w-9 place-items-center"
                  aria-label="Que workspace"
                >
                  <QueLogo contextual className="h-6 w-6" />
                </span>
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
          className="workspace-shell-offset relative min-h-[calc(100dvh-4rem)] workspace-main-grid"
        >
          <WorkspaceRouteAnnouncer pathname={pathname} />
          <div key={pathname} className="workspace-route-content">
            {children}
          </div>
        </main>
      </WorkspaceHealthProvider>
    </div>
  );
}
