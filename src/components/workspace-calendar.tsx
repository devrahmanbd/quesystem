/**
 * Workspace calendar — the dashboard's real month grid.
 *
 * /dashboard/calendar used to render only the sync/settings panel, so an
 * operator opening "Calendar" found no calendar. This component is the
 * primary view: a month grid built from the operator's real bookings
 * (`listMyBookings`, the same sanctioned query the bookings page uses),
 * plus a selected-day agenda in the bookings page's own day-group
 * language (time, service, staff, customer, status). The sync/settings
 * panel stays reachable under the "Sync settings" tab on the route.
 *
 * Honesty rules: days with no loaded bookings render empty; the load is
 * bounded at the query's 100 most recent rows, and a truncated load says
 * so instead of silently dropping older months. No events are invented.
 *
 * The grid's "today" is the company day (company timezone), never the
 * viewer's local day: the month cursor, the today marker, the default
 * selected day, and the day grouping all read the same company day as the
 * Today page. Row times read in the company timezone, 24-hour — the same
 * rule as the Today run sheet and the Bookings list.
 */
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw } from "@/components/icons";
import { getMyCompanyTimezone, listMyBookings } from "@/lib/bookings.functions";
import { RUN_SHEET_STATUS_LABELS } from "@/lib/decision-deck";
import {
  WEEKDAY_HEADERS,
  addDays,
  addMonths,
  buildMonthGrid,
  companyDayKey,
  dayKeyOf,
  dayTitle,
  formatBookingTime,
  groupBookingsByDayInTimezone,
  monthTitle,
  staffLanes,
  weekKeysOf,
  weekTitle,
  type CalendarBookingLike,
} from "@/lib/workspace-calendar";

const BOOKING_LIMIT = 100;

type BookingRow = CalendarBookingLike;

function statusTone(status: string): string {
  if (status === "pending") return "ws-cal-chip--warning";
  if (status === "confirmed") return "ws-cal-chip--info";
  if (status === "completed") return "ws-cal-chip--success";
  return "ws-cal-chip--muted";
}

function statusLabel(status: string): string {
  return (
    RUN_SHEET_STATUS_LABELS[status as keyof typeof RUN_SHEET_STATUS_LABELS] ?? status
  );
}

/**
 * Outer shell: resolves the company timezone first, then mounts the grid.
 * The grid's "today" is the company day, so its state (month cursor,
 * selected day) must be initialised with the timezone known — mounting
 * the inner component only after the timezone resolves is what guarantees
 * that, with no flash of the viewer's local day. A failed timezone load
 * falls back to UTC (the companyDayBounds rule), the same fallback the
 * decision deck uses.
 */
export function WorkspaceCalendar() {
  const getCompanyTimezone = useServerFn(getMyCompanyTimezone);
  const { data: tzData, isLoading: tzLoading } = useQuery({
    queryKey: ["my-company-timezone"],
    queryFn: () => getCompanyTimezone(),
    staleTime: 300_000,
    retry: 1,
  });
  if (tzLoading) {
    return (
      <section className="ws-cal" aria-busy="true" aria-live="polite" aria-label="Loading calendar">
        <div className="workspace-skeleton h-9 w-56" />
        <div className="workspace-skeleton mt-4 min-h-96 rounded-2xl" />
      </section>
    );
  }
  return <WorkspaceCalendarGrid companyTimezone={tzData?.timezone ?? null} />;
}

function WorkspaceCalendarGrid({ companyTimezone }: { companyTimezone: string | null }) {
  const list = useServerFn(listMyBookings);
  // The company day, as a noon-local Date: its LOCAL parts are the company
  // calendar day, so every local-date helper below (dayKeyOf,
  // buildMonthGrid, month/day titles) reads the company day, never the
  // viewer's local day. Noon avoids any midnight/DST edge in construction.
  const today = useMemo(
    () => new Date(`${companyDayKey(companyTimezone, new Date())}T12:00:00`),
    [companyTimezone],
  );
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selectedKey, setSelectedKey] = useState<string>(() => dayKeyOf(today));
  const [view, setView] = useState<"month" | "week" | "day">("month");

  const {
    data: rows = [],
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => list({ data: { limit: BOOKING_LIMIT } }),
    staleTime: 30_000,
    retry: 1,
  });

  const byDay = useMemo(
    () => groupBookingsByDayInTimezone((rows as BookingRow[]) ?? [], companyTimezone),
    [rows, companyTimezone],
  );
  const weeks = useMemo(
    () => buildMonthGrid(cursor.year, cursor.month, today),
    [cursor.year, cursor.month, today],
  );
  const selectedRows = byDay.get(selectedKey) ?? [];
  const truncated = (rows as BookingRow[]).length >= BOOKING_LIMIT;
  const isCurrentMonth =
    cursor.year === today.getFullYear() && cursor.month === today.getMonth();
  const todayKey = dayKeyOf(today);
  const weekKeys = useMemo(() => weekKeysOf(selectedKey), [selectedKey]);
  const dayLanes = useMemo(() => staffLanes(selectedRows), [selectedRows]);
  const isCurrentPeriod =
    view === "month"
      ? isCurrentMonth
      : view === "week"
        ? weekKeys.includes(todayKey)
        : selectedKey === todayKey;

  function shiftDay(delta: number) {
    const next = addDays(selectedKey, delta);
    setSelectedKey(next);
    const d = new Date(`${next}T12:00:00`);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  function shiftPeriod(delta: number) {
    if (view === "month") setCursor((c) => addMonths(c.year, c.month, delta));
    else shiftDay(delta * (view === "week" ? 7 : 1));
  }

  function goToday() {
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelectedKey(todayKey);
  }

  if (isLoading) {
    return (
      <section className="ws-cal" aria-busy="true" aria-live="polite" aria-label="Loading calendar">
        <div className="workspace-skeleton h-9 w-56" />
        <div className="workspace-skeleton mt-4 min-h-96 rounded-2xl" />
      </section>
    );
  }

  if (error) {
    return (
      <section className="ws-cal" role="alert">
        <div className="workspace-deck workspace-deck--error">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[var(--que-ink)]">Couldn't load the calendar</p>
            <p className="text-sm text-[var(--que-ink-muted)]">
              The bookings could not be read right now. Your schedule is unaffected.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            className="workspace-button workspace-button--secondary whitespace-nowrap"
          >
            <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="ws-cal" aria-label="Calendar">
      <div className="ws-cal__toolbar">
        <h2 className="ws-cal__month">
          {view === "month"
            ? monthTitle(cursor.year, cursor.month)
            : view === "week"
              ? weekTitle(weekKeys)
              : dayTitle(selectedKey)}
        </h2>
        <div className="ws-cal__toolbar-actions">
          <div className="ws-cal__view-switcher" role="group" aria-label="Calendar view">
            {(["month", "week", "day"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                className={`ws-cal__view-button ${view === v ? "ws-cal__view-button--active" : ""}`}
                onClick={() => setView(v)}
              >
                {v === "month" ? "Month" : v === "week" ? "Week" : "Day"}
              </button>
            ))}
          </div>
          <div
            className="ws-cal__nav"
            role="group"
            aria-label={
              view === "month" ? "Change month" : view === "week" ? "Change week" : "Change day"
            }
          >
            <button
              type="button"
              className="ws-cal__nav-button"
              onClick={() => shiftPeriod(-1)}
              aria-label={
                view === "month"
                  ? "Previous month"
                  : view === "week"
                    ? "Previous week"
                    : "Previous day"
              }
            >
              <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ws-cal__nav-button ws-cal__nav-button--today"
              onClick={goToday}
              disabled={isCurrentPeriod}
            >
              Today
            </button>
            <button
              type="button"
              className="ws-cal__nav-button"
              onClick={() => shiftPeriod(1)}
              aria-label={
                view === "month" ? "Next month" : view === "week" ? "Next week" : "Next day"
              }
            >
              <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {truncated && (
        <p className="ws-cal__note" role="status">
          Showing the {BOOKING_LIMIT} most recent bookings. Older months may look empty.
        </p>
      )}

      {view === "month" && (
      <div className="ws-cal__grid" aria-label={monthTitle(cursor.year, cursor.month)}>
        <div className="ws-cal__weekdays">
          {WEEKDAY_HEADERS.map((day) => (
            <span key={day} className="ws-cal__weekday">
              {day}
            </span>
          ))}
        </div>
        {weeks.map((week, wi) => (
          <div key={wi} className="ws-cal__week">
            {week.map((cell) => {
              const dayRows = byDay.get(cell.key) ?? [];
              const selected = cell.key === selectedKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${dayTitle(cell.key)}, ${dayRows.length} booking${dayRows.length === 1 ? "" : "s"}`}
                  className={[
                    "ws-cal__day",
                    cell.inMonth ? "" : "ws-cal__day--outside",
                    cell.isToday ? "ws-cal__day--today" : "",
                    selected ? "ws-cal__day--selected" : "",
                    dayRows.length > 0 ? "ws-cal__day--has-bookings" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setSelectedKey(cell.key)}
                >
                  <span className="ws-cal__day-number">{cell.date.getDate()}</span>
                  {dayRows.slice(0, 2).map((row) => (
                    <span
                      key={row.id}
                      className={`ws-cal-chip ${statusTone(row.status)}`}
                    >
                      <span className="ws-cal-chip__time">{formatBookingTime(row.scheduled_at, companyTimezone)}</span>
                      <span className="ws-cal-chip__service">
                        {row.service?.name || "Booking"}
                      </span>
                    </span>
                  ))}
                  {dayRows.length > 2 && (
                    <span className="ws-cal-chip ws-cal-chip--more">
                      +{dayRows.length - 2} more
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      )}

      {view === "week" && (
        <div className="ws-cal__week-grid" aria-label={weekTitle(weekKeys)}>
          {weekKeys.map((key) => {
            const dayRows = byDay.get(key) ?? [];
            const selected = key === selectedKey;
            const d = new Date(`${key}T12:00:00`);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                aria-label={`${dayTitle(key)}, ${dayRows.length} booking${dayRows.length === 1 ? "" : "s"}`}
                className={[
                  "ws-cal__week-day",
                  key === todayKey ? "ws-cal__week-day--today" : "",
                  selected ? "ws-cal__week-day--selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setSelectedKey(key)}
              >
                <span className="ws-cal__week-day-head">
                  <span className="ws-cal__week-day-name">
                    {WEEKDAY_HEADERS[(d.getDay() + 6) % 7]}
                  </span>
                  <span className="ws-cal__week-day-number">{d.getDate()}</span>
                </span>
                {dayRows.slice(0, 3).map((row) => (
                  <span key={row.id} className={`ws-cal-chip ${statusTone(row.status)}`}>
                    <span className="ws-cal-chip__time">{formatBookingTime(row.scheduled_at, companyTimezone)}</span>
                    <span className="ws-cal-chip__service">
                      {row.service?.name || "Booking"}
                    </span>
                  </span>
                ))}
                {dayRows.length > 3 && (
                  <span className="ws-cal-chip ws-cal-chip--more">+{dayRows.length - 3} more</span>
                )}
                {dayRows.length === 0 && (
                  <span className="ws-cal__week-day-empty">No bookings</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {view === "day" && (
        <div className="ws-cal__lanes" aria-label={dayTitle(selectedKey)}>
          {dayLanes.length === 0 ? (
            <p className="ws-cal__empty">No bookings on this day.</p>
          ) : (
            dayLanes.map((lane) => (
              <section
                key={lane.staffName}
                className="ws-cal__lane"
                aria-label={`${lane.staffName}, ${lane.rows.length} booking${lane.rows.length === 1 ? "" : "s"}`}
              >
                <header className="ws-cal__lane-head">
                  <h3>{lane.staffName}</h3>
                  <span className="workspace-counter" aria-label={`${lane.rows.length} bookings`}>
                    {lane.rows.length}
                  </span>
                </header>
                <ul className="ws-cal__lane-list">
                  {lane.rows.map((row) => (
                    <li key={row.id} className="ws-cal__lane-row">
                      <time dateTime={row.scheduled_at} className="ws-cal__lane-time">
                        {formatBookingTime(row.scheduled_at, companyTimezone)}
                      </time>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[var(--que-ink)]">
                          {row.customer_name || "Customer booking"}
                        </p>
                        <p className="mt-0.5 text-sm text-[var(--que-ink-muted)]">
                          {row.service?.name || "Booking"}
                        </p>
                      </div>
                      <span className={`ws-cal-chip ${statusTone(row.status)}`}>
                        {statusLabel(row.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}

      {view !== "day" && (
      <div className="ws-cal__agenda" aria-labelledby="ws-cal-agenda-title">
        <div className="ws-cal__agenda-head">
          <CalendarDays size={18} strokeWidth={1.9} aria-hidden="true" />
          <h3 id="ws-cal-agenda-title">{dayTitle(selectedKey)}</h3>
          <span className="workspace-counter" aria-label={`${selectedRows.length} bookings`}>
            {selectedRows.length}
          </span>
        </div>
        {selectedRows.length === 0 ? (
          <p className="ws-cal__empty">No bookings on this day.</p>
        ) : (
          <ul className="ws-cal__agenda-list">
            {selectedRows.map((row) => (
              <li key={row.id} className="ws-cal__agenda-row">
                <time dateTime={row.scheduled_at} className="ws-cal__agenda-time">
                  {formatBookingTime(row.scheduled_at, companyTimezone)}
                </time>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[var(--que-ink)]">
                    {row.customer_name || "Customer booking"}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-[var(--que-ink-muted)]">
                    {row.service?.name || "Booking"}
                    {row.staff?.display_name ? ` · ${row.staff.display_name}` : ""}
                  </p>
                </div>
                <span className={`ws-cal-chip ${statusTone(row.status)}`}>
                  {statusLabel(row.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex justify-end">
          <Link to="/dashboard/bookings" preload="intent" className="workspace-panel__link">
            All bookings
          </Link>
        </div>
      </div>
      )}
    </section>
  );
}
