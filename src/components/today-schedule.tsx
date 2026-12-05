/**
 * QUE Step 3 — Today schedule + Workline (owner and staff share this UI).
 *
 * The schedule is a real time-based view: a company-local time axis,
 * staff lanes, time-scaled appointment blocks, free capacity from the
 * availability authority, non-bookable gaps, closed bands, time-off spans,
 * released slots, and a current-time indicator. The Workline beside it is
 * In progress / Coming up / Needs attention — connected events derived
 * from the same rows the schedule renders, each opening the appointment
 * detail drawer. A booking appears in exactly one Workline section, and
 * empty sections are omitted entirely.
 *
 * The component renders data only. It never invents a slot, a state, or a
 * count: empty lanes, unknown capacity, and failed loads all have their
 * own honest surfaces. Times render in JetBrains Mono; state is never
 * colour alone — every block and event carries a text label. Available
 * time is quiet inventory, not a coloured wash: open intervals carry no
 * border and no background until hovered or focused, when they offer the
 * booking action.
 *
 * @module src/components/today-schedule
 */

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { CircleAlert, RefreshCw } from "@/components/icons";
import {
  RUN_SHEET_STATUS_LABELS,
  businessTimezoneSentence,
  companyLocalDateString,
  formatCompanyDay,
} from "@/lib/decision-deck";
import {
  SCHEDULE_HOUR_PX,
  companyMinutesToIso,
  layoutInRange,
  layoutOverlappingColumns,
  minutesInTimezone,
  minutesToClock,
  subtractWindows,
  type OverlapColumnLayout,
  type ScheduleBlock,
  type ScheduleFeed,
  type ScheduleLane,
  type WorklineEvent,
} from "@/lib/today-schedule";

export const SCHEDULE_BLOCK_STATUS_LABELS = RUN_SHEET_STATUS_LABELS;

function laneCapacityNote(lane: ScheduleLane): string | null {
  switch (lane.capacityState) {
    case "available":
      return null;
    case "none-configured":
      return "No working hours set for this day";
    case "past-day":
      return "This day is over — capacity no longer applies";
    case "partial":
      return "Capacity partly unavailable — some services could not be checked";
  }
}

function useNowMinutes(timezone: string | null, enabled: boolean): number | null {
  const [nowMinutes, setNowMinutes] = useState<number | null>(() =>
    enabled ? minutesInTimezone(new Date().toISOString(), timezone ?? "UTC") : null,
  );
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      setNowMinutes(minutesInTimezone(new Date().toISOString(), timezone ?? "UTC"));
    };
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, timezone]);
  return nowMinutes;
}

function blockAriaLabel(block: ScheduleBlock, showCustomerNames: boolean): string {
  const when = `${minutesToClock(block.startMinutes)} to ${minutesToClock(block.endMinutes)}`;
  if (block.releasedGroup) {
    return `Released slot, ${block.serviceName ?? "Appointment"}, ${when}, ${block.releasedGroup.count} cancellations`;
  }
  const who = showCustomerNames ? block.customerName || "Customer booking" : "Customer booking";
  const status = RUN_SHEET_STATUS_LABELS[block.status] ?? block.status;
  return `${who}, ${block.serviceName ?? "Appointment"}, ${when}, ${status}${block.isConflict ? ", overlapping" : ""}${block.isReleased ? ", released slot" : ""}`;
}

/**
 * One appointment block. The internal hierarchy is fixed at every height:
 * time, name, one status line — the status line ALWAYS renders, including
 * on 30-minute blocks. The compact treatment tightens padding and keeps
 * the name to one line; it never hides the only status text (the old
 * compact rule did exactly that, so a 30-minute released block showed no
 * status at all). A grouped released slot names the slot, not one
 * customer, and states how many cancellations released it.
 */
function ScheduleBlockButton({
  block,
  rangeStart,
  rangeEnd,
  showCustomerNames,
  overlap,
  onSelect,
}: {
  block: ScheduleBlock;
  rangeStart: number;
  rangeEnd: number;
  showCustomerNames: boolean;
  /** Side-by-side column inside the block's overlap cluster (D6). */
  overlap: OverlapColumnLayout | undefined;
  onSelect: (block: ScheduleBlock) => void;
}) {
  const { topPct, heightPct } = layoutInRange(
    block.startMinutes,
    block.endMinutes,
    rangeStart,
    rangeEnd,
  );
  const statusLabel = RUN_SHEET_STATUS_LABELS[block.status] ?? block.status;
  const compact = block.endMinutes - block.startMinutes < 30;
  const isGroup = block.releasedGroup !== null && block.releasedGroup !== undefined;
  const groupCount = block.releasedGroup?.count ?? 0;
  const className = [
    "today-schedule__block",
    `today-schedule__block--${block.status}`,
    block.isConflict ? "today-schedule__block--conflict" : "",
    block.isPast ? "today-schedule__block--past" : "",
    block.isReleased ? "today-schedule__block--released" : "",
    isGroup ? "today-schedule__block--released-group" : "",
    compact ? "today-schedule__block--compact" : "",
    block.endMinutes - block.startMinutes === 30 ? "today-schedule__block--half-hour" : "",
  ]
    .filter(Boolean)
    .join(" ");
  // Overlapping blocks share the lane side by side instead of stacking
  // pixel-exactly: each keeps its own clickable strip (D6). A lone block
  // keeps the stylesheet's full-width placement.
  const style: CSSProperties =
    overlap && overlap.columns > 1
      ? {
          top: `${topPct}%`,
          height: `${heightPct}%`,
          left: `calc(${(overlap.column / overlap.columns) * 100}% + 0.125rem)`,
          width: `calc(${100 / overlap.columns}% - 0.25rem)`,
          right: "auto",
        }
      : { top: `${topPct}%`, height: `${heightPct}%` };
  const name = isGroup
    ? "Released slot"
    : showCustomerNames
      ? block.customerName || "Customer booking"
      : "Customer booking";
  const visibleStatus = block.isConflict
    ? "Overlap"
    : block.isReleased || isGroup
      ? "Released"
      : statusLabel;
  const detail = isGroup
    ? `${groupCount} cancellations · ${block.serviceName ?? "Appointment"}`
    : [block.serviceName, block.isReleased && block.waitlistEligible ? "Waitlist waiting" : null]
        .filter(Boolean)
        .join(" · ");
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={() => onSelect(block)}
      aria-label={blockAriaLabel(block, showCustomerNames)}
    >
      <span className="today-schedule__block-name">{name}</span>
      <span className="today-schedule__block-status">
        <span className="today-schedule__block-state">{visibleStatus}</span>
        {detail && <span className="today-schedule__block-meta">{detail}</span>}
        <span className="today-schedule__block-time">{minutesToClock(block.startMinutes)}</span>
      </span>
    </button>
  );
}

function LaneColumn({
  lane,
  rangeStart,
  rangeEnd,
  totalHeightPx,
  showCustomerNames,
  viewedDay,
  companySlug,
  timezone,
  nowMinutes,
  onSelectBlock,
}: {
  lane: ScheduleLane;
  rangeStart: number;
  rangeEnd: number;
  totalHeightPx: number;
  showCustomerNames: boolean;
  viewedDay: string;
  companySlug: string | null;
  timezone: string | null;
  nowMinutes: number | null;
  onSelectBlock: (block: ScheduleBlock) => void;
}) {
  const closedSegments = subtractWindows(
    [{ startMinutes: rangeStart, endMinutes: rangeEnd }],
    lane.workingWindows,
    0,
  );
  const bookedWindows = lane.blocks.map((block) => ({
    startMinutes: block.startMinutes,
    endMinutes: block.endMinutes,
  }));
  const showGaps = lane.capacityState === "available" || lane.capacityState === "partial";
  const gaps = showGaps
    ? subtractWindows(lane.workingWindows, [...lane.freeIntervals, ...bookedWindows])
    : [];
  const capacityNote = laneCapacityNote(lane);
  const futureFree = lane.freeIntervals.filter((interval) => {
    if (nowMinutes === null) return true;
    return interval.endMinutes > nowMinutes;
  });
  const hourLines = useMemo(() => {
    const lines: number[] = [];
    const firstHour = Math.ceil(rangeStart / 60);
    for (let hour = firstHour; hour * 60 <= rangeEnd; hour += 1) {
      lines.push(hour * 60);
    }
    return lines;
  }, [rangeStart, rangeEnd]);
  // Side-by-side columns for blocks sharing a time in this lane (D6).
  const overlapLayout = useMemo(() => layoutOverlappingColumns(lane.blocks), [lane.blocks]);

  return (
    <div className="today-schedule__lane-wrap">
      <div className="today-schedule__lane-head-inline">
        <strong>{lane.staffDisplayName}</strong>
        {capacityNote && <span> · {capacityNote}</span>}
      </div>
      <div
        className="today-schedule__lane"
        style={{ height: `${totalHeightPx}px` }}
        aria-label={lane.staffDisplayName}
      >
        {hourLines.map((minutes) => {
          const { topPct } = layoutInRange(minutes, minutes, rangeStart, rangeEnd);
          return (
            <div
              key={`line-${minutes}`}
              className="today-schedule__gridline"
              style={{ top: `${topPct}%` }}
              aria-hidden="true"
            />
          );
        })}
        {lane.closedByOverride && (
          <div
            className="today-schedule__band today-schedule__band--closed"
            style={{ top: "0%", height: "100%" }}
          >
            <span>Closed today</span>
          </div>
        )}
        {!lane.closedByOverride &&
          closedSegments.map((segment, index) => {
            const { topPct, heightPct } = layoutInRange(
              segment.startMinutes,
              segment.endMinutes,
              rangeStart,
              rangeEnd,
            );
            return (
              <div
                key={`closed-${index}`}
                className="today-schedule__band today-schedule__band--closed"
                style={{ top: `${topPct}%`, height: `${heightPct}%` }}
                aria-hidden="true"
              >
                {segment.endMinutes - segment.startMinutes >= 60 && <span>Closed</span>}
              </div>
            );
          })}
        {lane.timeOffSpans.map((span, index) => {
          const { topPct, heightPct } = layoutInRange(
            span.startMinutes,
            span.endMinutes,
            rangeStart,
            rangeEnd,
          );
          return (
            <div
              key={`off-${index}`}
              className="today-schedule__band today-schedule__band--timeoff"
              style={{ top: `${topPct}%`, height: `${heightPct}%` }}
            >
              <span>Time off</span>
            </div>
          );
        })}
        {gaps.map((gap, index) => {
          const { topPct, heightPct } = layoutInRange(
            gap.startMinutes,
            gap.endMinutes,
            rangeStart,
            rangeEnd,
          );
          return (
            <div
              key={`gap-${index}`}
              className="today-schedule__band today-schedule__band--unavailable"
              style={{ top: `${topPct}%`, height: `${heightPct}%` }}
              aria-hidden="true"
            >
              {gap.endMinutes - gap.startMinutes >= 30 && <span>Not bookable</span>}
            </div>
          );
        })}
        {futureFree.map((interval, index) => {
          const { topPct, heightPct } = layoutInRange(
            interval.startMinutes,
            interval.endMinutes,
            rangeStart,
            rangeEnd,
          );
          const slotIso = companyMinutesToIso(viewedDay, interval.startMinutes, timezone);
          // Keep the label inside the actual interval. Smaller openings still
          // expose their exact times through the accessible booking link.
          const tallEnough = interval.endMinutes - interval.startMinutes >= 15;
          const bookHref =
            companySlug && slotIso
              ? `/u/${companySlug}/book?staff=${lane.staffId}&date=${viewedDay}&slot=${encodeURIComponent(slotIso)}`
              : null;
          const inner = (
            <>
              {tallEnough && (
                <span className="today-schedule__free-label">
                  Available{" "}
                  <span className="today-schedule__mono">
                    {minutesToClock(interval.startMinutes)}–{minutesToClock(interval.endMinutes)}
                  </span>
                </span>
              )}
            </>
          );
          return bookHref ? (
            <a
              key={`free-${index}`}
              href={bookHref}
              className="today-schedule__free"
              style={{ top: `${topPct}%`, height: `${heightPct}%` }}
              aria-label={`Open ${minutesToClock(interval.startMinutes)} to ${minutesToClock(interval.endMinutes)} with ${lane.staffDisplayName} — book this time`}
            >
              {inner}
            </a>
          ) : (
            <div
              key={`free-${index}`}
              className="today-schedule__free"
              style={{ top: `${topPct}%`, height: `${heightPct}%` }}
              aria-label={`Open ${minutesToClock(interval.startMinutes)} to ${minutesToClock(interval.endMinutes)}`}
            >
              {inner}
            </div>
          );
        })}
        {lane.blocks.map((block) => (
          <ScheduleBlockButton
            key={block.id}
            block={block}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            showCustomerNames={showCustomerNames}
            overlap={overlapLayout.get(block.id)}
            onSelect={onSelectBlock}
          />
        ))}
      </div>
    </div>
  );
}

function ScheduleSkeleton() {
  return (
    <section
      className="today-schedule today-schedule--loading"
      aria-busy="true"
      aria-label="Loading schedule"
    >
      <div className="workspace-skeleton h-5 w-56" />
      <div className="today-schedule__body mt-4">
        <div className="workspace-skeleton w-full min-h-96 rounded-2xl" />
      </div>
    </section>
  );
}

function ScheduleErrorSurface({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="today-schedule today-schedule--error" role="alert">
      <div className="workspace-deck workspace-deck--error">
        <CircleAlert size={18} strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[var(--que-ink)]">Couldn't load the schedule</p>
          <p className="text-sm text-[var(--que-ink-muted)]">
            The day's appointments could not be read. Nothing is shown as empty — try again.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="workspace-button workspace-button--secondary whitespace-nowrap"
        >
          <RefreshCw size={15} strokeWidth={1.9} aria-hidden="true" />
          Try again
        </button>
      </div>
    </section>
  );
}

/**
 * Empty-day context (D4): the next upcoming booking and the next working
 * day, both from the feed — never invented. The feed's next upcoming
 * booking (pending or confirmed) is preferred; the deck's confirmed-only
 * value is the fallback when the feed has none. No working hours are
 * claimed for this day: the empty branch only renders when no lane
 * exists, and a lane exists for every staff member with working windows,
 * bookings, or slots that day.
 */
function EmptyDayContext({
  feed,
  showCustomerNames,
  nextConfirmedAt,
}: {
  feed: ScheduleFeed;
  showCustomerNames: boolean;
  nextConfirmedAt: string | null;
}) {
  const upcoming = feed.nextUpcoming;
  const workingDay = feed.nextWorkingDay;
  if (!upcoming && !nextConfirmedAt && !workingDay) return null;
  return (
    <>
      <p>No working hours are scheduled for this day.</p>
      {upcoming ? (
        <p>
          Next booking:{" "}
          {showCustomerNames ? upcoming.customerName || "Customer booking" : "Customer booking"}
          {upcoming.serviceName ? ` · ${upcoming.serviceName}` : ""}
          {upcoming.staffDisplayName ? ` with ${upcoming.staffDisplayName}` : ""} ·{" "}
          {formatCompanyDay(
            feed.companyTimezone,
            companyLocalDateString(feed.companyTimezone, new Date(upcoming.scheduledAt)),
          )}{" "}
          at{" "}
          <span className="today-schedule__mono">
            {minutesToClock(
              minutesInTimezone(upcoming.scheduledAt, feed.companyTimezone ?? "UTC") ?? 0,
            )}
          </span>
          {upcoming.status === "pending" ? ". It still needs confirmation." : "."}
        </p>
      ) : (
        nextConfirmedAt && (
          <p>
            Next confirmed booking:{" "}
            {formatCompanyDay(
              feed.companyTimezone,
              companyLocalDateString(feed.companyTimezone, new Date(nextConfirmedAt)),
            )}{" "}
            at{" "}
            <span className="today-schedule__mono">
              {minutesToClock(
                minutesInTimezone(nextConfirmedAt, feed.companyTimezone ?? "UTC") ?? 0,
              )}
            </span>
          </p>
        )
      )}
      {workingDay && (
        <p>
          Next working day: {formatCompanyDay(feed.companyTimezone, workingDay.date)} —{" "}
          {workingDay.staff
            .map(
              (member) =>
                `${member.staffDisplayName} ${minutesToClock(member.startMinutes)}–${minutesToClock(member.endMinutes)}`,
            )
            .join(" · ")}
        </p>
      )}
    </>
  );
}

export function TodaySchedule({
  feed,
  isLoading,
  error,
  onSelectBlock,
  onRetry,
  companySlug,
  showCustomerNames,
  nextConfirmedAt,
}: {
  feed: ScheduleFeed | null | undefined;
  isLoading: boolean;
  error: unknown;
  onSelectBlock: (block: ScheduleBlock) => void;
  onRetry: () => void;
  companySlug: string | null;
  showCustomerNames: boolean;
  nextConfirmedAt: string | null;
}) {
  const nowMinutes = useNowMinutes(feed?.companyTimezone ?? null, feed?.isToday ?? false);
  const rangeStart = feed?.rangeStartMinutes ?? 9 * 60;
  const rangeEnd = feed?.rangeEndMinutes ?? 17 * 60;
  const totalHeightPx = Math.max(240, ((rangeEnd - rangeStart) * SCHEDULE_HOUR_PX) / 60);
  const hourLabels = useMemo(() => {
    const labels: number[] = [];
    const firstHour = Math.ceil(rangeStart / 60);
    for (let hour = firstHour; hour * 60 <= rangeEnd; hour += 1) {
      labels.push(hour * 60);
    }
    return labels;
  }, [rangeStart, rangeEnd]);
  const [staffFocus, setStaffFocus] = useState("");
  const focus = feed?.lanes.find((lane) => lane.staffId === staffFocus);
  const lanes = focus ? [focus] : (feed?.lanes ?? []);
  const multiLane = lanes.length > 1;

  if (isLoading) return <ScheduleSkeleton />;
  if (error || !feed || feed.sheetFailed) {
    return <ScheduleErrorSurface onRetry={onRetry} />;
  }

  const hasBlocks = feed.lanes.some((lane) => lane.blocks.length > 0);
  if (feed.lanes.length === 0 && !hasBlocks) {
    return (
      <section className="today-schedule today-schedule--empty" aria-label="Schedule">
        <div className="workspace-schedule__empty">
          <h2>{feed.hasAnyBookings ? "No work scheduled yet" : "No bookings yet"}</h2>
          <p>
            {feed.hasAnyBookings
              ? "The day is open. New bookings will appear here on the time they are made for."
              : "Set up services, working hours, and your team to start taking bookings."}
          </p>
          {feed.hasAnyBookings && (
            <EmptyDayContext
              feed={feed}
              showCustomerNames={showCustomerNames}
              nextConfirmedAt={nextConfirmedAt}
            />
          )}
          {!feed.hasAnyBookings && (
            <Link to="/dashboard/onboarding" className="workspace-button workspace-button--primary">
              Set up your workspace
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="today-schedule" aria-label="Schedule">
      <div className="daybook-tools">
        <h2 className="today-schedule__heading">Schedule</h2>
        {feed.lanes.length > 1 && (
          <select
            aria-label="Staff shown in schedule"
            value={focus?.staffId ?? ""}
            onChange={(event) => setStaffFocus(event.target.value)}
          >
            <option value="">All staff</option>
            {feed.lanes.map((lane) => (
              <option key={lane.staffId} value={lane.staffId}>
                {lane.staffDisplayName}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="today-schedule__caption">
        {businessTimezoneSentence(feed.companyTimezone) ??
          "All times are shown in the business's local time."}
        {feed.capacityPartial ? " Some capacity could not be checked." : ""}
        {feed.isPastDay ? " This day has passed — open times no longer apply." : ""}
        {!multiLane && feed.lanes.length === 1 && laneCapacityNote(feed.lanes[0])
          ? ` ${laneCapacityNote(feed.lanes[0] as ScheduleLane)}`
          : ""}
      </p>
      <div
        className="today-schedule__grid"
        style={{ "--today-staff-count": lanes.length } as CSSProperties}
        tabIndex={multiLane ? 0 : undefined}
        role={multiLane ? "region" : undefined}
        aria-label={multiLane ? "Staff schedule, scroll sideways for more staff" : undefined}
      >
        {lanes.length > 0 && (
          <div className="today-schedule__lane-heads" role="row">
            <span className="today-schedule__corner" aria-hidden="true">
              Time
            </span>
            {lanes.map((lane) => (
              <div key={lane.staffId} className="today-schedule__lane-head" role="columnheader">
                <strong>{lane.staffDisplayName}</strong>
                <small>
                  {lane.blocks.length}{" "}
                  {lane.blocks.length === 1 ? "schedule entry" : "schedule entries"}
                </small>
                {lane.closedByOverride && <span> · Closed today</span>}
                {laneCapacityNote(lane) && <span> · {laneCapacityNote(lane)}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="today-schedule__body">
          <div
            className="today-schedule__axis"
            style={{ height: `${totalHeightPx}px` }}
            aria-hidden="true"
          >
            {hourLabels.map((minutes) => {
              const { topPct } = layoutInRange(minutes, minutes, rangeStart, rangeEnd);
              return (
                <span
                  key={minutes}
                  className="today-schedule__axis-label"
                  style={{ top: `${topPct}%` }}
                >
                  {minutesToClock(minutes)}
                </span>
              );
            })}
          </div>
          <div
            className={`today-schedule__lanes${multiLane ? " today-schedule__lanes--multi" : ""}`}
          >
            {lanes.map((lane) => (
              <LaneColumn
                key={lane.staffId}
                lane={lane}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                totalHeightPx={totalHeightPx}
                showCustomerNames={showCustomerNames}
                viewedDay={feed.viewedDay}
                companySlug={companySlug ?? feed.companySlug}
                timezone={feed.companyTimezone}
                nowMinutes={nowMinutes}
                onSelectBlock={onSelectBlock}
              />
            ))}
          </div>
          {feed.isToday &&
            nowMinutes !== null &&
            nowMinutes >= rangeStart &&
            nowMinutes <= rangeEnd && (
              <div
                className="today-schedule__now"
                style={{
                  top: `${layoutInRange(nowMinutes, nowMinutes, rangeStart, rangeEnd).topPct}%`,
                }}
                aria-label={`Now, ${minutesToClock(nowMinutes)}`}
              >
                <span className="today-schedule__now-label">
                  Now · {minutesToClock(nowMinutes)}
                </span>
              </div>
            )}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Workline — In progress / Coming up / Needs attention, from the same rows
// as the schedule. Natural labels, no monitoring-dashboard chrome: a
// section renders only when it has work — never an empty section with a
// zero count and a generic sentence. When nothing at all needs doing,
// one quiet line says so.
// ---------------------------------------------------------------------------

const WORKLINE_SECTIONS: {
  key: WorklineEvent["section"];
  heading: string;
}[] = [
  { key: "at-risk", heading: "Needs attention" },
  { key: "now", heading: "In progress" },
  { key: "next", heading: "Coming up" },
];

export function worklineBrief(events: WorklineEvent[]) {
  const attention = events.filter((event) => event.section === "at-risk").length;
  if (attention) return `${attention} need${attention === 1 ? "s" : ""} attention`;
  const active = events.filter((event) => event.section === "now").length;
  if (active) return `${active} in progress`;
  return events.length ? `${events.length} coming up` : "All clear";
}

export function Workline({
  events,
  onSelectBooking,
}: {
  events: WorklineEvent[];
  onSelectBooking: (bookingId: string) => void;
}) {
  if (events.length === 0) {
    return (
      <section
        id="today-workline"
        className="today-workline"
        aria-labelledby="today-workline-heading"
      >
        <h2 id="today-workline-heading" className="today-workline__heading">
          Workline
        </h2>
        <p className="today-workline__empty">Nothing needs attention right now.</p>
      </section>
    );
  }
  return (
    <section
      id="today-workline"
      className="today-workline"
      aria-labelledby="today-workline-heading"
    >
      <h2 id="today-workline-heading" className="today-workline__heading">
        Workline
      </h2>
      {WORKLINE_SECTIONS.map((section) => {
        const items = events.filter((event) => event.section === section.key);
        if (items.length === 0) return null;
        return (
          <div key={section.key} className="today-workline__section">
            <h3 className="today-workline__group-heading">{section.heading}</h3>
            <ul className="today-workline__list">
              {items.map((event) => {
                const body = (
                  <>
                    {event.timeLabel && (
                      <span className="today-workline__time">{event.timeLabel}</span>
                    )}
                    <span className="today-workline__title">{event.title}</span>
                    <span className="today-workline__detail">{event.detail}</span>
                  </>
                );
                return (
                  <li key={event.id} className="today-workline__item">
                    {event.bookingId ? (
                      <button
                        type="button"
                        className={`today-workline__event today-workline__event--${event.severity}`}
                        onClick={() => onSelectBooking(event.bookingId as string)}
                        aria-label={`${event.title}. ${event.detail}`}
                      >
                        {body}
                      </button>
                    ) : (
                      <div
                        className={`today-workline__event today-workline__event--${event.severity}`}
                      >
                        {body}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
