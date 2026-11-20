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
import { lazyRouteComponent, Link, useSearch } from "@tanstack/react-router";
import { WorkspaceCalendar } from "@/components/workspace-calendar";

const CalendarIntegrationsLazy = lazyRouteComponent(
  () => import("./-dashboard.calendar-integrations"),
  "CalendarIntegrations",
);

export function CalendarPage() {
  const search = useSearch({ from: "/_authenticated/dashboard/calendar" }) as {
    connected?: string;
    tab?: string;
  };
  const tab = search.tab === "sync" ? "sync" : "calendar";

  return (
    <div className="workspace-settings-page space-y-8">
      <header className="workspace-page-intro">
        <p className="workspace-eyebrow">Operations</p>
        <h1 className="workspace-page-title">Calendar</h1>
        <p className="workspace-page-subtitle">
          Your bookings on a month, week, or day grid, by staff. Sync settings connect
          Google Calendar and external feeds for conflict-free booking.
        </p>
      </header>

      <nav className="ws-dash-tabs" aria-label="Calendar sections">
        <Link
          to="/dashboard/calendar"
          search={{ tab: "calendar" }}
          preload="intent"
          className={`ws-dash-tabs__tab ${tab === "calendar" ? "ws-dash-tabs__tab--active" : ""}`}
          aria-current={tab === "calendar" ? "page" : undefined}
        >
          Calendar
        </Link>
        <Link
          to="/dashboard/calendar"
          search={{ tab: "sync" }}
          preload="intent"
          className={`ws-dash-tabs__tab ${tab === "sync" ? "ws-dash-tabs__tab--active" : ""}`}
          aria-current={tab === "sync" ? "page" : undefined}
        >
          Sync settings
        </Link>
      </nav>

      {tab === "calendar" ? <WorkspaceCalendar /> : <CalendarIntegrationsLazy />}
    </div>
  );
}
