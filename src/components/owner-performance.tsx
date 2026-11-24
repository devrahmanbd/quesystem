import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getTenantAnalytics } from "@/lib/analytics.functions";

export function OwnerPerformance({
  canReadWebsite,
  canOpenBookings,
  bookingCount,
  awaitingCount,
  children,
}: {
  canReadWebsite: boolean;
  canOpenBookings: boolean;
  bookingCount: number | null;
  awaitingCount: number | null;
  children: ReactNode;
}) {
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
  // The Decision Deck counts exactly two active states: pending and confirmed.
  const confirmedCount = bookingCount !== null && awaitingCount !== null && awaitingCount <= bookingCount
    ? bookingCount - awaitingCount
    : null;
  const statuses = [
    { label: "Confirmed", value: confirmedCount, tone: "confirmed" },
    { label: "Awaiting confirmation", value: awaitingCount, tone: "pending" },
  ];
  return (
    <>
      <section className="home-performance" aria-labelledby="home-performance-title">
        <h2 id="home-performance-title">Business performance</h2>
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
      </section>
      {children}
      <details className="home-disclosure">
        <summary className="home-insight-summary">Booking performance</summary>
        <div className="home-performance-detail">
          <p>Historical booking trends and period comparisons are unavailable.</p>
          {canOpenBookings && <Link className="home-action" to="/dashboard/bookings">View booking records</Link>}
        </div>
      </details>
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
