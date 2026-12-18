import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AppointmentDetailDrawer } from "@/components/decision-deck";
import { usePermissions } from "@/hooks/use-permissions";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import {
  hasCapabilityRequirement,
  isCapabilityRequirementDiscoverable,
  routePolicyForPath,
} from "@/lib/capability-registry";
import {
  formatCompanyDay,
  formatCompanyWhen,
  RUN_SHEET_STATUS_LABELS,
  type DecisionRunSheetRow,
} from "@/lib/decision-deck";
import { getOwnerDecisionDeck } from "@/lib/decision-deck.functions";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_DECISION_DECK,
} from "@/lib/local-visual-dashboard-fixture";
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
  const readDay = useServerFn(getOwnerDecisionDeck);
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
  const day = useQuery({
    queryKey: ["business-home", "owner-day"],
    queryFn: () => readDay({ data: {} }),
    enabled: !visualFixture,
    staleTime: 60_000,
    retry: false,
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
  const yesterday = data?.bookings.daily.at(-2)?.total;
  const change = data && yesterday ? (data.today.total - yesterday) / yesterday : null;
  const deck = visualFixture ? LOCAL_VISUAL_DECISION_DECK : day.data;
  const now = Date.now();
  const upcoming = deck?.runSheet
    .filter((row) => {
      const starts = Date.parse(row.scheduledAt);
      return (row.status === "confirmed" || row.status === "pending") && starts >= now;
    })
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .slice(0, 4);
  const attention =
    deck && !day.isError && !deck.primaryFailed
      ? [
          {
            label: "Overlapping bookings",
            show: deck.hasConflict,
            path: bookingsPath,
            action: "Review",
          },
          {
            label: `${deck.awaitingCount} awaiting confirmation`,
            show: deck.awaitingCount > 0,
            path: bookingsPath,
            action: "Review",
          },
          {
            label: `${deck.dayStatusCounts?.no_show ?? 0} marked no-show`,
            show: (deck.dayStatusCounts?.no_show ?? 0) > 0,
            path: bookingsPath,
            action: "Follow up",
          },
          {
            label: `${deck.releasedCount} released ${deck.releasedCount === 1 ? "slot" : "slots"}`,
            show: deck.releasedCount > 0,
            path: recoveryPath,
            action: "Open recovery",
          },
        ].filter((item) => item.show)
      : [];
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
          <h1>Today’s Overview</h1>
          {canOpen(bookingsPath) && (
            <Link
              to="/dashboard/bookings/new"
              className="workspace-button workspace-button--primary"
            >
              New booking
            </Link>
          )}
        </div>
        <div className="owner-overview-filters" role="group" aria-label="Booking analytics filters">
          <label>
            Staff
            <select value={staffId} onChange={(event) => setStaffId(event.target.value)}>
              <option value="">All staff</option>
              {report.data?.staff.map((staff) => (
                <option key={staff.id} value={staff.id}>
                  {staff.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date range
            <select
              value={days}
              onChange={(event) => setDays(event.target.value === "30" ? 30 : 7)}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </label>
          <label>
            Location
            <select value={locationId} onChange={(event) => setLocationId(event.target.value)}>
              <option value="">All locations</option>
              {report.data?.locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="owner-overview-metrics">
        <section className="owner-overview-card owner-overview-kpi">
          <h2>Today’s bookings</h2>
          {data ? (
            <>
              <p className="owner-overview-tag">
                {formatCompanyDay(data.timezone, data.today.endDate)}
              </p>
              <div className="owner-overview-kpi-value">
                <span className="owner-overview-total">{data.today.total}</span>
                {change !== null && (
                  <span>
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
        <section className="owner-overview-card owner-overview-services">
          <h2>Bookings by service</h2>
          <p className="owner-overview-tag">Last {days} days</p>
          {data ? (
            <BookingChart
              values={data.services.map(({ name, total }) => ({ name, total }))}
              kind="bars"
            />
          ) : (
            reportStatus
          )}
        </section>
        <section className="owner-overview-card owner-overview-trend">
          <h2>Bookings over time</h2>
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
              Upcoming appointments{" "}
              <span className="owner-overview-tag">Today · All locations</span>
            </h2>
            {canOpen(calendarPath) && (
              <Link to={calendarPath} search={{ tab: "calendar", connected: undefined }}>
                View calendar
              </Link>
            )}
          </div>
          {!visualFixture && day.isPending ? (
            <p role="status">Loading appointments…</p>
          ) : day.isError || !deck || deck.sheetFailed ? (
            <p role="status">
              Appointments are unavailable.{" "}
              <button type="button" onClick={() => void day.refetch()}>
                Retry
              </button>
            </p>
          ) : deck && upcoming?.length ? (
            <ul className="owner-overview-appointments">
              {upcoming.map((row) => (
                <li key={row.id}>
                  <time dateTime={row.scheduledAt}>
                    {formatCompanyWhen(row.scheduledAt, deck.companyTimezone).time}
                    {row.durationMinutes
                      ? `–${
                          formatCompanyWhen(
                            new Date(
                              Date.parse(row.scheduledAt) + row.durationMinutes * 60_000,
                            ).toISOString(),
                            deck.companyTimezone,
                          ).time
                        }`
                      : null}
                  </time>
                  <span>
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
            <p>No upcoming appointments today.</p>
          )}
        </section>
        <section className="owner-overview-card">
          <h2>Needs attention</h2>
          <p className="owner-overview-tag">Today · All locations</p>
          {!visualFixture && day.isPending ? (
            <p role="status">Checking bookings…</p>
          ) : day.isError || !deck || deck.primaryFailed ? (
            <p role="status">
              Booking decisions are unavailable.{" "}
              <button type="button" onClick={() => void day.refetch()}>
                Retry
              </button>
            </p>
          ) : attention.length ? (
            <ul className="owner-overview-attention">
              {attention.map((item) => (
                <li key={item.label}>
                  <span>{item.label}</span>
                  {canOpen(item.path) && <Link to={item.path}>{item.action}</Link>}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {deck.partial
                ? "No attention items found in the bookings checked."
                : "No bookings need attention today."}
            </p>
          )}
        </section>
      </div>
      {selectedBooking && canOpen(bookingsPath) && (
        <AppointmentDetailDrawer
          row={selectedBooking}
          canCancel={access.has("bookings.cancel")}
          canTransition={access.has("bookings.edit")}
          permissionsLoaded={!access.loading && !access.error}
          isLocalVisualFixture={visualFixture}
          companyTimezone={deck?.companyTimezone}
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

function BookingChart({
  values,
  kind,
}: {
  values: { name: string; total: number }[];
  kind: "bars" | "line";
}) {
  const visible = kind === "bars" ? values.slice(0, 5) : values;
  const peak = Math.max(0, ...visible.map(({ total }) => total));
  if (!peak) return <p className="owner-overview-empty">No bookings in this date range.</p>;

  const step = Math.max(1, Math.ceil(peak / 4));
  const x = (index: number) => 48 + index * (424 / Math.max(1, visible.length - 1));
  const y = (total: number) => 112 - (total / (step * 4)) * 96;

  return (
    <figure className="owner-overview-chart">
      <figcaption>
        Bookings {kind === "bars" && values.length > 5 ? "· Top 5 services" : ""}
      </figcaption>
      {kind === "bars" ? (
        <ul className="owner-overview-bars">
          {visible.map(({ name, total }, index) => (
            <li key={index}>
              <div className="owner-overview-bar-track">
                <div className="owner-overview-bar" style={{ height: `${(100 * total) / peak}%` }}>
                  <span>{total}</span>
                </div>
              </div>
              <span>{name}</span>
            </li>
          ))}
        </ul>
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
              stroke="#10676c"
              strokeWidth="2.5"
              points={visible.map(({ total }, index) => `${x(index)},${y(total)}`).join(" ")}
            />
            {[0, Math.floor(visible.length / 2), visible.length - 1].map((index) => (
              <text key={index} x={x(index)} y="136" textAnchor="middle">
                {visible[index].name.slice(5)}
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
