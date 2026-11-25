import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getTenantAnalytics } from "@/lib/analytics.functions";

import { useRoles } from "@/hooks/use-roles";
import { getHomeReporting, type BookingWindowBucket } from "@/lib/reporting.functions";

function BookingComparison({ current, previous }: { current: BookingWindowBucket; previous: BookingWindowBucket }) {
  const [active, setActive] = useState<number | null>(null);
  const days = current.daily;
  const previousDays = previous.daily;
  const change = previous.total > 0 ? (current.total - previous.total) / previous.total : null;
  const highest = Math.max(1, ...days.map(day => day.total), ...previousDays.map(day => day.total));
  const step = Math.ceil(highest / 4);
  const top = step * 4;
  const x = (index: number) => 31 + index * 281 / Math.max(1, days.length - 1);
  const y = (value: number) => 122 - value * 106 / top;
  const points = (series: typeof days) => series.map((day, index) => `${x(index)},${y(day.total)}`).join(" ");
  const shown = active ?? days.length - 1;
  return (
    <figure className="home-booking-comparison" aria-label="Daily bookings, current versus previous period">
      <figcaption>
        <span><strong>{current.total}</strong> current · <strong>{previous.total}</strong> previous</span>
        <small>{change === null ? "Percentage change unavailable · previous period was zero" :
          `${new Intl.NumberFormat(undefined, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 1 }).format(change)} vs previous period`}</small>
      </figcaption>
      <div className="home-line-legend"><span>Current period</span><span>Previous period</span></div>
      <svg className="home-data-svg" viewBox="0 0 328 148" aria-hidden="true"
        onPointerMove={event => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const position = ((event.clientX - bounds.left) / bounds.width * 328 - 31) / 281;
          setActive(Math.max(0, Math.min(days.length - 1, Math.round(position * (days.length - 1)))));
        }}>
        {[0, step, step * 2, step * 3, top].map(value => (
          <g key={value}><line x1="31" x2="312" y1={y(value)} y2={y(value)} /><text x="26" y={y(value) + 3} textAnchor="end">{value}</text></g>
        ))}
        <polyline className="home-line-previous" points={points(previousDays)} />
        <polyline className="home-line-current" points={points(days)} />
        {[0, Math.floor(days.length / 2), days.length - 1].map(index => (
          <text key={index} x={x(index)} y="142" textAnchor={index === 0 ? "start" : index === days.length - 1 ? "end" : "middle"}>{days[index].date.slice(5)}</text>
        ))}
        <line x1={x(shown)} x2={x(shown)} y1="16" y2="122" className="home-line-marker" />
        <circle cx={x(shown)} cy={y(days[shown].total)} r="3" />
      </svg>
      <label className="home-chart-day-control">
        Inspect daily bookings
        <input type="range" min="0" max={days.length - 1} value={shown}
          aria-valuetext={days[shown].date}
          onChange={event => setActive(Number(event.target.value))} />
      </label>
      <div className="home-chart-tooltip" role="status">
        <small>Current · {days[shown].date} · {days[shown].total} bookings</small>
        <small>Previous · {previousDays[shown].date} · {previousDays[shown].total} bookings</small>
      </div>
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
              report?.bookings.status === "ok" && !report.bookings.capped && current?.daily?.length === reportDays && previous?.daily?.length === reportDays ? (
                <BookingComparison key={reportDays} current={current} previous={previous} />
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
  const distribution = Array.from({ length: 24 }, (_, hour) => startHours?.filter(start => start === hour).length ?? 0);
  const peak = Math.max(1, ...distribution);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  return (
    <div className="home-content-insights">
      <figure className="home-chart-empty" aria-label="Booking distribution across the day">
        <figcaption>Booking start times</figcaption>
        {!startHours ? <p>A complete list of start times is unavailable.</p> : !startHours.length ? (
          <p>No confirmed or pending bookings on this day.</p>
        ) : (
          <>
            <div className="home-hour-columns" aria-label="Bookings by hour">
              {distribution.map((count, hour) => (
                <button key={hour} type="button" aria-label={`${hourLabel(hour)}: ${count} bookings`}
                  title={`${hourLabel(hour)}: ${count} bookings`}
                  onFocus={() => setSelectedHour(hour)} onMouseEnter={() => setSelectedHour(hour)}
                  onClick={() => setSelectedHour(hour)}>
                  <span style={{ blockSize: `${count / peak * 100}%` }} />
                </button>
              ))}
            </div>
            <div className="home-hour-axis" aria-hidden="true"><small>00:00</small><small>06:00</small><small>12:00</small><small>18:00</small><small>23:00</small></div>
            {selectedHour !== null && <p role="status"><small>{hourLabel(selectedHour)} · {distribution[selectedHour]} bookings</small></p>}
          </>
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
            {Boolean(bookingCount) && (
              <div className="home-status-visual">
                <svg className="home-status-donut" viewBox="0 0 96 96" aria-hidden="true">
                  <circle cx="48" cy="48" r="38" pathLength="100" className="home-donut-pending" />
                  <circle cx="48" cy="48" r="38" pathLength="100" className="home-donut-confirmed"
                    strokeDasharray={`${confirmedCount / (bookingCount ?? 1) * 100} 100`} />
                </svg>
                <ul className="home-status-legend">
                  {statuses.map(({label, value, tone}) => <li key={tone} data-tone={tone}>{label} <strong>{value}</strong></li>)}
                </ul>
              </div>
            )}
          </figure>
        )}
      </div>
    </div>
  );
}
