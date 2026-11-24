import { minutesInTimezone, minutesToClock } from "@/lib/today-schedule";
import { getTodaySchedule, TODAY_SCHEDULE_QUERY_KEY } from "@/lib/today-schedule.functions";
import { useState } from "react";
import { AppointmentDetailDrawer, DateNav } from "@/components/decision-deck";
import { ArrowRight, CalendarDays, Check } from "@/components/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { usePermissions } from "@/hooks/use-permissions";
import {
  hasCapabilityRequirement,
  isCapabilityRequirementDiscoverable,
  routePolicyForPath,
} from "@/lib/capability-registry";
import { AgendaInsights, OwnerPerformance } from "@/components/owner-performance";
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
  services: "/dashboard/services",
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
  const getSchedule = useServerFn(getTodaySchedule);
  const schedule = useQuery({
    queryKey: [TODAY_SCHEDULE_QUERY_KEY, "home-rail", selectedDay],
    queryFn: () => getSchedule({ data: { day: selectedDay ?? undefined } }),
    enabled: canOpen(destinations.calendar),
    staleTime: 60_000,
    retry: false,
  });
  const feed = !schedule.isError && !schedule.data?.partial ? schedule.data : null;
  const upcoming = feed?.nextUpcoming;
  const deck = day.data;
  const available = deck && !day.isError && !deck.primaryFailed;
  const complete = available && !deck.partial;
  const startMinutes = complete && !deck.sheetFailed && deck.runSheet.length === deck.appointmentsCount
    ? deck.runSheet.map(row => minutesInTimezone(row.scheduledAt, deck.companyTimezone ?? "UTC"))
    : null;
  const startHours = startMinutes && startMinutes.every(minutes => minutes !== null)
    ? startMinutes.map(minutes => Math.floor(minutes / 60))
    : null;
  const rows = deck && !deck.sheetFailed ? deck.runSheet.slice(0, 5) : [];
  const pending = available ? deck.awaitingCount : 0;
  const released = available ? deck.releasedCount : 0;
  const teams = [...new Set(rows.map(row => row.staffDisplayName).filter(Boolean))];
  const services = [...new Set(rows.map(row => row.serviceName).filter(Boolean))];
  const insights = [
    { label: "Team", path: destinations.staff, action: "Manage team",
      detail: teams.length ? `In this agenda: ${teams.join(", ")}.` : "Review staff schedules and working hours.",
      note: "Occupancy reporting is unavailable." },
    { label: "Services", path: destinations.services, action: "View services",
      detail: services.length ? `In this agenda: ${services.join(", ")}.` : "View the services available for booking." },
    { label: "Customer trends", path: destinations.customers, action: "View customers",
      detail: "New and returning client totals are unavailable." },
    { label: "Payments", path: destinations.payments, action: "Open payments",
      detail: "Collected revenue totals are unavailable." },
  ].filter(insight => canOpen(insight.path));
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
          <Link to={destinations.calendar} search={{ tab: "calendar", connected: undefined }} className="workspace-button workspace-button--primary">
            <CalendarDays size={17} aria-hidden="true" /> Open calendar
          </Link>
        )}
      </header>

      <div className="home-overview">
        <div className="home-main-flow">
          <div className="home-day-strip">
            <span className="home-day-label">Schedule date</span>
            {(deck || selectedDay) && (
              <DateNav viewedDay={deck?.viewedDay ?? selectedDay ?? ""} isToday={deck?.isToday ?? selectedDay === null}
                onSelect={(date) => { setSelectedBooking(null); setSelectedDay(date); }} />
            )}
          </div>
          <OwnerPerformance canReadWebsite={canOpen(destinations.analytics)} canOpenBookings={canOpen(destinations.bookings)}
            canReadRevenue={canOpen(destinations.payments)}>
            <details className="home-panel home-panel--activity home-disclosure" aria-labelledby="home-activity" aria-busy={day.isPending} open>
              <summary id="home-activity" className="home-agenda-heading">Agenda
                {available && !deck.partial && deck.appointmentsCount > 0 && (
                  <span className="home-agenda-count">{deck.appointmentsCount} {deck.appointmentsCount === 1 ? "appointment" : "appointments"}</span>
                )}
              </summary>
              <div className="home-panel-body home-activity-body">
                {!day.isPending && <AgendaInsights bookingCount={complete ? deck.appointmentsCount : null}
                  awaitingCount={complete ? deck.awaitingCount : null} startHours={startHours} />}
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

            </details>
          </OwnerPerformance>
          {insights.length > 0 && (
            <section className="home-insights" aria-label="Business insights">
              <h2>Business insights</h2>
              {insights.map(insight => (
                <details key={insight.label} className="home-disclosure">
                  <summary>{insight.label}</summary>
                  <div className="home-performance-detail">
                    <p>{insight.detail}</p>
                    {insight.note && <p>{insight.note}</p>}
                    {link(insight.path, insight.action)}
                  </div>
                </details>
              ))}
            </section>
          )}
        </div>
        <aside className="home-context-rail" aria-label="Your day at a glance">
          <div className="home-context-inner">
            <h2 className="home-context-title">Your day at a glance</h2>
            <section className="home-next-appointment home-chart-empty">
              <h3>Next appointment</h3>
              {upcoming && feed ? (
                <>
                  <p><time dateTime={upcoming.scheduledAt}>
                    {formatCompanyWhen(upcoming.scheduledAt, feed.companyTimezone).day} · {formatCompanyWhen(upcoming.scheduledAt, feed.companyTimezone).time}
                  </time></p>
                  <p>{[upcoming.serviceName, upcoming.staffDisplayName].filter(Boolean).join(" · ")}</p>
                  <span className="home-appointment-state" data-state={upcoming.status}>
                    {upcoming.status === "confirmed" ? "Confirmed" : "Needs confirmation"}
                  </span>
                </>
              ) : (
                <p>{schedule.isPending && canOpen(destinations.calendar) ? "Checking the schedule…" : feed ? "No upcoming appointments." : "Upcoming appointment information is unavailable."}</p>
              )}
              {link(destinations.calendar, "Open calendar")}
            </section>
          <section className="home-panel home-panel--decisions" data-attention={available && attention.length > 0 ? "needed" : undefined} aria-labelledby="home-decisions">
            <header className="home-section-heading">
              <h3 id="home-decisions">Needs your attention</h3>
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

          {canOpen(destinations.calendar) && (
            <section className="home-workspace-panel" aria-label="Team availability">
              <h3>Team availability</h3>
              {schedule.isPending ? <p role="status">Checking availability…</p> : !feed || feed.capacityPartial ? (
                <p>Availability is unavailable for this day.</p>
              ) : feed.lanes.length === 0 ? <p>No staff lanes for this day.</p> : (
                <ul className="home-decision-list">
                  {feed.lanes.slice(0, 4).map(lane => (
                    <li key={lane.staffId}>
                      <strong>{lane.staffDisplayName}</strong>
                      <p>{lane.capacityState === "past-day" ? "Past day" : lane.capacityState === "partial" ? "Availability unavailable" :
                        lane.closedByOverride ? "Off duty" : lane.capacityState === "none-configured" ? "Hours not configured" :
                        lane.freeIntervals.length > 0
                          ? lane.freeIntervals.map(({ startMinutes, endMinutes }) => [startMinutes, endMinutes].map(minutesToClock).join("–")).join(", ")
                          : "No open booking time"}</p>
                    </li>
                  ))}
                </ul>
              )}
              {feed && !feed.capacityPartial && feed.lanes.length > 4 && <p>Showing 4 of {feed.lanes.length} staff lanes.</p>}
              <Link className="home-action" to="/dashboard" search={{ view: "schedule", day: selectedDay ?? undefined }}>View team schedule</Link>
            </section>
          )}
          <section className="home-workspace-panel" aria-label="Business tools">
            <header className="home-panel-header">
              <h3>Business tools</h3>
            </header>
            <div className="home-workspace-list">
              {(canOpen(destinations.customers) || canOpen(destinations.inbox)) && (
                <div><h3>Customers &amp; enquiries</h3><div>{link(destinations.customers, "Customers")}{link(destinations.inbox, "Form submissions")}</div></div>
              )}
              {(canOpen(destinations.content) || canOpen(destinations.integrations)) && (
                <div><h3>Website &amp; business settings</h3><div>{link(destinations.content, "Content")}{link(destinations.integrations, "Integrations")}</div></div>
              )}
            </div>
          </section>
          </div>
        </aside>
      </div>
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
