/**
 * Dashboard calendar page — the month grid leads, sync/settings sits
 * under a tab.
 *
 * /dashboard/calendar used to render only the sync/settings panel, so an
 * operator opening "Calendar" found no calendar. The primary view is now
 * the WorkspaceCalendar month grid (real bookings via `listMyBookings`);
 * the Phase 7.1 sync/settings panel keeps the Google OAuth flow, CalDAV
 * credential fields, and sync error handling, still lazy-loaded so
 * nobody's first task pays for it.
 *
 * An OAuth return (`?connected=1`) defaults to the sync tab, where the
 * "Calendar connected" confirmation lives.
 */
import { lazyRouteComponent, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useRoles } from "@/hooks/use-roles";
import { WorkspaceCalendar } from "@/components/workspace-calendar";

const CalendarIntegrationsLazy = lazyRouteComponent(
  () => import("./-dashboard.calendar-integrations"),
  "CalendarIntegrations",
);

export function CalendarPage() {
  const navigate = useNavigate();
  const { isOwner } = useRoles();
  const search = useSearch({ from: "/_authenticated/dashboard/calendar" }) as {
    connected?: string;
    tab?: string;
  };
  const tab = search.tab === "sync" ? "sync" : "calendar";

  return (
    <div className="workspace-settings-page ws-cal-page">
      <header className="workspace-page-header ws-cal-page__header">
        <div className="ws-cal-page__title-row">
          <h1 className="workspace-page-title">Calendar</h1>
          {/* Tabs are buttons, not router Links: a TanStack Link forces
           * aria-current="page" on the active tab, which would duplicate the
           * sidebar single current item (harness check (i) counts
           * document-wide). The active tab keeps its visual --active class.
           * The tabs sit in the header row (Stitch single-row composition);
           * Sync settings is real functionality beyond the reference. */}
          <nav className="ws-dash-tabs" aria-label="Calendar sections">
            <button
              type="button"
              onClick={() =>
                navigate({
                  to: "/dashboard/calendar",
                  search: { tab: "calendar", connected: search.connected },
                })
              }
              className={`ws-dash-tabs__tab ${tab === "calendar" ? "ws-dash-tabs__tab--active" : ""}`}
            >
              Calendar
            </button>
            <button
              type="button"
              onClick={() =>
                navigate({
                  to: "/dashboard/calendar",
                  search: { tab: "sync", connected: search.connected },
                })
              }
              className={`ws-dash-tabs__tab ${tab === "sync" ? "ws-dash-tabs__tab--active" : ""}`}
            >
              Sync settings
            </button>
          </nav>
        </div>
        {isOwner && tab === "calendar" && (
          <Link to="/dashboard/bookings/new" className="workspace-button workspace-button--primary">
            New booking
          </Link>
        )}
      </header>

      {tab === "calendar" ? <WorkspaceCalendar /> : <CalendarIntegrationsLazy />}
    </div>
  );
}
