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
  LOCAL_VISUAL_BOOKING_REPORT,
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
  const data = visualFixture
    ? LOCAL_VISUAL_BOOKING_REPORT
    : report.isPlaceholderData || report.isError
      ? undefined
      : report.data;
  const yesterday = data?.bookings.daily.at(-2)?.total;
  const change = data && yesterday ? (data.today.total - yesterday) / yesterday : null;
  const deck = visualFixture ? LOCAL_VISUAL_DECISION_DECK : day.data;
  const now = Date.now();
  const filtersActive = Boolean(staffId || locationId);
  const inScope = (row: DecisionRunSheetRow) =>
    (!staffId || row.staffId === staffId) && (!locationId || row.locationId === locationId);
  const scopedRows = deck?.runSheet.filter(inScope) ?? [];
  // Stitch contract: next 4 hours, respecting the staff/location filters.
  const upcoming = scopedRows
    .filter((row) => {
      const starts = Date.parse(row.scheduledAt);
      return (
        (row.status === "confirmed" || row.status === "pending") &&
        starts >= now &&
        starts < now + 4 * 60 * 60 * 1000
      );
    })
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .slice(0, 4);
  const scopedAwaiting = filtersActive
    ? scopedRows.filter((row) => row.status === "pending").length
    : (deck?.awaitingCount ?? 0);
  const scopedNoShow = filtersActive
    ? scopedRows.filter((row) => row.status === "no_show").length
    : (deck?.dayStatusCounts?.no_show ?? 0);
  const scopedReleased = filtersActive
    ? (deck?.cancelledRows.filter(inScope).length ?? 0)
    : (deck?.releasedCount ?? 0);
  const attention =
    deck && !day.isError && !deck.primaryFailed
      ? [
          {
            label: "Overlapping bookings",
            show: deck.hasConflict && !filtersActive,
            path: bookingsPath,
            action: "Review",
          },
          {
            label: `${scopedAwaiting} awaiting confirmation`,
            show: scopedAwaiting > 0,
            path: bookingsPath,
            action: "Review",
          },
          {
            label: `${scopedNoShow} marked no-show`,
            show: scopedNoShow > 0,
            path: bookingsPath,
            action: "Follow up",
          },
          {
            label: `${scopedReleased} released ${scopedReleased === 1 ? "slot" : "slots"}`,
            show: scopedReleased > 0,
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
    <div className="owner-overview-skeleton" role="status" aria-label="Loading bookings">
      <span className="sr-only">Loading bookings…</span>
      <div aria-hidden="true" />
      <div aria-hidden="true" />
      <div aria-hidden="true" />
    </div>
  );

  const refreshedLabel = visualFixture
    ? "Fixture data"
    : report.dataUpdatedAt
      ? `Refreshed ${new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(report.dataUpdatedAt)}`
      : "Refreshing…";
  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["section", "label", "bookings"],
      ["today_by_service", ...[]],
      ...data.services.map((s) => ["today_by_service", s.name, String(s.total)]),
      ...data.bookings.daily.map((d) => ["daily_trend", d.date, String(d.total)]),
    ].filter((r) => r.length === 3);
    const csv = rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `que-bookings-${data.today.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="owner-overview">
      <header className="owner-overview-header">
        <div className="owner-overview-heading">
          <div className="owner-overview-title">
            <h1>Today’s Overview</h1>
            {data && (
              <span className="owner-overview-date">
                {`${formatCompanyDay(data.timezone, data.today.endDate)} · ${data.timezone}`}
              </span>
            )}
          </div>
          <div className="owner-overview-actions">
            <span className="owner-overview-refreshed" role="status">
              {refreshedLabel}{" "}
              {!visualFixture && (
                <button
                  type="button"
                  aria-label="Refresh booking analytics"
                  onClick={() => {
                    void report.refetch();
                    void day.refetch();
                  }}
                >
                  ↻
                </button>
              )}
            </span>
            <button
              type="button"
              className="owner-overview-export"
              onClick={exportCsv}
              disabled={!data}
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
          </div>
        </div>
        <div className="owner-overview-filters" role="group" aria-label="Booking analytics filters">
          <span>Quick filters</span>
          <label>
            Staff
            <select
              value={staffId}
              onChange={(event) => setStaffId(event.target.value)}
              disabled={!!data && data.staff.length === 0}
              title={
                data && data.staff.length === 0
                  ? "No staff yet — add team members to filter by staff"
                  : undefined
              }
            >
              <option value="">
                {data && data.staff.length === 0 ? "All staff (none yet)" : "All staff"}
              </option>
              {data?.staff.map((staff) => (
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
            <select
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
              disabled={!!data && data.locations.length === 0}
              title={
                data && data.locations.length === 0
                  ? "No locations yet — add a location to filter by it"
                  : undefined
              }
            >
              <option value="">
                {data && data.locations.length === 0 ? "All locations (none yet)" : "All locations"}
              </option>
              {data?.locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </label>
          {canOpen("/dashboard/reports") && (
            <Link to="/dashboard/reports" className="owner-overview-metrics-link">
              Metrics
            </Link>
          )}
        </div>
      </header>

      <div className="owner-overview-metrics">
        <section className="owner-overview-card owner-overview-kpi">
          <h2>Today’s bookings</h2>
          {data ? (
            <>
              <p className="owner-overview-tag">(Count) Bookings</p>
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
          <p className="owner-overview-tag">Today</p>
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
              Upcoming appointments <span className="owner-overview-tag">Next 4 hours</span>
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
            <p>No appointments in the next 4 hours.</p>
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
        <div className="owner-overview-bars-wrap">
          <div className="owner-overview-axis" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => peak - Math.round((peak * i) / 4))
              .filter((tick, i, all) => all.indexOf(tick) === i)
              .map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
          </div>
          <ul className="owner-overview-bars">
            {visible.map(({ name, total }, index) => (
              <li key={index}>
                <div className="owner-overview-bar-track">
                  <div
                    className="owner-overview-bar"
                    style={{ height: `${(100 * total) / peak}%` }}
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
