import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getTenantAnalytics } from "@/lib/analytics.functions";

import {
  layoutInRange,
  minutesToClock,
  type ScheduleFeed,
  type ScheduleBlock,
  type ScheduleTimeWindow,
} from "@/lib/today-schedule";
import { useRoles } from "@/hooks/use-roles";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";
import {
  getHomeReporting,
  type BookingWindowBucket,
  type StatusBreakdown,
} from "@/lib/reporting.functions";

function BookingComparison({
  current,
  previous,
}: {
  current: BookingWindowBucket;
  previous: BookingWindowBucket;
}) {
  const [active, setActive] = useState<number | null>(null);
  const days = current.daily;
  const previousDays = previous.daily;
  const change = previous.total > 0 ? (current.total - previous.total) / previous.total : null;
  const highest = Math.max(
    1,
    ...days.map((day) => day.total),
    ...previousDays.map((day) => day.total),
  );
  const step = Math.ceil(highest / 4);
  const top = step * 4;
  const x = (index: number) => 31 + (index * 281) / Math.max(1, days.length - 1);
  const y = (value: number) => 122 - (value * 106) / top;
  const points = (series: typeof days) =>
    series.map((day, index) => `${x(index)},${y(day.total)}`).join(" ");
  const shown = active ?? days.length - 1;
  return (
    <figure
      className="home-booking-comparison"
      aria-label="Daily bookings, current versus previous period"
    >
      <figcaption>
        <span>
          <strong>{current.total}</strong> current · <strong>{previous.total}</strong> previous
        </span>
        <small>
          {change === null
            ? "Percentage change unavailable · previous period was zero"
            : `${new Intl.NumberFormat(undefined, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 1 }).format(change)} vs previous period`}
        </small>
      </figcaption>
      <div className="home-line-legend">
        <span>Current period</span>
        <span>Previous period</span>
      </div>
      <svg
        className="home-data-svg"
        viewBox="0 0 328 148"
        aria-hidden="true"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const position = (((event.clientX - bounds.left) / bounds.width) * 328 - 31) / 281;
          setActive(
            Math.max(0, Math.min(days.length - 1, Math.round(position * (days.length - 1)))),
          );
        }}
      >
        {[0, step, step * 2, step * 3, top].map((value) => (
          <g key={value}>
            <line x1="31" x2="312" y1={y(value)} y2={y(value)} />
            <text x="26" y={y(value) + 3} textAnchor="end">
              {value}
            </text>
          </g>
        ))}
        <polyline className="home-line-previous" points={points(previousDays)} />
        <polyline className="home-line-current" points={points(days)} />
        {[0, Math.floor(days.length / 2), days.length - 1].map((index) => (
          <text
            key={index}
            x={x(index)}
            y="142"
            textAnchor={index === 0 ? "start" : index === days.length - 1 ? "end" : "middle"}
          >
            {days[index].date.slice(5)}
          </text>
        ))}
        <line x1={x(shown)} x2={x(shown)} y1="16" y2="122" className="home-line-marker" />
        <circle cx={x(shown)} cy={y(days[shown].total)} r="3" />
      </svg>
      <label className="home-chart-day-control">
        Inspect daily bookings
        <input
          type="range"
          min="0"
          max={days.length - 1}
          value={shown}
          aria-valuetext={days[shown].date}
          onChange={(event) => setActive(Number(event.target.value))}
        />
      </label>
      <div className="home-chart-tooltip" role="status">
        <small>
          Current · {days[shown].date} · {days[shown].total} bookings
        </small>
        <small>
          Previous · {previousDays[shown].date} · {previousDays[shown].total} bookings
        </small>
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
  const canReadReporting = isOwner && !loading && !error && !isLocalVisualDashboardFixture();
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
    enabled: canReadWebsite && !isLocalVisualDashboardFixture(),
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
      {children}
      {canReadReporting && (
        <section className="home-performance" aria-labelledby="home-performance-title">
          <div className="home-report-controls">
            <h2 id="home-performance-title">Business performance</h2>
            <select
              aria-label="Business reporting period"
              value={reportDays}
              onChange={(event) => setReportDays(Number(event.target.value))}
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
            </select>
          </div>
          {reporting.isPending ? (
            <p role="status">Loading business performance…</p>
          ) : (
            <div className="home-content-insights" aria-live="polite">
              <section className="home-chart-empty">
                <h3>Booking trends</h3>
                <p className="home-chart-note">
                  Appointments scheduled in the last {reportDays} days. Future bookings are not
                  counted here.
                </p>
                {report?.bookings.status === "ok" &&
                !report.bookings.capped &&
                current?.daily?.length === reportDays &&
                previous?.daily?.length === reportDays ? (
                  <BookingComparison key={reportDays} current={current} previous={previous} />
                ) : (
                  <p>Booking comparisons are unavailable for this period.</p>
                )}
                {reporting.isError && (
                  <button
                    className="home-action"
                    type="button"
                    onClick={() => void reporting.refetch()}
                  >
                    Try again
                  </button>
                )}
                {canOpenBookings && (
                  <Link className="home-action" to="/dashboard/bookings">
                    View booking records
                  </Link>
                )}
              </section>
              {canReadRevenue && (
                <section className="home-chart-empty">
                  <h3>Collected revenue</h3>
                  {report?.revenue.status === "ok" && current ? (
                    report.revenue.byCurrency.length ? (
                      <ul className="home-decision-list">
                        {report.revenue.byCurrency.map(({ currency, days }) => (
                          <li key={currency}>
                            {currency.toUpperCase()}{" "}
                            {(
                              days
                                .filter(
                                  (point) =>
                                    point.date >= current.startDate &&
                                    point.date <= current.endDate,
                                )
                                .reduce((total, point) => total + point.netSettledCents, 0) / 100
                            ).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No settled booking payments were recorded.</p>
                    )
                  ) : (
                    <p>
                      {report?.revenue.status === "unavailable" && !report.revenue.sourceAvailable
                        ? "Collected revenue is unavailable. This workspace has no usable settlement source."
                        : "Collected revenue is temporarily unavailable."}
                    </p>
                  )}
                  <Link className="home-action" to="/dashboard/payments">
                    Open payments
                  </Link>
                </section>
              )}
            </div>
          )}
        </section>
      )}
      {canReadWebsite && !isLocalVisualDashboardFixture() && (
        <details className="home-disclosure">
          <summary>Website activity</summary>
          <div className="home-performance-detail">
            <div className="home-report-controls">
              <span>Recorded page views</span>
              <select
                aria-label="Performance period"
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </div>
            {website.isPending && <p role="status">Loading website activity…</p>}
            {website.isError && (
              <p role="status">
                Website activity could not be loaded.{" "}
                <button
                  type="button"
                  className="home-action"
                  onClick={() => void website.refetch()}
                >
                  Try again
                </button>
              </p>
            )}
            {!website.isPending && !website.isError && !site?.eventsComplete && (
              <p>There is no complete reporting window for this period.</p>
            )}
            {site?.eventsComplete &&
              (site.pageViews === 0 ? (
                <p>No page views were recorded in this period.</p>
              ) : (
                <ul className="home-report-chart" aria-label="Recorded page views by UTC date">
                  {series.map(({ day, views }) => (
                    <li key={day} tabIndex={0} title={`${day}: ${views} page views`}>
                      <time dateTime={day}>{day.slice(5)}</time>
                      <span aria-hidden="true">
                        <i style={{ inlineSize: `${(views / max) * 100}%` }} />
                      </span>
                      <strong>{views}</strong>
                    </li>
                  ))}
                </ul>
              ))}
            <Link className="home-action" to="/dashboard/analytics">
              Open website analytics
            </Link>
          </div>
        </details>
      )}
    </>
  );
}

const agendaStatuses = {
  confirmed: "Confirmed",
  pending: "Pending",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
} as const;

function ScheduleTimeline({
  schedule,
  onOpenBooking,
}: {
  schedule: ScheduleFeed;
  onOpenBooking?: (block: ScheduleBlock) => void;
}) {
  const lanes = schedule.lanes;
  const spans = lanes.flatMap((lane) => [
    ...lane.workingWindows,
    ...lane.blocks.map((block) =>
      block.durationMinutes === null ? { ...block, endMinutes: block.startMinutes } : block,
    ),
    ...lane.timeOffSpans,
    ...lane.freeIntervals,
  ]);
  const start = Math.min(schedule.rangeStartMinutes, ...spans.map((span) => span.startMinutes));
  const end = Math.max(schedule.rangeEndMinutes, ...spans.map((span) => span.endMinutes));
  const position = (span: ScheduleTimeWindow) => {
    const { topPct, heightPct } = layoutInRange(span.startMinutes, span.endMinutes, start, end);
    return { insetInlineStart: `${topPct}%`, inlineSize: `${heightPct}%` };
  };
  const rangeLabel = (span: ScheduleTimeWindow) =>
    `${minutesToClock(span.startMinutes)}–${minutesToClock(span.endMinutes)}`;
  const types = [
    ["Working hours", "workingWindows"],
    ["Available", "freeIntervals"],
    ["Time off", "timeOffSpans"],
  ] as const;
  const guides = Array.from({ length: Math.ceil((end - start) / 120) }, (_, i) => start + i * 120);
  const guidePosition = (minute: number) => ({
    insetInlineStart: `${((minute - start) / (end - start)) * 100}%`,
  });
  const hasPending = lanes.some((lane) => lane.blocks.some((block) => block.status === "pending"));
  return (
    <>
      <div className="home-timeline-axis">
        <span>Company time</span>
        <div>
          {[...guides, end].map((minute, index) => (
            <time key={minute} data-index={index} style={guidePosition(minute)}>
              {minutesToClock(minute)}
            </time>
          ))}
        </div>
      </div>
      <ul className="home-timeline-lanes">
        {lanes.map((lane) => {
          const ends: number[] = [];
          const blocks = [...lane.blocks]
            .filter((block) => !block.isReleased)
            .sort((a, b) => a.startMinutes - b.startMinutes)
            .map((block) => {
              const open = ends.findIndex((endMinute) => endMinute <= block.startMinutes);
              const track = open < 0 ? ends.length : open;
              ends[track] = block.durationMinutes === null ? block.startMinutes : block.endMinutes;
              return { block, track };
            });
          return (
            <li key={lane.staffId}>
              <span>{lane.staffDisplayName}</span>
              <div
                className="home-timeline-track"
                style={{ minBlockSize: `${Math.max(1, ends.length) * 24 + 14}px` }}
              >
                {types.flatMap(([label, key]) =>
                  lane[key].map((span, index) => (
                    <span
                      key={`${key}-${index}`}
                      data-kind={key}
                      style={position(span)}
                      role="img"
                      aria-label={`${label} ${rangeLabel(span)}`}
                      title={`${label} ${rangeLabel(span)}`}
                    />
                  )),
                )}
                {guides.slice(1).map((minute) => (
                  <i
                    key={minute}
                    aria-hidden="true"
                    className="home-timeline-guide"
                    style={guidePosition(minute)}
                  />
                ))}
                {blocks.map(({ block, track }) => {
                  const label = `${block.serviceName ?? "Appointment"} · ${
                    block.durationMinutes === null
                      ? `${minutesToClock(block.startMinutes)} · duration unavailable`
                      : rangeLabel(block)
                  }`;
                  const span =
                    block.durationMinutes === null
                      ? { ...block, endMinutes: block.startMinutes }
                      : block;
                  const props = {
                    "data-kind": "appointment",
                    "data-status": block.status,
                    "aria-label": label,
                    title: label,
                    style: { ...position(span), insetBlockStart: `${track * 24 + 7}px` },
                  };
                  return onOpenBooking ? (
                    <button
                      key={block.id}
                      type="button"
                      {...props}
                      onClick={() => onOpenBooking(block)}
                    />
                  ) : (
                    <span key={block.id} {...props} role="img" />
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      <ul className="home-timeline-legend">
        {[...types, ["Appointment", "appointment"]].map(([label, key]) => (
          <li key={key}>
            <i data-kind={key} />
            {label}
          </li>
        ))}
        {hasPending && (
          <li>
            <i data-kind="appointment" data-status="pending" />
            Pending
          </li>
        )}
      </ul>
      {schedule.isPastDay && (
        <p>
          <small>Bookable intervals are unavailable for past dates.</small>
        </p>
      )}
    </>
  );
}

export function AgendaInsights({
  schedule,
  loading,
  counts,
  showSchedule,
  onOpenBooking,
}: {
  schedule: ScheduleFeed | null;
  loading: boolean;
  showSchedule: boolean;
  counts?: StatusBreakdown | null;
  onOpenBooking?: (block: ScheduleBlock) => void;
}) {
  const statuses = (Object.keys(agendaStatuses) as (keyof StatusBreakdown)[])
    .map((key) => ({ key, label: agendaStatuses[key], count: counts?.[key] ?? 0 }))
    .filter((status) => status.count > 0);
  const total = statuses.reduce((sum, status) => sum + status.count, 0);
  const percent = (value: number) =>
    new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 }).format(
      value / total,
    );
  return (
    <div className="home-agenda-insights">
      {showSchedule && (
        <figure aria-label="Staff schedule timeline">
          <figcaption>Staff schedule</figcaption>
          {loading ? (
            <p role="status">Loading the staff schedule…</p>
          ) : !schedule ? (
            <p>The staff schedule is unavailable for this day.</p>
          ) : schedule.lanes.length === 0 ? (
            <p>No staff lanes for this day.</p>
          ) : (
            <ScheduleTimeline schedule={schedule} onOpenBooking={onOpenBooking} />
          )}
        </figure>
      )}
      {counts == null ? (
        <p>Complete status counts are unavailable for this day.</p>
      ) : (
        <figure className="home-status-visual" aria-label="Selected-day booking status">
          <figcaption>
            Booking status {total > 0 && <small>{total} booking records</small>}
          </figcaption>
          {total > 0 && (
            <p>
              <small>All statuses for this day. The agenda list shows active appointments.</small>
            </p>
          )}
          {!total ? (
            <p>No appointments on this day.</p>
          ) : (
            <>
              <div className="home-status-stack" aria-hidden="true">
                {statuses.map((status) => (
                  <span
                    key={status.key}
                    data-tone={status.key}
                    style={{ flexGrow: status.count }}
                  />
                ))}
              </div>
              <ul className="home-status-legend">
                {statuses.map((status) => (
                  <li key={status.key} data-tone={status.key}>
                    {status.label} <strong>{status.count}</strong> · {percent(status.count)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </figure>
      )}
    </div>
  );
}
