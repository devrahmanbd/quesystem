import { getTodaySchedule, TODAY_SCHEDULE_QUERY_KEY } from "@/lib/today-schedule.functions";
import { useMemo, useState } from "react";
import { AppointmentDetailDrawer, DateNav } from "@/components/decision-deck";
import { scheduleBlockToBookingRow } from "@/components/schedule-block-row";
import { ArrowRight, CalendarDays, Check } from "@/components/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { usePermissions } from "@/hooks/use-permissions";
import {
  hasCapabilityRequirement,
  isCapabilityRequirementDiscoverable,
  routePolicyForPath,
} from "@/lib/capability-registry";
import { AgendaInsights, OwnerPerformance } from "@/components/owner-performance";
import { getOwnerDecisionDeck } from "@/lib/decision-deck.functions";
import {
  formatCompanyDay,
  formatCompanyWhen,
  RUN_SHEET_STATUS_LABELS,
  shortBookingReference,
  type DecisionRunSheetRow,
} from "@/lib/decision-deck";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_DECISION_DECK,
} from "@/lib/local-visual-dashboard-fixture";
import { scheduleFeedFromDeckRows, type ScheduleLane } from "@/lib/today-schedule";
import { getOnboardingReadiness } from "@/lib/companies.functions";
import { setupSteps, shouldShowSetupChecklist } from "@/lib/setup-checklist";
import "./business-home.css";

const destinations = {
  calendar: "/dashboard/calendar",
  bookings: "/dashboard/bookings",
  recovery: "/dashboard/recovery",
  analytics: "/dashboard/analytics",
  payments: "/dashboard/payments",
} as const;

/**
 * Owner Home — Stitch composition (2026-12-13): stat strip, Today's
 * schedule table, Needs attention, Team on shift. Every number and row is
 * the real deck/schedule payload for the viewed company day; Stitch's
 * deposit-hold and check-in states have no backend source, so the strip
 * carries the real equivalents (awaiting confirmation, released slots)
 * instead of inventing payment or arrival state. Business performance
 * reporting stays below the operational composition, unchanged.
 */
export function BusinessHome() {
  const access = usePermissions();
  const queryClient = useQueryClient();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<DecisionRunSheetRow | null>(null);
  const [staffFilter, setStaffFilter] = useState("");
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const getDay = useServerFn(getOwnerDecisionDeck);
  const canOpen = (path: string) => {
    if (isLocalVisualFixture) return true;
    if (access.loading || access.error) return false;
    const policy = routePolicyForPath(path);
    return (
      policy?.kind === "capability" &&
      isCapabilityRequirementDiscoverable(policy.requirement, policy.mode) &&
      (access.isSuperAdmin ||
        hasCapabilityRequirement(access.permissions, policy.requirement, policy.mode))
    );
  };
  const day = useQuery({
    queryKey: ["business-home", "owner-day", selectedDay],
    queryFn: () => getDay({ data: { day: selectedDay ?? undefined } }),
    enabled: !isLocalVisualFixture,
    staleTime: 60_000,
    retry: false,
  });
  const getReadiness = useServerFn(getOnboardingReadiness);
  const readiness = useQuery({
    queryKey: ["business-home", "setup-readiness"],
    queryFn: () => getReadiness(),
    enabled: !isLocalVisualFixture,
    staleTime: 60_000,
    retry: false,
  });
  const setupReadiness = shouldShowSetupChecklist(readiness.data) ? readiness.data : null;
  const deck = isLocalVisualFixture ? LOCAL_VISUAL_DECISION_DECK : day.data;
  const viewedDay = deck?.viewedDay;
  const canViewSchedule = canOpen(destinations.calendar);
  const getSchedule = useServerFn(getTodaySchedule);
  const schedule = useQuery({
    queryKey: [
      TODAY_SCHEDULE_QUERY_KEY,
      "home-rail",
      viewedDay,
      deck?.companyTimezone,
      deck?.isToday,
    ],
    queryFn: () => getSchedule({ data: { day: viewedDay } }),
    enabled: !isLocalVisualFixture && canViewSchedule && Boolean(viewedDay),
    staleTime: 60_000,
    retry: false,
  });
  const fixtureFeed = useMemo(
    () =>
      isLocalVisualFixture
        ? scheduleFeedFromDeckRows(
            {
              companyName: LOCAL_VISUAL_DECISION_DECK.companyName,
              companySlug: LOCAL_VISUAL_DECISION_DECK.companySlug,
              companyTimezone: LOCAL_VISUAL_DECISION_DECK.companyTimezone,
              viewedDay: LOCAL_VISUAL_DECISION_DECK.viewedDay,
              isToday: LOCAL_VISUAL_DECISION_DECK.isToday,
              hasAnyBookings: LOCAL_VISUAL_DECISION_DECK.hasAnyBookings,
              runSheet: LOCAL_VISUAL_DECISION_DECK.runSheet,
              cancelledRows: LOCAL_VISUAL_DECISION_DECK.cancelledRows,
              fetchedAt: LOCAL_VISUAL_DECISION_DECK.fetchedAt,
            },
            Date.now(),
          )
        : null,
    [isLocalVisualFixture],
  );
  const feed = isLocalVisualFixture
    ? fixtureFeed
    : canViewSchedule &&
        !schedule.isError &&
        schedule.data &&
        !schedule.data.partial &&
        schedule.data.viewedDay === viewedDay &&
        schedule.data.companyTimezone === deck?.companyTimezone &&
        schedule.data.isToday === deck?.isToday
      ? schedule.data
      : null;
  const available = Boolean(deck && !day.isError && !deck.primaryFailed);
  const allRows = useMemo(() => (deck && !deck.sheetFailed ? deck.runSheet : []), [deck]);
  const staffNames = useMemo(
    () => [...new Set(allRows.map((row) => row.staffDisplayName).filter(Boolean))] as string[],
    [allRows],
  );
  const rows = staffFilter
    ? allRows.filter((row) => row.staffDisplayName === staffFilter)
    : allRows;
  const agendaReady = Boolean(deck && !deck.sheetFailed && !day.isError);
  const pending = available && deck ? deck.awaitingCount : 0;
  const released = available && deck ? deck.releasedCount : 0;
  const completed = deck?.dayStatusCounts?.completed ?? null;
  const link = (
    path: (typeof destinations)[keyof typeof destinations],
    label: string,
    className = "home-action",
  ) =>
    canOpen(path) && (
      <Link to={path} className={className}>
        {label}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    );
  const attention = [
    {
      show: Boolean(deck?.hasConflict),
      title: "Overlapping bookings",
      detail: "Review confirmed appointments assigned to the same staff member.",
      path: destinations.bookings,
      action: "Review bookings",
    },
    {
      show: pending > 0,
      title: `${pending} awaiting confirmation`,
      detail: "Review pending appointments before their scheduled time.",
      path: destinations.bookings,
      action: "Review bookings",
    },
    {
      show: released > 0,
      title: `${released} released ${released === 1 ? "slot" : "slots"}`,
      detail:
        deck && deck.waitingCount > 0
          ? `${deck.waitingCount} ${deck.waitingCount === 1 ? "customer is" : "customers are"} waiting for a slot like this.`
          : "Check availability before offering a released time.",
      path: destinations.recovery,
      action: "Open recovery",
    },
  ].filter((item) => item.show && canOpen(item.path));

  return (
    <div className="business-home">
      <header className="home-heading">
        <div>
          <h1>Home</h1>
          {deck && (
            <p className="home-date">
              <time dateTime={deck.viewedDay}>
                {formatCompanyDay(deck.companyTimezone, deck.viewedDay)}
              </time>
              {deck.companyName ? ` · ${deck.companyName}` : ""}
              {deck.companyTimezone ? ` · ${deck.companyTimezone}` : ""}
            </p>
          )}
        </div>
        <div className="home-heading-actions">
          {canOpen(destinations.calendar) && (
            <Link
              to={destinations.calendar}
              search={{ tab: "calendar", connected: undefined }}
              className="workspace-button workspace-button--secondary"
            >
              <CalendarDays size={16} aria-hidden="true" /> Open calendar
            </Link>
          )}
          {canOpen(destinations.bookings) && (
            <Link
              to="/dashboard/bookings/new"
              className="workspace-button workspace-button--primary"
            >
              New booking
            </Link>
          )}
        </div>
      </header>

      {setupReadiness && (
        <section className="home-setup" aria-labelledby="home-setup-title">
          <h2 id="home-setup-title">Finish setting up</h2>
          <p>Complete these steps so customers can book you online.</p>
          <ol className="home-setup-list">
            {setupSteps(setupReadiness).map((step, index) => (
              <li key={step.id} className="home-setup-step" data-done={step.done}>
                <span className="home-setup-mark" aria-hidden="true">
                  {step.done ? <Check size={14} /> : index + 1}
                </span>
                <span className="home-setup-copy">
                  <strong>
                    {step.title}
                    {step.done ? " — done" : ""}
                  </strong>
                  <small>{step.detail}</small>
                </span>
                {!step.done && canOpen(step.path) && (
                  <Link to={step.path} className="home-action home-setup-link">
                    {step.action}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </li>
            ))}
          </ol>
          {setupReadiness.isPublished && deck?.companySlug && (
            <p className="home-setup-booking-link">
              Your booking link:{" "}
              <a href={`/u/${deck.companySlug}/book`}>/u/{deck.companySlug}/book</a>
            </p>
          )}
        </section>
      )}

      {available && deck && (
        <dl className="home-stat-strip" aria-label="Today at a glance">
          <div>
            <dt>{deck.isToday ? "Today's bookings" : "Bookings"}</dt>
            <dd>
              <strong>{deck.appointmentsCount} scheduled</strong>
              <span>
                {completed !== null
                  ? `${completed} completed · ${pending} awaiting confirmation`
                  : `${pending} awaiting confirmation`}
              </span>
            </dd>
          </div>
          <div>
            <dt>Awaiting confirmation</dt>
            <dd>
              <strong>{pending} waiting</strong>
              <span>Pending customer confirmation</span>
            </dd>
          </div>
          <div>
            <dt>Released slots</dt>
            <dd>
              <strong>{released} open</strong>
              <span>
                {deck.waitingCount > 0
                  ? `${deck.waitingCount} on the waitlist for this day`
                  : "Available to refill from the waitlist"}
              </span>
            </dd>
          </div>
          <div>
            <dt>Recovery queue</dt>
            <dd>
              <strong>
                {attention.length} {attention.length === 1 ? "item" : "items"}
              </strong>
              <span>
                {deck.hasConflict
                  ? "Includes overlapping bookings"
                  : "Booking decisions for this day"}
              </span>
            </dd>
          </div>
        </dl>
      )}

      <div className="home-overview">
        <div className="home-main-flow">
          <section className="home-panel home-panel--schedule" aria-labelledby="home-schedule">
            <header className="home-schedule-head">
              <div>
                <h2 id="home-schedule" className="home-agenda-heading">
                  {deck?.isToday === false ? "Schedule" : "Today’s schedule"}
                </h2>
                <p className="home-schedule-sub">Chronological arrivals and active sessions</p>
              </div>
              <div className="home-schedule-tools">
                {(deck || selectedDay) && (
                  <DateNav
                    viewedDay={deck?.viewedDay ?? selectedDay ?? ""}
                    isToday={deck?.isToday ?? selectedDay === null}
                    onSelect={(date) => {
                      setSelectedBooking(null);
                      setStaffFilter("");
                      setSelectedDay(date);
                    }}
                  />
                )}
                {staffNames.length > 1 && (
                  <label className="home-staff-filter">
                    <span className="sr-only">Filter schedule by staff</span>
                    <select
                      aria-label="Filter schedule by staff"
                      value={staffFilter}
                      onChange={(event) => setStaffFilter(event.currentTarget.value)}
                    >
                      <option value="">All staff ({staffNames.length})</option>
                      {staffNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {link(destinations.bookings, "View all", "home-action home-view-all")}
              </div>
            </header>
            <div className="home-panel-body">
              {day.isPending && !isLocalVisualFixture && <p role="status">Loading appointments…</p>}
              {!day.isPending && (!deck || deck.sheetFailed || day.isError) && (
                <div role="status">
                  <p>Appointments for this day are unavailable.</p>
                  <button type="button" className="home-action" onClick={() => void day.refetch()}>
                    Retry appointments
                  </button>
                </div>
              )}
              {deck &&
                !deck.sheetFailed &&
                !day.isError &&
                (rows.length ? (
                  <div className="home-schedule-table-wrap">
                    <table className="home-schedule-table">
                      <thead>
                        <tr>
                          <th scope="col">Time</th>
                          <th scope="col">Client</th>
                          <th scope="col">Service</th>
                          <th scope="col">Staff</th>
                          <th scope="col">Status</th>
                          <th scope="col">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => {
                          const start = formatCompanyWhen(
                            row.scheduledAt,
                            deck.companyTimezone,
                          ).time;
                          const end = row.durationMinutes
                            ? formatCompanyWhen(
                                new Date(
                                  Date.parse(row.scheduledAt) + row.durationMinutes * 60_000,
                                ).toISOString(),
                                deck.companyTimezone,
                              ).time
                            : null;
                          return (
                            <tr key={row.id}>
                              <td className="home-schedule-time">
                                <time dateTime={row.scheduledAt}>
                                  {start}
                                  {end ? `–${end}` : ""}
                                </time>
                              </td>
                              <td>
                                <strong>{row.customerName ?? "Customer booking"}</strong>
                                <small className="home-schedule-ref">
                                  {shortBookingReference(row.id)}
                                </small>
                              </td>
                              <td>{row.serviceName ?? "Appointment"}</td>
                              <td>{row.staffDisplayName ?? "Unassigned"}</td>
                              <td>
                                <span className="home-appointment-state" data-state={row.status}>
                                  {RUN_SHEET_STATUS_LABELS[row.status]}
                                </span>
                              </td>
                              <td className="home-schedule-action">
                                {canOpen(destinations.bookings) && (
                                  <button
                                    type="button"
                                    className="home-row-action"
                                    onClick={() => setSelectedBooking(row)}
                                  >
                                    {row.status === "pending" ? "Review" : "Open"}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="home-empty">
                    <h3>
                      {staffFilter
                        ? `No appointments for ${staffFilter} on this day`
                        : deck.isToday
                          ? "No appointments today"
                          : "No appointments on this day"}
                    </h3>
                    <p>
                      {deck.nextConfirmedAt
                        ? `Next confirmed appointment: ${formatCompanyWhen(deck.nextConfirmedAt, deck.companyTimezone).day} at ${formatCompanyWhen(deck.nextConfirmedAt, deck.companyTimezone).time}.`
                        : "Choose another date to see the days ahead."}
                    </p>
                  </div>
                ))}
            </div>
          </section>

          <OwnerPerformance
            canReadWebsite={canOpen(destinations.analytics)}
            canOpenBookings={canOpen(destinations.bookings)}
            canReadRevenue={canOpen(destinations.payments)}
          >
            {agendaReady && (canViewSchedule || deck?.dayStatusCounts) && (
              <details className="home-agenda-context home-disclosure">
                <summary>Staff schedule and booking status</summary>
                <AgendaInsights
                  schedule={feed}
                  loading={schedule.isPending && canViewSchedule && !isLocalVisualFixture}
                  counts={deck?.dayStatusCounts}
                  showSchedule={canViewSchedule}
                  onOpenBooking={
                    canOpen(destinations.bookings)
                      ? (block) => setSelectedBooking(scheduleBlockToBookingRow(block))
                      : undefined
                  }
                />
              </details>
            )}
          </OwnerPerformance>
        </div>

        <aside
          hidden={day.isPending && !isLocalVisualFixture ? true : !agendaReady && !available}
          className="home-context-rail"
          aria-label="Your day at a glance"
        >
          <div className="home-context-inner">
            <h2 className="home-context-title">Your day at a glance</h2>
            <section
              className="home-panel home-panel--decisions"
              data-attention={available && attention.length > 0 ? "needed" : undefined}
              aria-labelledby="home-decisions"
            >
              <header className="home-section-heading">
                <h3 id="home-decisions">Needs attention</h3>
                {available && (
                  <span className="home-attention-count">
                    {attention.length} {attention.length === 1 ? "item" : "items"}
                  </span>
                )}
              </header>

              {agendaReady && !available && (
                <div className="home-panel-body" role="status">
                  <p>Booking decisions are temporarily unavailable.</p>
                  <button className="home-action" type="button" onClick={() => void day.refetch()}>
                    Try again
                  </button>
                </div>
              )}
              {available && (
                <>
                  {attention.length ? (
                    <ul className="home-decision-list">
                      {attention.map((item) => (
                        <li key={item.title}>
                          <div>
                            <h3>{item.title}</h3>
                            <p>{item.detail}</p>
                          </div>
                          {link(item.path, item.action, "home-action home-attention-action")}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="home-clear">
                      <span className="home-clear-mark" aria-hidden="true">
                        <Check size={18} />
                      </span>
                      <p>
                        {deck?.partial
                          ? "No attention items found in the bookings checked."
                          : "No booking decisions need attention for this day."}
                      </p>
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="home-panel home-panel--team" aria-labelledby="home-team">
              <header className="home-section-heading">
                <h3 id="home-team">Team on shift</h3>
                {canOpen("/dashboard/availability") && (
                  <Link to="/dashboard/availability" className="home-action home-rail-link">
                    Availability
                  </Link>
                )}
              </header>
              {canViewSchedule && schedule.isPending && !isLocalVisualFixture ? (
                <p role="status">Loading the team schedule…</p>
              ) : !feed ? (
                <div className="home-team-empty" role="status">
                  <p>
                    {canViewSchedule
                      ? "The team schedule is temporarily unavailable."
                      : "The team schedule is unavailable for this account."}
                  </p>
                  {canViewSchedule && (
                    <button
                      type="button"
                      className="home-action"
                      onClick={() => void schedule.refetch()}
                    >
                      Try again
                    </button>
                  )}
                </div>
              ) : feed.lanes.length === 0 ? (
                <p className="home-team-empty">
                  No team members are scheduled for this day. Add team members and their working
                  hours to see who is on shift.
                </p>
              ) : (
                <ul className="home-team-list">
                  {feed.lanes.map((lane) => (
                    <TeamOnShiftRow
                      key={lane.staffId}
                      lane={lane}
                      isToday={feed.isToday}
                      nowIso={feed.nowIso}
                      timezone={feed.companyTimezone}
                    />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </aside>
      </div>
      {selectedBooking && canOpen(destinations.bookings) && (
        <AppointmentDetailDrawer
          row={selectedBooking}
          canCancel={access.has("bookings.cancel")}
          canTransition={access.has("bookings.edit")}
          permissionsLoaded={!access.loading && !access.error}
          isLocalVisualFixture={isLocalVisualFixture}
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

function minutesLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/**
 * One Team-on-shift row, derived only from the lane's real working
 * windows and booking blocks: in session when a confirmed block covers
 * now, available when a free interval covers now, otherwise the next
 * booking or the shift window. Nothing is inferred beyond the feed.
 */
function TeamOnShiftRow({
  lane,
  isToday,
  nowIso,
  timezone,
}: {
  lane: ScheduleLane;
  isToday: boolean;
  nowIso: string;
  timezone: string | null;
}) {
  // Block minutes are company-local; "now" must be read on the same clock.
  const nowParts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone ?? undefined,
  }).formatToParts(new Date(nowIso));
  const nowHour = Number(nowParts.find((part) => part.type === "hour")?.value ?? 0);
  const nowMinute = Number(nowParts.find((part) => part.type === "minute")?.value ?? 0);
  const nowMinutes = nowHour * 60 + nowMinute;
  const activeBlocks = lane.blocks.filter(
    (block) => block.status === "confirmed" || block.status === "pending",
  );
  const inSession = isToday
    ? activeBlocks.find(
        (block) => block.startMinutes <= nowMinutes && nowMinutes < block.endMinutes,
      )
    : undefined;
  const nextBlock = isToday
    ? activeBlocks
        .filter((block) => block.startMinutes > nowMinutes)
        .sort((a, b) => a.startMinutes - b.startMinutes)[0]
    : activeBlocks[0];
  const freeNow =
    isToday &&
    lane.freeIntervals.some(
      (interval) => interval.startMinutes <= nowMinutes && nowMinutes < interval.endMinutes,
    );
  const window = lane.workingWindows[0];
  const state = inSession
    ? "In session"
    : freeNow
      ? "Available"
      : nextBlock
        ? `Next ${minutesLabel(nextBlock.startMinutes)}`
        : window
          ? "No more bookings"
          : "No bookings";
  const detail = window
    ? `${minutesLabel(window.startMinutes)} – ${minutesLabel(window.endMinutes)} · ${activeBlocks.length} ${activeBlocks.length === 1 ? "booking" : "bookings"}`
    : `${activeBlocks.length} ${activeBlocks.length === 1 ? "booking" : "bookings"}`;
  return (
    <li className="home-team-row">
      <span className="home-team-avatar" aria-hidden="true">
        {lane.staffDisplayName
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase()}
      </span>
      <span className="home-team-identity">
        <strong>{lane.staffDisplayName}</strong>
        <small>{detail}</small>
      </span>
      <span
        className="home-team-state"
        data-state={inSession ? "in-session" : freeNow ? "available" : "scheduled"}
      >
        {state}
      </span>
    </li>
  );
}
