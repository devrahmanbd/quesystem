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
 */
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw } from "@/components/icons";
import { listMyBookings } from "@/lib/bookings.functions";
import { RUN_SHEET_STATUS_LABELS } from "@/lib/decision-deck";
import {
  WEEKDAY_HEADERS,
  addMonths,
  buildMonthGrid,
  dayKeyOf,
  dayTitle,
  formatBookingTime,
  groupBookingsByDay,
  monthTitle,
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

export function WorkspaceCalendar() {
  const list = useServerFn(listMyBookings);
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selectedKey, setSelectedKey] = useState<string>(() => dayKeyOf(today));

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
    () => groupBookingsByDay((rows as BookingRow[]) ?? []),
    [rows],
  );
  const weeks = useMemo(
    () => buildMonthGrid(cursor.year, cursor.month, today),
    [cursor.year, cursor.month, today],
  );
  const selectedRows = byDay.get(selectedKey) ?? [];
  const truncated = (rows as BookingRow[]).length >= BOOKING_LIMIT;
  const isCurrentMonth =
    cursor.year === today.getFullYear() && cursor.month === today.getMonth();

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
            <p className="font-semibold text-[var(--ws-ink)]">Couldn't load the calendar</p>
            <p className="text-sm text-[var(--ws-muted)]">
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
        <h2 className="ws-cal__month">{monthTitle(cursor.year, cursor.month)}</h2>
        <div className="ws-cal__nav" role="group" aria-label="Change month">
          <button
            type="button"
            className="ws-cal__nav-button"
            onClick={() =>
              setCursor((c) => addMonths(c.year, c.month, -1))
            }
            aria-label="Previous month"
          >
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ws-cal__nav-button ws-cal__nav-button--today"
            onClick={() => {
              setCursor({ year: today.getFullYear(), month: today.getMonth() });
              setSelectedKey(dayKeyOf(today));
            }}
            disabled={isCurrentMonth}
          >
            Today
          </button>
          <button
            type="button"
            className="ws-cal__nav-button"
            onClick={() =>
              setCursor((c) => addMonths(c.year, c.month, 1))
            }
            aria-label="Next month"
          >
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {truncated && (
        <p className="ws-cal__note" role="status">
          Showing the {BOOKING_LIMIT} most recent bookings. Older months may look empty.
        </p>
      )}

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
                      <span className="ws-cal-chip__time">{formatBookingTime(row.scheduled_at)}</span>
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
                  {formatBookingTime(row.scheduled_at)}
                </time>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[var(--ws-ink)]">
                    {row.customer_name || "Customer booking"}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-[var(--ws-muted)]">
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
    </section>
  );
}
