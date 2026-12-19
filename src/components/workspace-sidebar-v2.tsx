import type { ReactNode } from "react";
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
}: RouteListProps) {
  return (
    <nav
      className={`workspace-sidebar-v2__nav workspace-sidebar-v2__nav--${variant}`}
      aria-label="Workspace navigation"
    >
      {groups.map((group) => {
        const groupLinks = links.filter((link) => link.group === group);
        if (!groupLinks.length) return null;
        const details = groupDetails(group);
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

// Copy the Owner rail glyph geometry from the supplied Stitch export.
const ownerRailIcons: Record<string, ReactNode> = {
  Home: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  ),
  Calendar: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  ),
  Bookings: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6M9 16h4" />
    </svg>
  ),
  Customers: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </svg>
  ),
  Services: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M9 13h6M9 17h4" />
    </svg>
  ),
  Team: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Locations: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  ),
  Settings: (
    <svg
      width="16"
      height="16"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
};

function OwnerRailNavigation({
  links,
  pathname,
  onNavigate,
  markCurrent = true,
}: Pick<WorkspaceSidebarV2Props, "links" | "pathname"> & {
  onNavigate?: () => void;
  // The desktop rail and mobile drawer mount the same navigation; only the
  // rail marks the current page so aria-current stays unique document-wide.
  markCurrent?: boolean;
}) {
  const navigate = useNavigate();
  const renderLink = (link: TeamLink) =>
    markCurrent ? (
      <Link
        key={link.to}
        to={link.to as "/dashboard"}
        preload="intent"
        onClick={onNavigate}
        className="owner-stitch-rail__link"
        activeOptions={{ exact: link.to === "/dashboard" }}
        aria-current={
          markCurrent &&
          (pathname === link.to || (link.to !== "/dashboard" && pathname.startsWith(`${link.to}/`)))
            ? "page"
            : undefined
        }
      >
        {ownerRailIcons[link.label]}
        <span>{link.label}</span>
      </Link>
    ) : (
      <a
        key={link.to}
        href={link.to}
        onClick={(event) => {
          if (
            event.defaultPrevented ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          )
            return;
          event.preventDefault();
          onNavigate?.();
          navigate({ to: link.to as "/dashboard" });
        }}
        className="owner-stitch-rail__link"
        data-active={
          pathname === link.to || (link.to !== "/dashboard" && pathname.startsWith(`${link.to}/`))
            ? "true"
            : undefined
        }
      >
        {ownerRailIcons[link.label]}
        <span>{link.label}</span>
      </a>
    );
  const home = links.find((link) => link.to === "/dashboard");
  const dailyWork = links.filter((link) => link.group === "Work" && link.to !== "/dashboard");
  const business = links.filter((link) => link.group === "Business");
  return (
    <nav className="owner-stitch-rail__nav" aria-label="Primary navigation">
      {home && <div>{renderLink(home)}</div>}
      {dailyWork.length > 0 && (
        <div className="owner-stitch-rail__group">
          <p>Daily work</p>
          {dailyWork.map(renderLink)}
        </div>
      )}
      {business.length > 0 && (
        <div className="owner-stitch-rail__group">
          <p>Business</p>
          {business.map(renderLink)}
        </div>
      )}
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
  const utilityLabel = isManager ? "Workspace settings" : "My appointments";
  const ownerSettings = (onClick?: () => void) => (
    <div className="owner-stitch-rail__footer">
      <Link to={settingsPath} className="owner-stitch-rail__link" onClick={onClick}>
        {ownerRailIcons.Settings}
        <span>Settings</span>
      </Link>
    </div>
  );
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
      {ownerShell ? (
        <aside
          id="workspace-desktop-sidebar"
          className="workspace-sidebar-v2 owner-stitch-rail"
          aria-label="Workspace sidebar"
          data-prism-zone="navigation"
        >
          <OwnerRailNavigation links={links} pathname={pathname} />
          {ownerSettings()}
        </aside>
      ) : (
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
            <button
              type="button"
              className="workspace-sidebar-v2__collapse"
              aria-controls="workspace-desktop-sidebar"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={onToggleCollapse}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>
          <RouteList
            groups={groups}
            links={links}
            pathname={pathname}
            variant="desktop"
            compact={collapsed}
          />
          <div className="workspace-sidebar-v2__footer">{utility}</div>
        </aside>
      )}

      <Sheet open={navigationOpen} onOpenChange={onNavigationOpenChange}>
        <SheetContent
          id="workspace-sidebar-v2-mobile"
          side="left"
          className={`workspace-sidebar-v2__sheet que-stitch-navigation w-[min(22rem,calc(100vw-1.25rem))] max-w-none border-r-0 p-0${ownerShell ? " que-owner-shell-sheet" : ""}`}
          aria-label="Workspace navigation"
        >
          {ownerShell ? (
            <>
              <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
              <SheetDescription className="sr-only">
                Go to an Owner workspace page.
              </SheetDescription>
              <OwnerRailNavigation
                links={links}
                pathname={pathname}
                markCurrent={false}
                onNavigate={() => onNavigationOpenChange(false)}
              />
              {ownerSettings(() => onNavigationOpenChange(false))}
            </>
          ) : (
            <>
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
                onRouteChange={() => onNavigationOpenChange(false)}
              />
              <div
                className="workspace-sidebar-v2__sheet-footer"
                onClick={() => onNavigationOpenChange(false)}
              >
                {utility}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
