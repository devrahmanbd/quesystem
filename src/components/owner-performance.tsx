import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getTenantAnalytics } from "@/lib/analytics.functions";

export function OwnerPerformance({
  canReadWebsite,
  canOpenBookings,
  bookingCount,
  children,
}: {
  canReadWebsite: boolean;
  canOpenBookings: boolean;
  bookingCount: number | null;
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
  const metrics = [
    { label: "Bookings", value: bookingCount?.toLocaleString(), note: "Appointments on the selected day" },
    { label: "Booking value", note: "Period totals unavailable" },
    { label: "Occupancy", note: "Capacity reporting unavailable" },
    { label: "New clients", note: "Client reporting unavailable" },
  ];
  return (
    <section className="home-performance" aria-labelledby="home-performance-title">
      <h2 id="home-performance-title">Business performance</h2>
      <dl className="home-kpis">
        {metrics.map(({label, value, note}) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={value == null ? "home-kpi-unavailable" : "home-kpi-value"}>{value ?? "Not available"}</dd>
            <dd className="home-support">{note}</dd>
          </div>
        ))}
      </dl>
      {children}
      <details className="home-disclosure">
        <summary>Booking performance</summary>
        <div className="home-performance-detail">
          <p>Booking trends and period comparisons are unavailable.</p>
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
    </section>
  );
}
