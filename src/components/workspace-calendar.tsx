import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw } from "@/components/icons";
import { getMyCompanyTimezone, listBookingsInRange } from "@/lib/bookings.functions";
import { useRoles } from "@/hooks/use-roles";
import { listMyStaff } from "@/lib/staff.functions";
import { listLocations } from "@/lib/locations.functions";
import { RUN_SHEET_STATUS_LABELS, shortBookingReference } from "@/lib/decision-deck";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_CALENDAR,
  LOCAL_VISUAL_LOCATIONS,
  LOCAL_VISUAL_STAFF,
} from "@/lib/local-visual-dashboard-fixture";
import {
  WEEKDAY_HEADERS,
  addDays,
  addMonths,
  bookingEndTimeLabel,
  bookingStaffNames,
  bookingStartHour,
  buildMonthGrid,
  companyDayKey,
  dayGridHours,
  dayKeyOf,
  dayTitle,
  formatBookingTime,
  groupBookingsByDayInTimezone,
  monthTitle,
  orderLanesByRoster,
  shortDayTitle,
  staffLanes,
  timezoneAbbreviation,
  weekKeysOf,
  weekTitle,
  type CalendarBookingLike,
} from "@/lib/workspace-calendar";

// Stitch order leads with Day / Week / Agenda; Month, 3 days and Team
// Timeline remain available views after them.
const views = [
  ["day", "Day", "day"],
  ["week", "Week", "week"],
  ["agenda", "Agenda", "day"],
  ["month", "Month", "month"],
  ["three", "3 days", "three days"],
  ["timeline", "Team Timeline", "day"],
] as const;
type CalendarView = (typeof views)[number][0];

function statusTone(status: string): string {
  if (status === "pending") return "ws-cal-chip--warning";
  if (status === "confirmed") return "ws-cal-chip--info";
  if (status === "completed") return "ws-cal-chip--success";
  return "ws-cal-chip--muted";
}

function statusLabel(status: string): string {
  return RUN_SHEET_STATUS_LABELS[status as keyof typeof RUN_SHEET_STATUS_LABELS] ?? status;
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
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const { data: tzData, isLoading: tzLoading } = useQuery({
    queryKey: ["my-company-timezone"],
    queryFn: () => getCompanyTimezone(),
    enabled: !isLocalVisualFixture,
    staleTime: 300_000,
    retry: 1,
  });
  if (tzLoading && !isLocalVisualFixture) {
    return (
      <section className="ws-cal" aria-busy="true" aria-live="polite" aria-label="Loading calendar">
        <div className="workspace-skeleton h-9 w-56" />
        <div className="workspace-skeleton mt-4 min-h-96 rounded-2xl" />
      </section>
    );
  }
  return (
    <WorkspaceCalendarGrid
      companyTimezone={
        isLocalVisualFixture ? LOCAL_VISUAL_CALENDAR.timezone : (tzData?.timezone ?? null)
      }
    />
  );
}

function WorkspaceCalendarGrid({ companyTimezone }: { companyTimezone: string | null }) {
  const list = useServerFn(listBookingsInRange);
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const { isOwner } = useRoles();
  const loadTeam = useServerFn(listMyStaff);
  const loadLocations = useServerFn(listLocations);
  const teamQuery = useQuery({
    queryKey: ["calendar-professional-options"],
    queryFn: () => loadTeam(),
    enabled: isOwner && !isLocalVisualFixture,
  });
  const locationsQuery = useQuery({
    queryKey: ["calendar-location-options"],
    queryFn: () => loadLocations({ data: {} }),
    enabled: isOwner && !isLocalVisualFixture,
  });
  // DEV-only fixture: the preview has no server identity, so every calendar
  // read is served from the local specimen instead of failing into the
  // "Couldn't load the calendar" error state.
  const team = isLocalVisualFixture
    ? { data: LOCAL_VISUAL_STAFF, isSuccess: true, isError: false, isPending: false }
    : teamQuery;
  const locations = isLocalVisualFixture
    ? { data: LOCAL_VISUAL_LOCATIONS, isSuccess: true, isError: false, isPending: false }
    : locationsQuery;
  const [professionalId, setProfessionalId] = useState("");
  const [locationId, setLocationId] = useState("");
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
  const [view, setView] = useState<CalendarView>("day");
  const viewTouched = useRef(false);
  // Desktop Day view is the Stitch time grid; below 768px the existing
  // staff lane cards stay (mobile Agenda remains the mobile default).
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const apply = () => setIsDesktop(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  // Mobile leads with the chronological Agenda (Stitch mobile composition);
  // desktop leads with Day staff lanes. Applied after mount so SSR and the
  // first client paint agree, and never after the operator picks a view.
  useEffect(() => {
    if (!viewTouched.current && window.innerWidth < 768) setView("agenda");
  }, []);

  const [threeStart, setThreeStart] = useState(selectedKey);
  const [detail, setDetail] = useState<CalendarBookingLike | null>(null);
  const weeks = useMemo(
    () => buildMonthGrid(cursor.year, cursor.month, today),
    [cursor.year, cursor.month, today],
  );
  const weekKeys = useMemo(() => weekKeysOf(selectedKey), [selectedKey]);
  const threeKeys = [threeStart, addDays(threeStart, 1), addDays(threeStart, 2)];
  const visibleKeys =
    view === "month"
      ? weeks.flatMap((week) => week.map((cell) => cell.key))
      : view === "week"
        ? weekKeys
        : view === "three"
          ? threeKeys
          : [selectedKey];
  const from = visibleKeys[0]!;
  const to = visibleKeys[visibleKeys.length - 1]!;

  const {
    data: queriedData,
    error: queryError,
    isLoading: queryLoading,
    refetch,
  } = useQuery({
    queryKey: [
      "my-bookings",
      "calendar-range",
      companyTimezone,
      from,
      to,
      professionalId,
      locationId,
    ],
    queryFn: () =>
      list({
        data: {
          from,
          to,
          professionalId: professionalId || undefined,
          locationId: locationId || undefined,
        },
      }),
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    retry: 1,
  });
  const data: typeof queriedData = useMemo(
    () =>
      isLocalVisualFixture
        ? {
            ...LOCAL_VISUAL_CALENDAR,
            rows: LOCAL_VISUAL_CALENDAR.rows.filter(
              (row) =>
                (!professionalId || row.staff_id === professionalId) &&
                (!locationId ||
                  (locationId === "unassigned"
                    ? !row.location_id
                    : row.location_id === locationId)),
            ),
          }
        : queriedData,
    [isLocalVisualFixture, professionalId, locationId, queriedData],
  );
  const error = isLocalVisualFixture ? null : queryError;
  const isLoading = isLocalVisualFixture ? false : queryLoading;

  const rangeTimezone = data?.timezone ?? companyTimezone;
  const byDay = useMemo(
    () => groupBookingsByDayInTimezone(data?.rows ?? [], rangeTimezone),
    [data, rangeTimezone],
  );
  const selectedRows = useMemo(() => byDay.get(selectedKey) ?? [], [byDay, selectedKey]);
  const incompleteDays = new Set(data?.truncated ? data.truncatedDays : []);
  const isIncomplete = (key: string) =>
    Boolean(data?.truncated && (incompleteDays.size === 0 || incompleteDays.has(key)));
  const selectedIncomplete = isIncomplete(selectedKey);

  function bookingCountLabel(key: string, count: number) {
    return `${count} booking${count === 1 ? "" : "s"}${isIncomplete(key) ? " loaded, partial day" : ""}`;
  }

  const isCurrentMonth = cursor.year === today.getFullYear() && cursor.month === today.getMonth();
  const todayKey = dayKeyOf(today);
  const dayLanes = useMemo(
    () =>
      orderLanesByRoster(
        staffLanes(selectedRows),
        (team.data ?? []).map((person) => person.id),
      ),
    [selectedRows, team.data],
  );
  const period = views.find(([key]) => key === view)![2];

  function shiftDay(delta: number) {
    const next = addDays(selectedKey, delta);
    setSelectedKey(next);
    const d = new Date(`${next}T12:00:00`);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  function shiftPeriod(delta: number) {
    if (view === "three") {
      const next = addDays(threeStart, delta * 3);
      setThreeStart(next);
      setSelectedKey(next);
      return;
    }
    if (view !== "month") {
      shiftDay(delta * (view === "week" ? 7 : 1));
      return;
    }
    const next = addMonths(cursor.year, cursor.month, delta);
    setCursor(next);
    setSelectedKey(dayKeyOf(new Date(next.year, next.month, 1, 12)));
  }

  function goToday() {
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelectedKey(todayKey);
    setThreeStart(todayKey);
  }

  return (
    <section className="ws-cal" aria-label="Calendar">
      {/* Stitch toolbar row: date navigation leads, staff/location
          filters and the view switcher close the row. Extra views
          (Agenda, Month, 3 days, Team Timeline) and the location filter
          are real functionality beyond the reference and stay. */}
      <div className="ws-cal__toolbar">
        <div className="ws-cal__toolbar-lead">
          <div className="ws-cal__nav" role="group" aria-label={`Change ${period}`}>
            <button
              type="button"
              className="ws-cal__nav-button"
              onClick={() => shiftPeriod(-1)}
              aria-label={`Previous ${period}`}
            >
              <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <p className="ws-cal__period" aria-live="polite">
              {view === "month"
                ? monthTitle(cursor.year, cursor.month)
                : view === "week" || view === "three"
                  ? weekTitle(visibleKeys)
                  : shortDayTitle(selectedKey)}
            </p>
            <button
              type="button"
              className="ws-cal__nav-button"
              onClick={() => shiftPeriod(1)}
              aria-label={`Next ${period}`}
            >
              <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="ws-cal__today-button" onClick={goToday}>
            Today
          </button>
        </div>
        <div className="ws-cal__toolbar-actions">
          {isOwner && (
            <>
              <label className="ws-cal__filter">
                <span className="sr-only">Staff</span>
                <select
                  className="ws-cal__filter-select"
                  aria-label="Professional"
                  value={professionalId}
                  disabled={!team.isSuccess}
                  onChange={(event) => setProfessionalId(event.currentTarget.value)}
                >
                  <option value="">
                    {team.isError
                      ? "Unavailable"
                      : team.isPending
                        ? "Loading…"
                        : `All staff (${team.data?.length ?? 0})`}
                  </option>
                  {team.data?.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.display_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ws-cal__filter">
                <span className="sr-only">Location</span>
                <select
                  className="ws-cal__filter-select"
                  aria-label="Location"
                  value={locationId}
                  disabled={!locations.isSuccess}
                  onChange={(event) => setLocationId(event.currentTarget.value)}
                >
                  <option value="">
                    {locations.isError
                      ? "Unavailable"
                      : locations.isPending
                        ? "Loading…"
                        : "All locations"}
                  </option>
                  <option value="unassigned">Unassigned</option>
                  {locations.data?.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="ws-cal__view-switcher" role="group" aria-label="Calendar view">
            {views.map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                className={`ws-cal__view-button ${view === v ? "ws-cal__view-button--active" : ""}`}
                onClick={() => {
                  viewTouched.current = true;
                  if (v === "month") {
                    const date = new Date(`${selectedKey}T12:00:00`);
                    setCursor({ year: date.getFullYear(), month: date.getMonth() });
                  }
                  if (v === "three" && view !== "three") setThreeStart(selectedKey);
                  setView(v);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div aria-busy="true" role="status" className="ws-cal__note">
          Loading bookings…
        </div>
      ) : error ? (
        <div className="workspace-deck workspace-deck--error" role="alert">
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
      ) : (
        <>
          {data?.truncated && (
            <p className="ws-cal__note" role="status">
              Showing {data.returned} of {data.total} bookings. Days marked Partial may be missing
              bookings. Switch to a shorter view to see more for those dates.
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
                        aria-label={`${dayTitle(cell.key)}, ${bookingCountLabel(cell.key, dayRows.length)}`}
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
                        {isIncomplete(cell.key) && <span className="ws-cal__partial">Partial</span>}
                        {dayRows.slice(0, 2).map((row) => (
                          <span key={row.id} className={`ws-cal-chip ${statusTone(row.status)}`}>
                            <span className="ws-cal-chip__time">
                              {formatBookingTime(row.scheduled_at, rangeTimezone)}
                            </span>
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

          {(view === "week" || view === "three") && (
            <div
              className={`ws-cal__week-grid ${view === "three" ? "ws-cal__week-grid--three" : ""}`}
              aria-label={weekTitle(visibleKeys)}
            >
              {visibleKeys.map((key) => {
                const dayRows = byDay.get(key) ?? [];
                const selected = key === selectedKey;
                const d = new Date(`${key}T12:00:00`);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${dayTitle(key)}, ${bookingCountLabel(key, dayRows.length)}`}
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
                        <span className="ws-cal-chip__time">
                          {formatBookingTime(row.scheduled_at, rangeTimezone)}
                        </span>
                        <span className="ws-cal-chip__service">
                          {row.service?.name || "Booking"}
                        </span>
                      </span>
                    ))}
                    {dayRows.length > 3 && (
                      <span className="ws-cal-chip ws-cal-chip--more">
                        +{dayRows.length - 3} more
                      </span>
                    )}
                    {isIncomplete(key) && <span className="ws-cal__partial">Partial</span>}
                    {dayRows.length === 0 && !isIncomplete(key) && (
                      <span className="ws-cal__week-day-empty">No bookings</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {view === "day" &&
            (isDesktop ? (
              <DayScheduleGrid
                lanes={dayLanes}
                timezone={rangeTimezone}
                dayKey={selectedKey}
                isToday={selectedKey === todayKey}
                incomplete={selectedIncomplete}
                onSelect={setDetail}
              />
            ) : (
              <div className="ws-cal__lanes" aria-label={dayTitle(selectedKey)}>
                {selectedIncomplete && <p className="ws-cal__note">This day is incomplete.</p>}
                {dayLanes.length === 0 ? (
                  <p className="ws-cal__empty">
                    {selectedIncomplete
                      ? "No bookings were loaded for this day."
                      : "No bookings on this day."}
                  </p>
                ) : (
                  dayLanes.map((lane) => (
                    <section
                      key={lane.staffKey}
                      className="ws-cal__lane"
                      aria-label={`${lane.staffName}, ${lane.rows.length} booking${lane.rows.length === 1 ? "" : "s"}`}
                    >
                      <header className="ws-cal__lane-head">
                        <h3>{lane.staffName}</h3>
                        <span
                          className="workspace-counter"
                          aria-label={`${lane.rows.length} bookings`}
                        >
                          {lane.rows.length}
                        </span>
                      </header>
                      <ul className="ws-cal__lane-list">
                        {lane.rows.map((row) => (
                          <li key={row.id} className="ws-cal__lane-row">
                            <time dateTime={row.scheduled_at} className="ws-cal__lane-time">
                              {formatBookingTime(row.scheduled_at, rangeTimezone)}
                            </time>
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                className="workspace-panel__link max-w-full text-left break-words"
                                onClick={() => setDetail(row)}
                              >
                                {row.customer_name || "Customer booking"}
                              </button>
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
            ))}

          {view === "timeline" && (
            <TeamBookingTimeline
              lanes={dayLanes}
              timezone={rangeTimezone}
              incomplete={selectedIncomplete}
              onSelect={setDetail}
            />
          )}
          {view !== "day" && view !== "timeline" && (
            <div className="ws-cal__agenda" aria-labelledby="ws-cal-agenda-title">
              <div className="ws-cal__agenda-head">
                <CalendarDays size={18} strokeWidth={1.9} aria-hidden="true" />
                <h3 id="ws-cal-agenda-title">{dayTitle(selectedKey)}</h3>
                <span
                  className="workspace-counter"
                  aria-label={bookingCountLabel(selectedKey, selectedRows.length)}
                >
                  {selectedRows.length}
                  {selectedIncomplete ? " loaded" : ""}
                </span>
              </div>
              {selectedIncomplete && <p className="ws-cal__note">This day is incomplete.</p>}
              {selectedRows.length === 0 ? (
                <p className="ws-cal__empty">
                  {selectedIncomplete
                    ? "No bookings were loaded for this day."
                    : "No bookings on this day."}
                </p>
              ) : (
                <ul className="ws-cal__agenda-list">
                  {selectedRows.map((row) => (
                    <li key={row.id} className="ws-cal__agenda-row">
                      <time dateTime={row.scheduled_at} className="ws-cal__agenda-time">
                        {formatBookingTime(row.scheduled_at, rangeTimezone)}
                      </time>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          className="workspace-panel__link max-w-full text-left break-words"
                          onClick={() => setDetail(row)}
                        >
                          {row.customer_name || "Customer booking"}
                        </button>
                        <p className="mt-0.5 truncate text-sm text-[var(--que-ink-muted)]">
                          {row.service?.name || "Booking"}
                          {bookingStaffNames(row)
                            .map((name) => ` · ${name}`)
                            .join("")}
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
        </>
      )}
      <Sheet
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <SheetContent className="overflow-y-auto">
          {detail && (
            <>
              <SheetHeader>
                <SheetTitle>{detail.service?.name || "Booking"}</SheetTitle>
                <SheetDescription>
                  {dayTitle(companyDayKey(rangeTimezone, new Date(detail.scheduled_at)))} ·{" "}
                  {formatBookingTime(detail.scheduled_at, rangeTimezone)}
                </SheetDescription>
              </SheetHeader>
              <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
                <dt>Customer</dt>
                <dd>{detail.customer_name || "Customer booking"}</dd>
                <dt>Staff</dt>
                <dd>{bookingStaffNames(detail).join(", ") || "Unassigned"}</dd>
                {detail.party_size != null && (
                  <>
                    <dt>Party size</dt>
                    <dd>{detail.party_size}</dd>
                  </>
                )}
                <dt>Status</dt>
                <dd>{statusLabel(detail.status)}</dd>
                {detail.service?.duration_minutes != null && (
                  <>
                    <dt>Duration</dt>
                    <dd>{detail.service.duration_minutes} min</dd>
                  </>
                )}
              </dl>
              <Link to="/dashboard/bookings" className="workspace-panel__link mt-6 inline-flex">
                Manage bookings
              </Link>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

/**
 * Desktop Day view — the Stitch multi-staff schedule grid: an 88px time
 * column and one column per professional with bookings that day, hour
 * rows bounded by the day's real bookings. Booking blocks sit in their
 * start hour (the reference composition); the block label carries the
 * exact start-end range. Availability, breaks and open slots are not
 * rendered: the calendar read carries bookings only, so an empty cell
 * means "no booking loaded", never "available" or "off shift".
 */
function DayScheduleGrid({
  lanes,
  timezone,
  dayKey,
  isToday,
  incomplete,
  onSelect,
}: {
  lanes: ReturnType<typeof staffLanes<CalendarBookingLike>>;
  timezone: string | null;
  dayKey: string;
  isToday: boolean;
  incomplete: boolean;
  onSelect: (booking: CalendarBookingLike) => void;
}) {
  const hours = useMemo(
    () =>
      dayGridHours(
        lanes.flatMap((lane) => lane.rows),
        timezone,
      ),
    [lanes, timezone],
  );
  const now = Date.now();
  const currentHour = isToday ? bookingStartHour(new Date(now).toISOString(), timezone) : null;
  const columns = `88px repeat(${Math.max(lanes.length, 1)}, minmax(240px, 1fr))`;

  if (lanes.length === 0) {
    return (
      <div className="ws-cal__day-grid-wrap">
        {incomplete && <p className="ws-cal__note">This day is incomplete.</p>}
        <p className="ws-cal__empty ws-cal__empty--card">
          {incomplete ? "No bookings were loaded for this day." : "No bookings on this day."}
        </p>
      </div>
    );
  }

  return (
    <div className="ws-cal__day-grid-wrap">
      {incomplete && <p className="ws-cal__note">This day is incomplete.</p>}
      <div
        className="ws-cal__day-grid-scroll"
        tabIndex={0}
        role="region"
        aria-label={`${dayTitle(dayKey)} schedule by professional`}
      >
        <div className="ws-cal__day-grid" style={{ gridTemplateColumns: columns }}>
          <div className="ws-cal__day-grid-head ws-cal__day-grid-tz">
            {timezoneAbbreviation(timezone, dayKey)}
          </div>
          {lanes.map((lane) => {
            const inSession = lane.rows.some((row) => isInSession(row, now, isToday));
            return (
              <div key={lane.staffKey} className="ws-cal__day-grid-head ws-cal__day-grid-staff">
                <div className="ws-cal__day-grid-staff-text">
                  <h3>{lane.staffName}</h3>
                  <p>
                    {lane.rows.length} booking{lane.rows.length === 1 ? "" : "s"}
                  </p>
                </div>
                <span
                  className={`ws-cal__day-grid-dot ${inSession ? "ws-cal__day-grid-dot--live" : ""}`}
                  aria-hidden="true"
                />
              </div>
            );
          })}
          {hours.map((hour, index) => (
            <DayGridRow
              key={hour}
              hour={hour}
              isLast={index === hours.length - 1}
              lanes={lanes}
              timezone={timezone}
              isCurrentHour={hour === currentHour}
              now={now}
              isToday={isToday}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function isInSession(row: CalendarBookingLike, now: number, isToday: boolean): boolean {
  if (!isToday || row.status === "cancelled" || row.status === "no_show") return false;
  const start = Date.parse(row.scheduled_at);
  const duration = row.service?.duration_minutes;
  if (Number.isNaN(start) || typeof duration !== "number" || duration <= 0) return false;
  return start <= now && now < start + duration * 60_000;
}

function DayGridRow({
  hour,
  isLast,
  lanes,
  timezone,
  isCurrentHour,
  now,
  isToday,
  onSelect,
}: {
  hour: number;
  isLast: boolean;
  lanes: ReturnType<typeof staffLanes<CalendarBookingLike>>;
  timezone: string | null;
  isCurrentHour: boolean;
  now: number;
  isToday: boolean;
  onSelect: (booking: CalendarBookingLike) => void;
}) {
  const label = `${String(hour).padStart(2, "0")}:00`;
  return (
    <>
      <div
        className={`ws-cal__day-grid-time ${isCurrentHour ? "ws-cal__day-grid-time--now" : ""} ${isLast ? "ws-cal__day-grid-row--last" : ""}`}
        aria-label={isCurrentHour ? `${label}, current hour` : undefined}
      >
        {label}
      </div>
      {lanes.map((lane) => {
        const rows = lane.rows.filter(
          (row) => bookingStartHour(row.scheduled_at, timezone) === hour,
        );
        return (
          <div
            key={lane.staffKey}
            className={`ws-cal__day-grid-cell ${isLast ? "ws-cal__day-grid-row--last" : ""}`}
          >
            {rows.map((row) => (
              <DayGridBooking
                key={row.id}
                row={row}
                timezone={timezone}
                inSession={isInSession(row, now, isToday)}
                onSelect={onSelect}
              />
            ))}
          </div>
        );
      })}
    </>
  );
}

function DayGridBooking({
  row,
  timezone,
  inSession,
  onSelect,
}: {
  row: CalendarBookingLike;
  timezone: string | null;
  inSession: boolean;
  onSelect: (booking: CalendarBookingLike) => void;
}) {
  const start = formatBookingTime(row.scheduled_at, timezone);
  const end = bookingEndTimeLabel(row, timezone);
  const range = end ? `${start} – ${end}` : start;
  const service = row.service?.name || "Booking";
  const status = statusLabel(row.status);
  // Reference pattern: a non-confirmed block reads "range · status"
  // (Pending deposit / In session); confirmed blocks read range · service.
  const metaDetail = inSession ? "In session" : row.status === "confirmed" ? service : status;
  const tone = inSession
    ? "ws-cal__booking--live"
    : row.status === "pending"
      ? "ws-cal__booking--pending"
      : row.status === "completed"
        ? "ws-cal__booking--completed"
        : row.status === "confirmed"
          ? "ws-cal__booking--confirmed"
          : "ws-cal__booking--muted";
  return (
    <button
      type="button"
      className={`ws-cal__booking ${tone}`}
      onClick={() => onSelect(row)}
      aria-label={`${row.customer_name || "Customer booking"}, ${range}, ${service}, ${
        inSession ? "in session" : status
      }`}
    >
      <span className="ws-cal__booking-top">
        <span className="ws-cal__booking-name">{row.customer_name || "Customer booking"}</span>
        <span className="ws-cal__booking-ref">{shortBookingReference(row.id)}</span>
      </span>
      <span className="ws-cal__booking-meta">
        {range} · {metaDetail}
      </span>
    </button>
  );
}

function TeamBookingTimeline({
  lanes,
  timezone,
  incomplete,
  onSelect,
}: {
  lanes: ReturnType<typeof staffLanes<CalendarBookingLike>>;
  timezone: string | null;
  incomplete: boolean;
  onSelect: (booking: CalendarBookingLike) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    const first = viewport.querySelector<HTMLElement>(".ws-cal__timeline-booking");
    viewport.scrollLeft = first ? Math.max(0, first.offsetLeft - 80) : 0;
  }, [lanes]);
  return (
    <section aria-label="Team booking timeline" className="space-y-3">
      <p className="ws-cal__note">
        Company-local time · Booking activity only. Gaps do not indicate availability.
      </p>
      {incomplete && (
        <p className="ws-cal__note" role="status">
          This day is incomplete.
        </p>
      )}
      {!lanes.length ? (
        <p className="ws-cal__empty">
          {incomplete ? "No bookings were loaded for this day." : "No bookings on this day."}
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Scrollable 24-hour booking timeline"
          className="ws-cal__timeline-scroll"
          ref={scrollRef}
        >
          <div className="ws-cal__timeline">
            <div className="ws-cal__timeline-hours" aria-hidden="true">
              {Array.from({ length: 12 }, (_, index) => (
                <span key={index}>{String(index * 2).padStart(2, "0")}:00</span>
              ))}
            </div>
            {lanes.map((lane) => (
              <section key={lane.staffKey} className="ws-cal__timeline-lane">
                <h3>{lane.staffName}</h3>
                {lane.rows.map((row) => {
                  const time = formatBookingTime(row.scheduled_at, timezone);
                  const [hours, minutes] = time.split(":").map(Number);
                  const start = hours * 60 + minutes;
                  const duration = row.service?.duration_minutes ?? 0;
                  const visibleDuration = Math.max(0, Math.min(duration, 1440 - start));
                  return (
                    <div className="ws-cal__timeline-track" key={row.id}>
                      <button
                        type="button"
                        className={`ws-cal-chip ws-cal__timeline-booking ${statusTone(row.status)}`}
                        style={{
                          insetInlineStart: `${start / 14.4}%`,
                          inlineSize: `${visibleDuration / 14.4}%`,
                          translate: start >= 1380 ? "-50% 0" : undefined,
                        }}
                        aria-label={`${time}, ${row.service?.name || "Booking"}, ${statusLabel(row.status)}`}
                        title={`${time} · ${row.service?.name || "Booking"} · ${statusLabel(row.status)}`}
                        onClick={() => onSelect(row)}
                      >
                        {time}
                      </button>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
