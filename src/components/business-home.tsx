import { TODAY_SCHEDULE_QUERY_KEY } from "@/lib/today-schedule.functions";
import { useState } from "react";
import { AppointmentDetailDrawer, DateNav } from "@/components/decision-deck";
import { ArrowRight, CalendarDays, Check, Sparkles } from "@/components/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { DECISION_QUERY_KEY, formatCompanyDay, formatCompanyWhen, RUN_SHEET_STATUS_LABELS, type DecisionRunSheetRow } from "@/lib/decision-deck";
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
  const queryClient = useQueryClient();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<DecisionRunSheetRow | null>(null);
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
    queryKey: ["business-home", "owner-day", selectedDay],
    queryFn: () => getDay({ data: { day: selectedDay ?? undefined } }),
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
    canOpen(path) && <Link to={path} className="home-action">{label}<ArrowRight size={14} aria-hidden="true" /></Link>;
  const attention = [
    { show: Boolean(deck?.hasConflict), title: "Overlapping bookings", detail: "Review confirmed appointments assigned to the same staff member.", path: destinations.bookings, action: "Review bookings" },
    { show: pending > 0, title: `${pending} awaiting confirmation`, detail: "Review pending appointments before their scheduled time.", path: destinations.bookings, action: "Review bookings" },
    { show: released > 0, title: `${released} released ${released === 1 ? "slot" : "slots"}`, detail: "Check availability before offering a released time.", path: destinations.recovery, action: "Open recovery" },
    { show: Boolean(deck?.waitingCount), title: `${deck?.waitingCount} on the waitlist`, detail: "Review recovery opportunities for this day.", path: destinations.recovery, action: "Open recovery" },
  ].filter(item => item.show);

  return (
    <div className="business-home">
      <header className="home-heading">
        <div>
          <h1>Business overview</h1>
          {deck && <p className="home-date"><time dateTime={deck.viewedDay}>{formatCompanyDay(deck.companyTimezone, deck.viewedDay)}</time></p>}

        </div>
        {canOpen(destinations.calendar) && (
          <Link to={destinations.calendar} className="workspace-button workspace-button--primary">
            <CalendarDays size={17} aria-hidden="true" /> Open calendar
          </Link>
        )}
      </header>

      <div className="home-overview">
        <div className="home-main-flow">
          <div className="home-day-strip">
            <span className="home-day-label">Booking activity</span>
            {(deck || selectedDay) && (
              <DateNav viewedDay={deck?.viewedDay ?? selectedDay ?? ""} isToday={deck?.isToday ?? selectedDay === null}
                onSelect={(date) => { setSelectedBooking(null); setSelectedDay(date); }} />
            )}
          </div>
        <section className="home-panel home-panel--decisions" data-attention={available && attention.length > 0 ? "needed" : undefined} aria-labelledby="home-decisions">
          <header className="home-section-heading">
            <h2 id="home-decisions">Needs your attention</h2>
          </header>
          {day.isPending && <p className="home-panel-body" role="status">Checking today’s bookings…</p>}
          {!day.isPending && !available && (
            <div className="home-panel-body" role="status">
              <p>Booking decisions are temporarily unavailable.</p>
              <button className="home-action" type="button" onClick={() => void day.refetch()}>Try again</button>
            </div>
          )}
          {available && (
            <>
              {deck.partial && <p className="home-panel-body" role="status">Some booking information is unavailable.</p>}
              {attention.length ? (
                <ul className="home-decision-list">
                  {attention.map(item => (
                    <li key={item.title}>
                      <div><h3>{item.title}</h3><p>{item.detail}</p></div>
                      {link(item.path, item.action)}
                    </li>
                  ))}
                </ul>
              ) : !deck.partial && (
                <div className="home-clear">
                  <span className="home-clear-mark" aria-hidden="true"><Check size={18} /></span>
                  <p>No booking decisions need attention for this day.</p>
                </div>
              )}
            </>
          )}
          <footer className="home-panel-footer">
            <Link className="home-action" to="/dashboard" search={{ view: "schedule", day: selectedDay ?? undefined }}>View schedule &amp; Workline</Link>
            {link(destinations.bookings, "All bookings")}
          </footer>
        </section>

        <section className="home-panel home-panel--activity" aria-busy={day.isPending} aria-labelledby="home-activity">
          <header className="home-panel-header">
            <div>
              <h2 id="home-activity">Agenda</h2>
              {available && !deck.partial && deck.appointmentsCount > 0 && (
                <p className="home-agenda-count">{deck.appointmentsCount} {deck.appointmentsCount === 1 ? "appointment" : "appointments"}</p>
              )}
            </div>

          </header>
          <div className="home-panel-body home-activity-body">
            {day.isPending && <p role="status">Loading appointments…</p>}
            {!day.isPending && (!deck || deck.sheetFailed || day.isError) && <p>Appointments for this day are unavailable.</p>}
            {deck && !deck.sheetFailed && !day.isError && (
              rows.length ? (
                <ol className="home-agenda">
                  {rows.map(row => (
                    <li key={row.id}>
                      {canOpen(destinations.bookings) ? (
                        <button type="button" className="home-agenda-row" onClick={() => setSelectedBooking(row)}>
                          <time dateTime={row.scheduledAt}>{formatCompanyWhen(row.scheduledAt, deck.companyTimezone).time}</time>
                          <span><strong>{row.serviceName ?? "Appointment"}</strong><small>{row.staffDisplayName}</small></span>
                          <span className="home-appointment-state" data-state={row.status}>{RUN_SHEET_STATUS_LABELS[row.status]}</span>
                          <ArrowRight size={16} aria-hidden="true" />
                        </button>
                      ) : (
                        <div className="home-agenda-row">
                          <time dateTime={row.scheduledAt}>{formatCompanyWhen(row.scheduledAt, deck.companyTimezone).time}</time>
                          <span><strong>{row.serviceName ?? "Appointment"}</strong><small>{row.staffDisplayName}</small></span>
                          <span className="home-appointment-state" data-state={row.status}>{RUN_SHEET_STATUS_LABELS[row.status]}</span>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="home-empty">
                  <h3>{deck.isToday ? "No appointments today" : "No appointments on this day"}</h3>
                  <p>{deck.nextConfirmedAt
                    ? `Next confirmed appointment: ${formatCompanyWhen(deck.nextConfirmedAt, deck.companyTimezone).day} at ${formatCompanyWhen(deck.nextConfirmedAt, deck.companyTimezone).time}.`
                    : "Choose another date to see the days ahead."}</p>
                </div>
              )
            )}
          </div>

        </section>
        </div>
        <aside className="home-workspace-panel" aria-label="Business tools">
          <header className="home-panel-header">
            <h2>Business tools</h2>
          </header>
          <div className="home-workspace-list">
            {(canOpen(destinations.customers) || canOpen(destinations.inbox)) && (
              <div><h3>Customers &amp; enquiries</h3><div>{link(destinations.customers, "Customers")}{link(destinations.inbox, "Form submissions")}</div></div>
            )}
            {canOpen(destinations.staff) && (
              <div><div><h3>Team &amp; capacity</h3>{teams.length > 0 && <p>{teams.join(", ")}</p>}</div><div>{link(destinations.staff, "Manage team")}</div></div>
            )}
            {(canOpen(destinations.content) || canOpen(destinations.integrations) || canOpen(destinations.payments)) && (
              <div><h3>Website &amp; business settings</h3><div>{link(destinations.content, "Content")}{link(destinations.integrations, "Integrations")}{link(destinations.payments, "Payments")}</div></div>
            )}
          </div>
        </aside>
      </div>
        {canOpen(destinations.analytics) && (
          <section className="home-traffic-panel">
            <header className="home-panel-header">
              <div><h2>Website activity</h2><p>Last 7 days</p></div>
            </header>
            <div className="home-panel-body">
              {views != null ? <p className="home-traffic-total"><strong>{views.toLocaleString()}</strong> recorded page {views === 1 ? "view" : "views"}</p> :
                <p>{analytics.isPending ? "Checking recorded site activity…" : capped ? "This summary covers only part of the recorded activity." : "Site activity couldn’t be verified."}</p>}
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
            </div>
            <footer className="home-panel-footer">{link(destinations.analytics, "View analytics")}</footer>
          </section>
        )}
      <section className="home-agent">
        <Sparkles size={19} aria-hidden="true" />
        <div><h2>QUE Agent</h2><p>Business recommendations and actions are awaiting release.</p></div>
        <Link className="home-action" to="/dashboard/agent">Review Agent readiness</Link>
      </section>
      {selectedBooking && canOpen(destinations.bookings) && (
        <AppointmentDetailDrawer
          row={selectedBooking}
          canCancel={access.has("bookings.cancel")}
          permissionsLoaded={!access.loading && !access.error}
          isLocalVisualFixture={false}
          companyTimezone={deck?.companyTimezone}
          onClose={() => setSelectedBooking(null)}
          onMutated={() => {
            setSelectedBooking(null);
            void Promise.all([
              queryClient.invalidateQueries({ queryKey: ["business-home", "owner-day"] }),
              queryClient.invalidateQueries({ queryKey: [DECISION_QUERY_KEY] }),
              queryClient.invalidateQueries({ queryKey: [TODAY_SCHEDULE_QUERY_KEY] }),
            ]);
          }}
        />
      )}
    </div>
  );
}
