import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { usePermissions } from "@/hooks/use-permissions";
import {
  hasCapabilityRequirement,
  isCapabilityRequirementDiscoverable,
  routePolicyForPath,
} from "@/lib/capability-registry";
import { getTenantAnalytics } from "@/lib/analytics.functions";
import { getOwnerDecisionDeck } from "@/lib/decision-deck.functions";
import { formatCompanyDay, formatCompanyWhen, RUN_SHEET_STATUS_LABELS } from "@/lib/decision-deck";
import "./business-home.css";

const destinations = {
  calendar: "/dashboard/calendar",
  bookings: "/dashboard/bookings",
  recovery: "/dashboard/recovery",
  analytics: "/dashboard/analytics",
  customers: "/dashboard/customers",
  inbox: "/dashboard/inbox",
  staff: "/dashboard/staff",
  content: "/dashboard/content",
  integrations: "/dashboard/integrations/status",
  payments: "/dashboard/payments",
} as const;

export function BusinessHome() {
  const access = usePermissions();
  const getDay = useServerFn(getOwnerDecisionDeck);
  const getAnalytics = useServerFn(getTenantAnalytics);
  const canOpen = (path: string) => {
    if (access.loading || access.error) return false;
    const policy = routePolicyForPath(path);
    return policy?.kind === "capability" &&
      isCapabilityRequirementDiscoverable(policy.requirement, policy.mode) &&
      (access.isSuperAdmin || hasCapabilityRequirement(access.permissions, policy.requirement, policy.mode));
  };
  const day = useQuery({
    queryKey: ["business-home", "owner-day"],
    queryFn: () => getDay({ data: {} }),
    staleTime: 60_000,
    retry: false,
  });
  const analytics = useQuery({
    queryKey: ["business-home", "site-activity", 7],
    queryFn: () => getAnalytics({ data: { days: 7 } }),
    enabled: canOpen(destinations.analytics),
    staleTime: 60_000,
    retry: false,
  });
  const deck = day.data;
  const available = deck && !day.isError && !deck.primaryFailed;
  const rows = deck && !deck.sheetFailed ? deck.runSheet.slice(0, 5) : [];
  const pending = available ? deck.awaitingCount : 0;
  const released = available ? deck.releasedCount : 0;
  const siteActivity = analytics.isError ? null : analytics.data;
  const capped = siteActivity && !siteActivity.eventsComplete;
  const views = siteActivity && !capped ? siteActivity.pageViews : null;
  const dailyViews = views && siteActivity ? siteActivity.series.filter(point => point.views > 0) : [];
  const tallest = Math.max(1, ...dailyViews.map(point => point.views));
  const teams = [...new Set(rows.map(row => row.staffDisplayName).filter(Boolean))];
  const link = (path: (typeof destinations)[keyof typeof destinations], label: string) =>
    canOpen(path) && <Link to={path}>{label}</Link>;

  return (
    <div className="business-home">
      <header className="business-home__header">
        <div>
          {deck && <p><time dateTime={deck.viewedDay}>{formatCompanyDay(deck.companyTimezone, deck.viewedDay)}</time></p>}
          <h1>Home</h1>
        </div>
        {canOpen(destinations.calendar) && (
          <Link to={destinations.calendar} className="workspace-button workspace-button--primary">Open calendar</Link>
        )}
      </header>
      <div className="business-home__overview">
        <section aria-labelledby="home-decisions">
          <h2 id="home-decisions">Needs your attention</h2>
          {day.isPending && <p role="status">Checking today’s bookings…</p>}
          {!day.isPending && !available && (
            <p role="status">Booking decisions are temporarily unavailable. <button type="button" onClick={() => void day.refetch()}>Try again</button></p>
          )}
          {available && (
            <>
              {deck.partial && <p role="status">Some booking information is unavailable.</p>}
              {deck.hasConflict && (
                <article className="business-home__decision">
                  <h3>Overlapping bookings</h3>
                  <p>Confirmed appointments overlap for the same staff member.</p>
                  {link(destinations.bookings, "Review bookings")}
                </article>
              )}
              {pending > 0 && (
                <article className="business-home__decision">
                  <h3><strong>{pending}</strong> {pending === 1 ? "appointment" : "appointments"} awaiting confirmation</h3>
                  {link(destinations.bookings, "Review bookings")}
                </article>
              )}
              {released > 0 && (
                <article className="business-home__decision">
                  <h3><strong>{released}</strong> released {released === 1 ? "slot" : "slots"}</h3>
                  <p>Check availability before offering a released time.</p>
                  {link(destinations.recovery, "Open recovery")}
                </article>
              )}
              {deck.waitingCount > 0 && (
                <article className="business-home__decision">
                  <h3><strong>{deck.waitingCount}</strong> waitlist {deck.waitingCount === 1 ? "request" : "requests"} for today</h3>
                  {link(destinations.recovery, "Review recovery opportunities")}
                </article>
              )}
              {!deck.hasConflict && !pending && !released && !deck.waitingCount && !deck.partial &&
                <p>No booking decisions need attention today.</p>}
            </>
          )}
          <Link className="business-home__schedule" to="/dashboard" search={{ view: "schedule" }}>Open Today schedule and Workline</Link>
        </section>
        <section className="business-home__activity" aria-labelledby="home-activity">
          <h2 id="home-activity">Today’s activity</h2>
          {day.isPending && <p role="status">Loading appointments…</p>}
          {!day.isPending && (!deck || deck.sheetFailed || day.isError) && <p>Today’s appointments are unavailable.</p>}
          {deck && !deck.sheetFailed && !day.isError && (
            rows.length ? (
              <ol>
                {rows.map(row => (
                  <li key={row.id}>
                    <time dateTime={row.scheduledAt}>{formatCompanyWhen(row.scheduledAt, deck.companyTimezone).time}</time>
                    <div>
                      <strong>{row.serviceName ?? "Appointment"}</strong>
                      <small>{[row.staffDisplayName, RUN_SHEET_STATUS_LABELS[row.status]].filter(Boolean).join(" · ")}</small>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <>
                <p>No appointments scheduled for today.</p>
                {deck.nextConfirmedAt && (
                  <p>Next confirmed appointment {formatCompanyWhen(deck.nextConfirmedAt, deck.companyTimezone).day} at{" "}
                    {formatCompanyWhen(deck.nextConfirmedAt, deck.companyTimezone).time}.
                  </p>
                )}
              </>
            )
          )}
          {link(destinations.calendar, "Open calendar")}
        </section>
      </div>
      <div className="business-home__areas">
        {canOpen(destinations.analytics) && (
          <section>
            <h2>Website performance</h2>
            {views != null ? (
              <p><strong>{views.toLocaleString()}</strong> recorded page {views === 1 ? "view" : "views"} in the last 7 days</p>
            ) : analytics.isPending ? <p>Checking recorded site activity…</p> : (
              <p>{capped ? "More activity was recorded than this summary can show." : "Site activity couldn’t be verified."}</p>
            )}
            {dailyViews.length > 0 && (
              <ul className="business-home__traffic" aria-label="Recorded page views by UTC date">
                {dailyViews.map(point => (
                  <li key={point.day}>
                    <time dateTime={point.day}>{point.day.slice(5)}</time>
                    <span><i aria-hidden="true" style={{ inlineSize: `${point.views / tallest * 100}%` }} /></span>
                    <strong>{point.views.toLocaleString()}</strong>
                  </li>
                ))}
              </ul>
            )}
            {link(destinations.analytics, "Open analytics")}
          </section>
        )}
        {(canOpen(destinations.customers) || canOpen(destinations.inbox)) && (
          <section>
            <h2>Customers &amp; enquiries</h2>
            {link(destinations.customers, "Customers")}
            {link(destinations.inbox, "Inbox")}
          </section>
        )}
        {canOpen(destinations.staff) && (
          <section>
            <h2>Team &amp; capacity</h2>
            {teams.length > 0 && <p>Staff in the activity list: {teams.join(", ")}</p>}
            {link(destinations.staff, "Manage team")}
            {link(destinations.calendar, "See the schedule")}
          </section>
        )}
        {(canOpen(destinations.content) || canOpen(destinations.integrations) || canOpen(destinations.payments)) && (
          <section>
            <h2>Website &amp; business settings</h2>
            {link(destinations.content, "Content")}
            {link(destinations.integrations, "Integration status")}
            {link(destinations.payments, "Payments")}
          </section>
        )}
      </div>
      <section className="business-home__agent">
        <h2>QUE Agent</h2>
        <p>Business recommendations and actions are awaiting release.</p>
        <Link to="/dashboard/agent">Review Agent readiness</Link>
      </section>
    </div>
  );
}
