import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AppointmentDetailDrawer } from "@/components/decision-deck";
import { ChevronDown, RefreshCcw } from "@/components/icons";
import { listBookingsInRange } from "@/lib/bookings.functions";
import { getRecoveryQueue } from "@/lib/recovery-queue.functions";
import { downloadCsv } from "@/lib/download-csv";
import { usePermissions } from "@/hooks/use-permissions";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import {
  hasCapabilityRequirement,
  isCapabilityRequirementDiscoverable,
  routePolicyForPath,
} from "@/lib/capability-registry";
import {
  companyLocalDateString,
  formatCompanyWhen,
  RUN_SHEET_STATUS_LABELS,
  type DecisionRunSheetRow,
} from "@/lib/decision-deck";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";
import { getOwnerBookingReport } from "@/lib/reporting.functions";
import "./business-home.css";

const bookingsPath = "/dashboard/bookings";
const calendarPath = "/dashboard/calendar";
const recoveryPath = "/dashboard/recovery";

export function BusinessHome() {
  const access = usePermissions();
  const visualFixture = isLocalVisualDashboardFixture();
  const queryClient = useQueryClient();
  const [days, setDays] = useState<7 | 30>(7);
  const [staffId, setStaffId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<DecisionRunSheetRow | null>(null);
  const readReport = useServerFn(getOwnerBookingReport);
  const readBookings = useServerFn(listBookingsInRange);
  const readRecovery = useServerFn(getRecoveryQueue);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const report = useQuery({
    queryKey: ["business-home", "report", days, staffId, locationId],
    queryFn: () =>
      readReport({
        data: { days, staffId: staffId || undefined, locationId: locationId || undefined },
      }),
    enabled: !visualFixture,
    staleTime: 60_000,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const canOpen = (path: string) => {
    if (access.loading || access.error) return false;
    const policy = routePolicyForPath(path);
    return (
      policy?.kind === "capability" &&
      isCapabilityRequirementDiscoverable(policy.requirement, policy.mode) &&
      (access.isSuperAdmin ||
        hasCapabilityRequirement(access.permissions, policy.requirement, policy.mode))
    );
  };
  const data = report.isPlaceholderData || report.isError ? undefined : report.data;
  const yesterday = data?.yesterday.total;
  const change = data && yesterday ? (data.today.total - yesterday) / yesterday : null;
  const timeZone = report.data?.timezone;
  const until = clock + 4 * 60 * 60_000;
  const from = timeZone ? companyLocalDateString(timeZone, new Date(clock)) : "";
  const to = timeZone ? companyLocalDateString(timeZone, new Date(until)) : "";
  const range = useQuery({
    queryKey: ["business-home", "booking-range", from, to, staffId, locationId],
    queryFn: () =>
      readBookings({
        data: {
          from,
          to,
          professionalId: staffId || undefined,
          locationId: locationId || undefined,
        },
      }),
    enabled: Boolean(from && to && !visualFixture && canOpen(bookingsPath)),
    staleTime: 60_000,
    retry: false,
  });
  const operationalReady = range.data && !range.data.truncated && !range.isError;
  const operationalRows = operationalReady ? (range.data?.rows ?? []) : [];
  const upcoming: DecisionRunSheetRow[] = operationalRows.flatMap((booking) => {
    const starts = Date.parse(booking.scheduled_at);
    if (
      !Number.isFinite(starts) ||
      starts < clock ||
      starts >= until ||
      (booking.status !== "pending" && booking.status !== "confirmed")
    )
      return [];
    return [
      {
        id: booking.id,
        customerName: booking.customer_name,
        scheduledAt: booking.scheduled_at,
        status: booking.status,
        operationVersion: booking.operation_version,
        serviceName: booking.service?.name ?? null,
        durationMinutes: booking.service?.duration_minutes ?? null,
        staffDisplayName: booking.staff?.display_name ?? null,
        staffId: booking.staff_id,
      },
    ];
  });
  const pendingToday = operationalRows.filter(
    (booking) =>
      booking.status === "pending" &&
      companyLocalDateString(timeZone ?? "UTC", new Date(booking.scheduled_at)) === from,
  );
  // Scoped server projection: recovery tasks and eligible waitlist matches
  // are filtered by staff/location on the server (via their booking), so
  // the panel stays truthful under Quick filters instead of disappearing.
  const showWorkspaceRecovery = canOpen(recoveryPath);
  const recovery = useQuery({
    queryKey: ["recovery-queue", "owner-overview", staffId, locationId],
    queryFn: () =>
      readRecovery({
        data: {
          staffId: staffId || undefined,
          locationId: locationId || undefined,
          includeSlotMatches: true,
        },
      }),
    enabled: !visualFixture && showWorkspaceRecovery,
    staleTime: 60_000,
    retry: false,
  });
  const slotMatches = recovery.data?.slotMatches ?? [];
  const noShowTasks =
    recovery.data?.tasks.filter(
      (task) =>
        Boolean(from && timeZone) &&
        task.kind === "noshow_recovery" &&
        companyLocalDateString(timeZone ?? "UTC", new Date(task.createdAt)) === from,
    ) ?? [];
  // Distinguish loading / role / truncation / real error — never one vague
  // "unavailable" for every state.
  const operationalStatus = visualFixture ? (
    <p role="status">Booking details are not shown in the local visual fixture.</p>
  ) : !access.loading && !canOpen(bookingsPath) ? (
    <p role="status">Booking details are not available for your role.</p>
  ) : range.data?.truncated ? (
    <p role="status">
      Too many bookings in this window to show exactly. Narrow the staff or location filter.
    </p>
  ) : report.isError || range.isError ? (
    <p role="status">
      Booking details could not be loaded.{" "}
      <button
        type="button"
        onClick={() => {
          void report.refetch();
          void range.refetch();
        }}
      >
        Retry
      </button>
    </p>
  ) : (
    <p role="status">Loading booking details…</p>
  );
  const refreshed =
    data && report.dataUpdatedAt
      ? new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" }).format(
          report.dataUpdatedAt,
        )
      : null;
  const reportStatus = visualFixture ? (
    <p>Booking analytics are unavailable in the local visual fixture.</p>
  ) : report.isError ? (
    <p role="status">
      Booking data is unavailable.{" "}
      <button type="button" onClick={() => void report.refetch()}>
        Retry
      </button>
    </p>
  ) : (
    <p role="status">Loading bookings…</p>
  );

  return (
    <div className="owner-overview">
      <header className="owner-overview-header">
        <div className="owner-overview-heading">
          <div className="owner-overview-title">
            <h1>Today’s Overview</h1>
            <button
              type="button"
              disabled={visualFixture || report.isFetching}
              onClick={() => {
                setClock(Date.now());
                void report.refetch();
                if (from && to && canOpen(bookingsPath)) void range.refetch();
                if (showWorkspaceRecovery) void recovery.refetch();
              }}
            >
              {refreshed
                ? clock - report.dataUpdatedAt < 60_000
                  ? "Refreshed just now"
                  : `Refreshed at ${refreshed}`
                : "Refresh bookings"}
              <RefreshCcw size={13} aria-hidden="true" />
            </button>
          </div>
          <div className="owner-overview-actions">
            <button
              type="button"
              disabled={!data}
              onClick={() => {
                if (!data) return;
                downloadCsv(`que-owner-bookings-${data.today.endDate}.csv`, [
                  ["Breakdown", "Name", "Bookings"],
                  ...data.todayServices.map(({ name, total }) => ["Today by service", name, total]),
                  ...data.bookings.daily.map(({ date, total }) => ["Daily trend", date, total]),
                ]);
              }}
            >
              Export
            </button>
            {canOpen(bookingsPath) && (
              <Link
                to="/dashboard/bookings/new"
                className="workspace-button workspace-button--primary"
              >
                New booking
              </Link>
            )}
            {canOpen("/dashboard/reports") && (
              <details className="owner-overview-menu">
                <summary aria-label="Dashboard options">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="6" r="1" />
                    <circle cx="12" cy="12" r="1" />
                    <circle cx="12" cy="18" r="1" />
                  </svg>
                </summary>
                <Link to="/dashboard/reports">Booking reports</Link>
              </details>
            )}
          </div>
        </div>
        <div className="owner-overview-filters" role="group" aria-label="Booking analytics filters">
          <span className="owner-overview-filter-caption">Quick filters</span>
          <label>
            <span aria-hidden="true">Staff</span>
            <ChevronDown size={12} strokeWidth={1.4} aria-hidden="true" />
            <select
              aria-label="Staff"
              value={staffId}
              onChange={(event) => setStaffId(event.target.value)}
            >
              <option value="">All staff</option>
              {report.data?.staff.map((staff) => (
                <option key={staff.id} value={staff.id}>
                  {staff.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span aria-hidden="true">Date range</span>
            <ChevronDown size={12} strokeWidth={1.4} aria-hidden="true" />
            <select
              aria-label="Date range"
              value={days}
              onChange={(event) => setDays(event.target.value === "30" ? 30 : 7)}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </label>
          <label>
            <span aria-hidden="true">Location</span>
            <ChevronDown size={12} strokeWidth={1.4} aria-hidden="true" />
            <select
              aria-label="Location"
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
            >
              <option value="">All locations</option>
              {report.data?.locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </label>
          <details className="owner-overview-menu owner-overview-metrics-menu">
            <summary>
              Metrics <ChevronDown size={12} strokeWidth={1.4} aria-hidden="true" />
            </summary>
            <div>
              <a href="#owner-today-bookings">Today’s bookings</a>
              <a href="#owner-booking-services">Bookings by service</a>
              <a href="#owner-booking-trend">Bookings over time</a>
            </div>
          </details>
        </div>
      </header>

      <div className="owner-overview-metrics">
        <section id="owner-today-bookings" className="owner-overview-card owner-overview-kpi">
          <h2>
            Today’s bookings
            <OverviewInfo />
          </h2>
          {data ? (
            <>
              <p className="owner-overview-tag">
                {`Today · ${formatShortDay(data.today.endDate)}`}
              </p>
              {change !== null && (
                <span className="owner-overview-tag owner-overview-comparison">
                  Compared to yesterday
                </span>
              )}
              <p className="owner-overview-count-label">(Count) Bookings</p>
              <div className="owner-overview-kpi-value">
                <span className="owner-overview-total">{data.today.total}</span>
                {change !== null && (
                  <span data-trend={change >= 0 ? "up" : "down"}>
                    {new Intl.NumberFormat(undefined, {
                      style: "percent",
                      maximumFractionDigits: 1,
                      signDisplay: "exceptZero",
                    }).format(change)}{" "}
                    vs yesterday
                  </span>
                )}
              </div>
              <p>
                {data.today.byStatus.confirmed} confirmed · {data.today.byStatus.pending} awaiting
                confirmation · {data.today.byStatus.completed} completed
              </p>
            </>
          ) : (
            reportStatus
          )}
        </section>
        <section
          id="owner-booking-services"
          className="owner-overview-card owner-overview-services"
        >
          <h2>
            Bookings by service
            <OverviewInfo />
          </h2>
          <p className="owner-overview-tag">
            {data ? `Today · ${formatShortDay(data.today.endDate)}` : "Today"}
          </p>
          {data ? (
            <BookingChart
              values={data.todayServices.map(({ name, total }) => ({ name, total }))}
              kind="bars"
            />
          ) : (
            reportStatus
          )}
        </section>
        <section id="owner-booking-trend" className="owner-overview-card owner-overview-trend">
          <h2>
            Bookings over time
            <OverviewInfo />
          </h2>
          <p className="owner-overview-tag">Last {days} days · Daily</p>
          {data ? (
            <BookingChart
              values={data.bookings.daily.map(({ date, total }) => ({ name: date, total }))}
              kind="line"
            />
          ) : (
            reportStatus
          )}
        </section>
      </div>

      <div className="owner-overview-operations">
        <section className="owner-overview-card">
          <div className="owner-overview-heading">
            <h2>
              Upcoming appointments <span className="owner-overview-tag">Next 4 hours</span>
            </h2>
            {canOpen(calendarPath) && (
              <Link to={calendarPath} search={{ tab: "calendar", connected: undefined }}>
                View calendar
              </Link>
            )}
          </div>
          {!operationalReady ? (
            operationalStatus
          ) : upcoming.length ? (
            <ul className="owner-overview-appointments">
              {upcoming.map((row) => (
                <li key={row.id}>
                  <time dateTime={row.scheduledAt}>
                    {formatCompanyWhen(row.scheduledAt, timeZone ?? "UTC").time}
                    {row.durationMinutes
                      ? `–${
                          formatCompanyWhen(
                            new Date(
                              Date.parse(row.scheduledAt) + row.durationMinutes * 60_000,
                            ).toISOString(),
                            timeZone ?? "UTC",
                          ).time
                        }`
                      : null}
                  </time>
                  <span className="owner-overview-appointment-identity">
                    {canOpen(bookingsPath) ? (
                      <button type="button" onClick={() => setSelectedBooking(row)}>
                        {row.customerName ?? "Customer booking"}
                      </button>
                    ) : (
                      (row.customerName ?? "Customer booking")
                    )}
                    <small>
                      {row.serviceName ?? "Appointment"} · {row.staffDisplayName ?? "Unassigned"}
                    </small>
                  </span>
                  <small data-status={row.status}>{RUN_SHEET_STATUS_LABELS[row.status]}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p>No upcoming appointments in the next four hours.</p>
          )}
        </section>
        <section className="owner-overview-card">
          <h2>
            Needs attention
            <OverviewInfo />
          </h2>
          <p className="owner-overview-tag">Today</p>
          {!operationalReady ? (
            operationalStatus
          ) : pendingToday.length ? (
            <ul className="owner-overview-attention">
              <li>
                <div>
                  <span>{pendingToday.length} awaiting confirmation</span>
                  <small>
                    {pendingToday.flatMap((booking) => booking.customer_name ?? []).join(", ")}
                  </small>
                </div>
                <Link to={bookingsPath}>Review</Link>
              </li>
            </ul>
          ) : (
            <p>No bookings awaiting confirmation today.</p>
          )}
          {showWorkspaceRecovery && recovery.isError && (
            <p role="status">
              Recovery follow-ups could not be loaded.{" "}
              <button type="button" onClick={() => void recovery.refetch()}>
                Retry
              </button>
            </p>
          )}
          {showWorkspaceRecovery && !recovery.isError && slotMatches.length > 0 && (
            <ul className="owner-overview-attention">
              {slotMatches.map((match) => (
                <li key={match.bookingId}>
                  <div>
                    <span>
                      {match.status === "offered"
                        ? `Released slot offered${match.offeredCustomerName ? ` to ${match.offeredCustomerName}` : ""}`
                        : `${match.waitingCount} waitlist ${match.waitingCount === 1 ? "match" : "matches"}`}
                    </span>
                    <small>
                      {match.serviceName ?? "Appointment"}
                      {match.staffName ? ` · ${match.staffName}` : ""} ·{" "}
                      {formatCompanyWhen(match.scheduledAt, timeZone ?? "UTC").day}{" "}
                      {formatCompanyWhen(match.scheduledAt, timeZone ?? "UTC").time}
                    </small>
                  </div>
                  <Link to={recoveryPath}>Review</Link>
                </li>
              ))}
            </ul>
          )}
          {showWorkspaceRecovery && !recovery.isError && noShowTasks.length > 0 && (
            <ul className="owner-overview-attention">
              {noShowTasks.map((task) => (
                <li key={task.id}>
                  <span>{task.title}</span>
                  <Link to={recoveryPath}>Follow up</Link>
                </li>
              ))}
            </ul>
          )}
          {canOpen(recoveryPath) && <Link to={recoveryPath}>View recovery queue</Link>}
        </section>
      </div>
      {selectedBooking && canOpen(bookingsPath) && (
        <AppointmentDetailDrawer
          row={selectedBooking}
          canCancel={access.has("bookings.cancel")}
          canTransition={access.has("bookings.edit")}
          permissionsLoaded={!access.loading && !access.error}
          isLocalVisualFixture={visualFixture}
          companyTimezone={timeZone}
          onClose={() => setSelectedBooking(null)}
          onMutated={() => {
            setSelectedBooking(null);
            void refreshBookingWorkspaces(queryClient);
          }}
        />
      )}
    </div>
  );
}

function formatShortDay(day: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

function OverviewInfo() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  );
}

function BookingChart({
  values,
  kind,
}: {
  values: { name: string; total: number }[];
  kind: "bars" | "line";
}) {
  const visible = kind === "bars" ? values.slice(0, 4) : values;
  const peak = Math.max(0, ...visible.map(({ total }) => total));
  if (!peak) return <p className="owner-overview-empty">No bookings in this date range.</p>;

  const step = Math.max(1, Math.ceil(peak / 4));
  const x = (index: number) => 48 + index * (424 / Math.max(1, visible.length - 1));
  const y = (total: number) => 112 - (total / (step * 4)) * 96;

  return (
    <figure className="owner-overview-chart">
      <figcaption>
        (Count) Bookings {kind === "bars" && values.length > 4 ? "· Top 4 services" : ""}
      </figcaption>
      {kind === "bars" ? (
        <div className="owner-overview-bar-plot">
          <div className="owner-overview-axis" aria-hidden="true">
            {[4, 3, 2, 1, 0].map((tick) => (
              <span key={tick}>{tick * step}</span>
            ))}
          </div>
          <ul className="owner-overview-bars">
            {visible.map(({ name, total }, index) => (
              <li key={name + index}>
                <div className="owner-overview-bar-track">
                  <div
                    className="owner-overview-bar"
                    style={{
                      height: `${(100 * total) / (step * 4)}%`,
                      opacity: 1 - index * 0.17,
                    }}
                  >
                    <span>{total}</span>
                  </div>
                </div>
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <svg viewBox="0 0 500 142" aria-hidden="true">
            {[0, 2, 4].map((tick) => (
              <g key={tick}>
                <line x1="48" x2="472" y1={y(tick * step)} y2={y(tick * step)} stroke="#dfe3e8" />
                <text x="38" y={y(tick * step) + 4} textAnchor="end">
                  {tick * step}
                </text>
              </g>
            ))}
            <polyline
              fill="none"
              stroke="#0e6367"
              strokeWidth="2.5"
              points={visible.map(({ total }, index) => `${x(index)},${y(total)}`).join(" ")}
            />
            <circle
              cx={x(visible.length - 1)}
              cy={y(visible[visible.length - 1].total)}
              r="3"
              fill="#0e6367"
            />
            {[0, Math.floor(visible.length / 2), visible.length - 1].map((index) => (
              <text key={index} x={x(index)} y="136" textAnchor="middle">
                {new Intl.DateTimeFormat(undefined, {
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                }).format(new Date(`${visible[index].name}T00:00:00Z`))}
              </text>
            ))}
          </svg>
          <details>
            <summary>Daily counts</summary>
            <ul>
              {visible.map(({ name, total }) => (
                <li key={name}>
                  <time dateTime={name}>{name}</time> · {total}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </figure>
  );
}
