import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getTenantAnalytics } from "@/lib/analytics.functions";

import { useRoles } from "@/hooks/use-roles";
import { getHomeReporting, type BookingWindowBucket, type ReportingLifecycleStatus } from "@/lib/reporting.functions";

const comparisonMetrics = [
  ["Total bookings", null],
  ["Awaiting confirmation", "pending"],
  ["Confirmed", "confirmed"],
  ["Completed", "completed"],
  ["Cancelled", "cancelled"],
  ["No-show", "no_show"],
] as const satisfies ReadonlyArray<readonly [string, ReportingLifecycleStatus | null]>;

function BookingComparison({ current, previous }: { current: BookingWindowBucket; previous: BookingWindowBucket }) {
  const max = Math.max(1, current.total, previous.total);
  return (
    <figure className="home-booking-comparison" aria-label="Current versus previous booking totals and statuses">
      <figcaption>
        <small>Current period · {current.startDate} to {current.endDate}</small>
        <small>Previous period · {previous.startDate} to {previous.endDate}</small>
      </figcaption>
      <ul className="home-chart-bars">
        {comparisonMetrics.map(([label, status]) => (
          <li key={label} className="home-comparison-metric">
            <strong>{label}</strong>
            {([[current, "Current"], [previous, "Previous"]] as const).map(([window, period]) => {
              const count = status === null ? window.total : window.byStatus[status];
              return (
                <div key={period} className="home-comparison-bar" data-period={period}>
                  <small>{period}</small>
                  <span className="home-chart-track" aria-hidden="true"><span style={{ inlineSize: `${count / max * 100}%` }} /></span>
                  <span>{count}</span>
                </div>
              );
            })}
          </li>
        ))}
      </ul>
      <p><small>Status reflects the latest booking state for both periods.</small></p>
    </figure>
  );
}

export function OwnerPerformance({
  canReadWebsite,
  canOpenBookings,
  canReadRevenue,
  children,
}: {
  canReadWebsite: boolean;
  canOpenBookings: boolean;
  canReadRevenue: boolean;
  children: ReactNode;
}) {
  const { isOwner, loading, error } = useRoles();
  const canReadReporting = isOwner && !loading && !error;
  const getReport = useServerFn(getHomeReporting);
  const reporting = useQuery({
    queryKey: ["business-home", "owner-reporting"],
    queryFn: () => getReport({ data: {} }),
    enabled: canReadReporting,
    staleTime: 60_000,
    gcTime: 0,
    retry: false,
  });
  const [reportDays, setReportDays] = useState(7);
  const [days, setDays] = useState(7);
  const getAnalytics = useServerFn(getTenantAnalytics);
  const website = useQuery({
    queryKey: ["business-home", "site-activity", days],
    queryFn: () => getAnalytics({ data: { days } }),
    enabled: canReadWebsite,
    staleTime: 60_000,
    retry: false,
  });
  const site = website.isError ? null : website.data;
  const series = site?.eventsComplete ? site.series : [];
  const max = Math.max(1, ...series.map((point) => point.views));
  const report = canReadReporting && !reporting.isError ? reporting.data : null;
  const windows = report?.bookings.windows;
  const current = reportDays === 7 ? windows?.current7 : windows?.current30;
  const previous = reportDays === 7 ? windows?.previous7 : windows?.previous30;
  return (
    <>
      {canReadReporting && <section className="home-performance" aria-labelledby="home-performance-title">
        <div className="home-report-controls">
          <h2 id="home-performance-title">Business performance</h2>
          <select aria-label="Business reporting period" value={reportDays} onChange={event => setReportDays(Number(event.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </div>
        <div className="home-content-insights" aria-live="polite">
          <section className="home-chart-empty">
            <h3>Booking trends</h3>
            {reporting.isPending ? <p role="status">Loading booking reports…</p> :
              report?.bookings.status === "ok" && !report.bookings.capped && current && previous ? (
                <BookingComparison current={current} previous={previous} />
              ) : (
                <p>Booking comparisons are unavailable for this period.</p>
              )}
            {reporting.isError && <button className="home-action" type="button" onClick={() => void reporting.refetch()}>Try again</button>}
            {canOpenBookings && <Link className="home-action" to="/dashboard/bookings">View booking records</Link>}
          </section>
          {canReadRevenue && (
            <section className="home-chart-empty">
              <h3>Collected revenue</h3>
              {reporting.isPending ? <p role="status">Checking payment reporting…</p> :
                report?.revenue.status === "ok" && current ? (
                  report.revenue.byCurrency.length ? (
                    <ul className="home-decision-list">
                      {report.revenue.byCurrency.map(({ currency, days }) => (
                        <li key={currency}>
                          {currency.toUpperCase()} {(
                            days.filter(point => point.date >= current.startDate && point.date <= current.endDate)
                              .reduce((total, point) => total + point.netSettledCents, 0) / 100
                          ).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </li>
                      ))}
                    </ul>
                  ) : <p>No settled booking payments were recorded.</p>
                ) : (
                  <p>{report?.revenue.status === "unavailable" && !report.revenue.sourceAvailable
                    ? "Collected revenue is unavailable. This workspace has no usable settlement source."
                    : "Collected revenue is temporarily unavailable."}</p>
                )}
              <Link className="home-action" to="/dashboard/payments">Open payments</Link>
            </section>
          )}
        </div>
      </section>}
      {children}
      {canReadWebsite && (
        <details className="home-disclosure">
          <summary>Website activity</summary>
          <div className="home-performance-detail">
            <div className="home-report-controls">
              <span>Recorded page views</span>
              <select aria-label="Performance period" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </div>
            {website.isPending && <p role="status">Loading website activity…</p>}
            {website.isError && (
              <p role="status">Website activity could not be loaded. <button type="button" className="home-action" onClick={() => void website.refetch()}>Try again</button></p>
            )}
            {!website.isPending && !website.isError && !site?.eventsComplete && <p>There is no complete reporting window for this period.</p>}
            {site?.eventsComplete && (site.pageViews === 0
              ? <p>No page views were recorded in this period.</p>
              : <ul className="home-report-chart" aria-label="Recorded page views by UTC date">
                {series.map(({day, views}) => (
                  <li key={day} tabIndex={0} title={`${day}: ${views} page views`}>
                    <time dateTime={day}>{day.slice(5)}</time>
                    <span aria-hidden="true"><i style={{ inlineSize: `${views / max * 100}%` }} /></span>
                    <strong>{views}</strong>
                  </li>
                ))}
              </ul>
            )}
            <Link className="home-action" to="/dashboard/analytics">Open website analytics</Link>
          </div>
        </details>
      )}
    </>
  );
}


export function AgendaInsights({ bookingCount, awaitingCount, startHours }: {
  bookingCount: number | null;
  awaitingCount: number | null;
  startHours: number[] | null;
}) {
  // The Decision Deck counts exactly two active states: pending and confirmed.
  const confirmedCount = bookingCount !== null && awaitingCount !== null && awaitingCount <= bookingCount
    ? bookingCount - awaitingCount
    : null;
  const statuses = [
    { label: "Confirmed", value: confirmedCount, tone: "confirmed" },
    { label: "Awaiting confirmation", value: awaitingCount, tone: "pending" },
  ];
  const distribution = ["00:00–05:59", "06:00–11:59", "12:00–17:59", "18:00–23:59"].map((label, index) => ({
    label,
    count: startHours?.filter(hour => Math.floor(hour / 6) === index).length ?? 0,
  }));
  return (
    <div className="home-content-insights">
      <figure className="home-chart-empty" aria-label="Booking distribution across the day">
        <figcaption>Booking start times</figcaption>
        {!startHours ? <p>A complete list of start times is unavailable.</p> : !startHours.length ? (
          <p>No confirmed or pending bookings on this day.</p>
        ) : (
          <ul className="home-chart-bars">
            {distribution.map(({label, count}) => (
              <li key={label}>
                <span>{label}</span><strong>{count}</strong>
                <span className="home-chart-track" aria-hidden="true">
                  <span style={{ inlineSize: `${count / startHours.length * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </figure>
      <div className="home-agenda-status">
        {confirmedCount === null ? (
          <p className="home-chart-empty" role="status">Booking totals for this day are unavailable.</p>
        ) : (
          <figure className="home-booking-chart" aria-label="Booking status breakdown">
            <figcaption>
              <span>Scheduled bookings</span>
              <strong className="home-kpi-value">{bookingCount}</strong>
              <small>{bookingCount === 0 ? "No confirmed or pending bookings" : "Confirmed and pending appointments"}</small>
            </figcaption>
            <ul className="home-chart-bars">
              {statuses.map(({ label, value, tone }) => (
                <li key={tone} data-tone={tone}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                  <span className="home-chart-track" aria-hidden="true">
                    <span style={{ inlineSize: bookingCount ? `${(value ?? 0) / bookingCount * 100}%` : "0%" }} />
                  </span>
                </li>
              ))}
            </ul>
          </figure>
        )}
      </div>
    </div>
  );
}
