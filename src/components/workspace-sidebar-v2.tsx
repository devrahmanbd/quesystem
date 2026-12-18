/**
 * Daylight Relay design reminder: a stable capability-led navigation surface
 * pairs quiet porcelain material with semantic icon wells. The desktop rail
 * and portal-based mobile sheet intentionally have no intermediate
 * "half collapsed" state.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, QueMark, Settings2 } from "./icons";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { TeamLink } from "@/components/team-shell";
import { isWorkspaceHomePath, type NavGroupId } from "@/lib/prism-shell";

type WorkspaceSidebarV2Props = {
  collapsed: boolean;
  ownerShell?: boolean;
  onToggleCollapse: () => void;
  companyIdentityLabel: string;
  homePath: "/dashboard" | "/manager" | "/staff";
  groups: readonly NavGroupId[];
  isManager: boolean;
  links: TeamLink[];
  navigationOpen: boolean;
  onNavigationOpenChange: (open: boolean) => void;
  pathname: string;
  settingsPath: "/dashboard/profile" | "/dashboard/settings";
};

function groupDetails(group: NavGroupId) {
  switch (group) {
    case "Work":
      return { label: "Daily work" };
    case "Business":
      return { label: "Catalog & people" };
    case "Growth":
      return { label: "Content & growth" };
    default:
      return { label: "System" };
  }
}

type RouteListProps = Pick<WorkspaceSidebarV2Props, "groups" | "links" | "pathname"> & {
  onRouteChange?: () => void;
  variant: "desktop" | "mobile";
  compact?: boolean;
  ownerShell?: boolean;
};

/**
 * Daily-work navigation only. Staged capabilities (Communications, QUE
 * Agent, MCP) are NOT daily navigation and never render here — they are
 * discoverable through the command palette (by name only, no internal
 * marker) and through the surfaces that own them. The rail
 * shows the working destinations and nothing else.
 */
function RouteList({
  groups,
  links,
  pathname,
  onRouteChange,
  variant,
  compact = false,
  ownerShell = false,
}: RouteListProps) {
  return (
    <nav
      className={`workspace-sidebar-v2__nav workspace-sidebar-v2__nav--${variant}`}
      aria-label="Workspace navigation"
    >
      {groups.map((group) => {
        const groupLinks = links.filter((link) => link.group === group);
        if (!groupLinks.length) return null;
        const details =
          ownerShell && group === "Business" ? { label: "Business" } : groupDetails(group);
        return (
          <section
            className="workspace-sidebar-v2__group"
            key={group}
            aria-label={details.label}
            data-group={group.toLowerCase()}
          >
            <p className="workspace-sidebar-v2__group-label" aria-hidden="true">
              {details.label}
            </p>
            <div className="workspace-sidebar-v2__routes">
              {groupLinks.map((link) => {
                const Icon = link.icon;
                const active =
                  pathname === link.to ||
                  (!isWorkspaceHomePath(link.to) && pathname.startsWith(`${link.to}/`));
                return (
                  <Link
                    key={link.to}
                    data-owner-home={ownerShell && link.to === "/dashboard" ? "" : undefined}
                    aria-label={compact ? link.label : undefined}
                    title={compact ? link.label : undefined}
                    to={link.to as "/dashboard"}
                    preload="intent"
                    activeOptions={isWorkspaceHomePath(link.to) ? { exact: true } : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`workspace-sidebar-v2__route workspace-nav-link ${active ? "is-active" : ""}`}
                    onClick={onRouteChange}
                  >
                    <span className="workspace-sidebar-v2__route-icon" aria-hidden="true">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    </span>
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  );
}

export function WorkspaceSidebarV2({
  collapsed,
  ownerShell = false,
  onToggleCollapse,
  companyIdentityLabel,
  homePath,
  groups,
  isManager,
  links,
  navigationOpen,
  onNavigationOpenChange,
  pathname,
  settingsPath,
}: WorkspaceSidebarV2Props) {
  const navigate = useNavigate();
  const utilityRoute = isManager ? settingsPath : "/account/bookings";
  const utilityLabel = isManager
    ? ownerShell
      ? "Settings"
      : "Workspace settings"
    : "My appointments";
  const UtilityIcon = isManager ? Settings2 : CalendarDays;
  /* Follow-up-6 (g): the footer utility is a shortcut, not a nav item — and
   * for managers it duplicates a nav destination ("Workspace profile" goes
   * to the same /dashboard/profile). A TanStack Link forces
   * aria-current="page" whenever its route is active, which would duplicate
   * the sidebar's single current item on that route (the same reason the
   * brand block above and the mobile dock in team-shell.tsx use a plain
   * anchor + navigate). A plain anchor keeps client-side routing without
   * ever being current. */
  const utility = (
    <a
      href={utilityRoute}
      aria-label={utilityLabel}
      title={utilityLabel}
      className="workspace-sidebar-v2__utility"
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
        navigate({ to: utilityRoute as "/dashboard" });
      }}
    >
      <UtilityIcon
        className="workspace-sidebar-v2__utility-icon shrink-0"
        size={18}
        strokeWidth={1.8}
        aria-hidden="true"
      />
      <span>{utilityLabel}</span>
    </a>
  );

  return (
    <>
      <aside
        id="workspace-desktop-sidebar"
        className="workspace-sidebar-v2"
        aria-label="Workspace sidebar"
        data-prism-zone="navigation"
      >
        {/* The brand block is navigation, not a nav item: it must never
         * carry aria-current="page". A TanStack Link forces
         * aria-current="page" whenever its route is active, which would
         * duplicate the sidebar single current item on /dashboard
         * (harness check (i) counts document-wide). A plain anchor +
         * navigate keeps client-side routing without ever being current. */}
        <div className="workspace-sidebar-v2__identity-row">
          {!ownerShell && (
            <a
              href={homePath}
              className="workspace-sidebar-v2__identity"
              aria-label="QUE workspace home"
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
                navigate({ to: homePath });
              }}
            >
              <span className="workspace-sidebar-v2__mark" aria-hidden="true">
                <QueMark className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="workspace-sidebar-v2__workspace-name">{companyIdentityLabel}</p>
                <p className="workspace-sidebar-v2__workspace-mode">QUE Workspace</p>
              </div>
            </a>
          )}
          <button
            type="button"
            className="workspace-sidebar-v2__collapse"
            aria-controls="workspace-desktop-sidebar"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggleCollapse}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
        <RouteList
          groups={groups}
          links={links}
          pathname={pathname}
          variant="desktop"
          compact={collapsed}
          ownerShell={ownerShell}
        />
        <div className="workspace-sidebar-v2__footer">{utility}</div>
      </aside>

      <Sheet open={navigationOpen} onOpenChange={onNavigationOpenChange}>
        <SheetContent
          id="workspace-sidebar-v2-mobile"
          side="left"
          className={`workspace-sidebar-v2__sheet que-stitch-navigation w-[min(22rem,calc(100vw-1.25rem))] max-w-none border-r-0 p-0${ownerShell ? " que-owner-shell-sheet" : ""}`}
          aria-label="Workspace navigation"
        >
          <SheetHeader className="workspace-sidebar-v2__sheet-header text-left">
            <SheetTitle className="workspace-sidebar-v2__sheet-title">
              {companyIdentityLabel || "Workspace menu"}
            </SheetTitle>
            <SheetDescription className="sr-only">
              Go to a workspace page or open settings.
            </SheetDescription>
          </SheetHeader>
          <RouteList
            groups={groups}
            links={links}
            pathname={pathname}
            variant="mobile"
            ownerShell={ownerShell}
            onRouteChange={() => onNavigationOpenChange(false)}
          />
          <div
            className="workspace-sidebar-v2__sheet-footer"
            onClick={() => onNavigationOpenChange(false)}
          >
            {utility}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
