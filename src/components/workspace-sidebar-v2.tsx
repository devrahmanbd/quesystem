/**
 * Daylight Relay design reminder: a stable capability-led navigation surface
 * pairs quiet porcelain material with semantic icon wells. The desktop rail
 * and portal-based mobile sheet intentionally have no intermediate
 * "half collapsed" state.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { type RefObject } from "react";
import { CalendarDays, Settings2 } from "./icons";
import { QueIconTrigger } from "./icon";
import { QueLogo } from "./que-logo";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { TeamLink } from "@/components/team-shell";
import type { NavGroupId } from "@/lib/prism-shell";

type WorkspaceSidebarV2Props = {
  companyIdentityLabel: string;
  dialogRef: RefObject<HTMLDivElement | null>;
  groups: readonly NavGroupId[];
  isManager: boolean;
  links: TeamLink[];
  modeLabel: string;
  navigationOpen: boolean;
  onNavigationOpenChange: (open: boolean) => void;
  pathname: string;
};

function groupDetails(group: NavGroupId) {
  switch (group) {
    case "Work":
      return { label: "Daily work" };
    case "Business":
      return { label: "Workspace" };
    case "Growth":
      return { label: "Content & growth" };
    default:
      return { label: "System" };
  }
}

type RouteListProps = Pick<WorkspaceSidebarV2Props, "groups" | "links" | "pathname"> & {
  onRouteChange?: () => void;
  variant: "desktop" | "mobile";
};

/**
 * Daily-work navigation only. Staged capabilities (Communications, QUE
 * Agent, MCP) are NOT daily navigation and never render here — they are
 * discoverable through the command palette (by name only, no internal
 * marker) and through the surfaces that own them. The rail
 * shows the working destinations and nothing else.
 */
function RouteList({ groups, links, pathname, onRouteChange, variant }: RouteListProps) {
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
            <div className="workspace-sidebar-v2__routes">
              {groupLinks.map((link) => {
                const Icon = link.icon;
                const active =
                  pathname === link.to ||
                  (link.to !== "/dashboard" && pathname.startsWith(`${link.to}/`));
                // Icon + colour refresh (2026-11-23): hovering or pressing
                // the whole row animates the icons that have an animated
                // variant (Bookings, Customers); the rest stay static and
                // shift to Energy on hover via CSS. Active stays blue.
                return (
                  <QueIconTrigger key={link.to} animateOnHover animateOnTap>
                    <Link
                      to={link.to as "/dashboard"}
                      preload="intent"
                      activeOptions={link.to === "/dashboard" ? { exact: true } : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`workspace-sidebar-v2__route workspace-nav-link ${active ? "is-active" : ""}`}
                      onClick={onRouteChange}
                    >
                      <span className="workspace-sidebar-v2__route-icon" aria-hidden="true">
                        <Icon className="h-4 w-4" strokeWidth={1.9} />
                      </span>
                      <span>{link.label}</span>
                    </Link>
                  </QueIconTrigger>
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
  companyIdentityLabel,
  dialogRef,
  groups,
  isManager,
  links,
  modeLabel,
  navigationOpen,
  onNavigationOpenChange,
  pathname,
}: WorkspaceSidebarV2Props) {
  const navigate = useNavigate();
  const utilityRoute = isManager ? "/dashboard/profile" : "/account/bookings";
  const utilityLabel = isManager ? "Workspace settings" : "My appointments";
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
      <UtilityIcon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
      <span>{utilityLabel}</span>
    </a>
  );

  return (
    <>
      <aside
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
        <a
          href="/dashboard"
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
            navigate({ to: "/dashboard" });
          }}
        >
          <span className="workspace-sidebar-v2__mark" aria-hidden="true">
            <QueLogo className="h-6 w-6" contextual />
          </span>
          <div className="min-w-0">
            <p className="workspace-sidebar-v2__workspace-name">{companyIdentityLabel}</p>
            <p className="workspace-sidebar-v2__workspace-mode">{modeLabel}</p>
          </div>
        </a>
        <RouteList
          groups={groups}
          links={links}
          pathname={pathname}
          variant="desktop"
        />
        <div className="workspace-sidebar-v2__footer">
          {utility}
          <p className="workspace-sidebar-v2__palette-hint">
            Press ⌘K or Ctrl+K to jump to a workspace page
          </p>
        </div>
      </aside>

      <Sheet open={navigationOpen} onOpenChange={onNavigationOpenChange}>
        <SheetContent
          id="workspace-sidebar-v2-mobile"
          ref={dialogRef}
          side="left"
          className="workspace-sidebar-v2__sheet w-[min(22rem,calc(100vw-1.25rem))] max-w-none border-r-0 p-0"
          aria-label="Workspace navigation"
        >
          <SheetHeader className="workspace-sidebar-v2__sheet-header text-left">
            <SheetTitle className="workspace-sidebar-v2__sheet-title">
              {companyIdentityLabel}
            </SheetTitle>
            <SheetDescription className="workspace-sidebar-v2__sheet-description">
              {modeLabel}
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
        </SheetContent>
      </Sheet>
    </>
  );
}
