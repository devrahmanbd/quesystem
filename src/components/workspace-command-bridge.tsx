/**
 * Command Bridge navigation — design reminder:
 * an editorial operations bridge, not a permanent left rail. Desktop keeps
 * the work canvas full-width and opens a route atlas from the top bridge;
 * mobile promotes that atlas into a focused, bottom-anchored sheet.
 */
import { Link } from "@tanstack/react-router";
import { type RefObject } from "react";
import { CalendarDays, Settings2, X } from "./icons";
import type { TeamLink } from "@/components/team-shell";
import type { NavGroupId } from "@/lib/prism-shell";

type WorkspaceCommandBridgeProps = {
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

export function WorkspaceCommandBridge({
  companyIdentityLabel,
  dialogRef,
  groups,
  isManager,
  links,
  modeLabel,
  navigationOpen,
  onNavigationOpenChange,
  pathname,
}: WorkspaceCommandBridgeProps) {
  const utilityRoute = isManager ? "/dashboard/profile" : "/account/bookings";
  const utilityLabel = isManager ? "Workspace preferences" : "My appointments";
  const UtilityIcon = isManager ? Settings2 : CalendarDays;

  if (!navigationOpen) return null;

  return (
    <div
      ref={dialogRef}
      id="workspace-command-navigator"
      className="workspace-command-navigator fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-command-navigator-title"
      data-prism-zone="navigation"
    >
      <button
        type="button"
        className="workspace-command-navigator__backdrop absolute inset-0"
        onClick={() => onNavigationOpenChange(false)}
        aria-label="Dismiss workspace navigator"
      />
      <section className="workspace-command-navigator__panel relative mx-auto flex max-h-[calc(100dvh-1.5rem)] w-[min(58rem,calc(100vw-1.5rem))] flex-col overflow-hidden">
        <header className="workspace-command-navigator__header">
          <div className="min-w-0">
            <p className="workspace-command-navigator__eyebrow">Workspace atlas</p>
            <h2
              id="workspace-command-navigator-title"
              className="workspace-command-navigator__title"
            >
              Move the work forward
            </h2>
            <p className="workspace-command-navigator__summary">
              {companyIdentityLabel} · {modeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigationOpenChange(false)}
            className="workspace-command-navigator__close"
            aria-label="Close workspace navigator"
          >
            <X className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </header>

        <nav className="workspace-command-navigator__routes" aria-label="Workspace routes">
          {groups.map((group) => {
            const groupLinks = links.filter((link) => link.group === group);
            if (!groupLinks.length) return null;
            return (
              <section
                key={group}
                className="workspace-command-navigator__group"
                aria-labelledby={`workspace-command-group-${group.toLowerCase()}`}
              >
                <div className="workspace-command-navigator__group-heading">
                  <p
                    id={`workspace-command-group-${group.toLowerCase()}`}
                    className="workspace-command-navigator__group-name"
                  >
                    {group === "Work"
                      ? "Run the day"
                      : group === "Business"
                        ? "Build the workspace"
                        : group === "Growth"
                          ? "Grow demand"
                          : "Keep it connected"}
                  </p>
                  <span>{groupLinks.length} routes</span>
                </div>
                <div className="workspace-command-navigator__tiles">
                  {groupLinks.map((link) => {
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
                        className={`workspace-command-navigator__tile ${active ? "is-active" : ""}`}
                        data-prism-signal={active ? "action" : "neutral"}
                        data-prism-priority={active ? "selected" : undefined}
                        onClick={() => onNavigationOpenChange(false)}
                      >
                        <span className="workspace-command-navigator__tile-icon" aria-hidden="true">
                          <Icon className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.85} />
                        </span>
                        <span className="workspace-command-navigator__tile-copy">
                          <strong>{link.label}</strong>
                          <small>
                            {active
                              ? "You are here"
                              : group === "Work"
                                ? "Open workspace view"
                                : "Manage this area"}
                          </small>
                        </span>
                        <span
                          className="workspace-command-navigator__tile-arrow"
                          aria-hidden="true"
                        >
                          ↗
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </nav>

        <footer className="workspace-command-navigator__footer">
          <Link
            to={utilityRoute as "/dashboard"}
            preload="intent"
            className="workspace-command-navigator__utility"
            onClick={() => onNavigationOpenChange(false)}
          >
            <UtilityIcon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            {utilityLabel}
          </Link>
          <p>Esc closes this navigator</p>
        </footer>
      </section>
    </div>
  );
}
