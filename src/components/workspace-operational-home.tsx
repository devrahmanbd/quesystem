import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  ListTodo,
  ExternalLink,
  ListChecks,
  UsersRound,
} from "./icons";
import { ExceptionBlock } from "@/components/workspace-exception";
type Booking = {
  id: string;
  customer_name: string | null;
  scheduled_at: string;
  status: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
  service?: { name?: string | null; duration_minutes?: number | null } | null;
  staff?: { display_name?: string | null } | null;
};

type OwnerPulse = {
  company: { id: string; name: string; slug: string; tagline: string | null };
  nextBookings: Booking[];
  pendingBookings: Pick<Booking, "id" | "customer_name" | "scheduled_at" | "status">[];
  activeUpcomingCount: number;
  pendingBookingCount: number;
  /** True when a secondary query only partially recovered after retries. */
  partial?: boolean;
};

type StaffPulse = {
  staff: {
    id: string;
    display_name: string;
    title: string | null;
    company?: { id?: string; name?: string | null; slug?: string | null } | null;
  };
  nextBookings: Booking[];
  queueCount: number;
  /** True when a secondary query only partially recovered after retries. */
  partial?: boolean;
};

/**
 * Quiet partial-data banner. Renders inside the dashed approximation frame
 * defined by the Phase 1.2 workspace tokens so an operator can see that part
 * of the surface is approximated while the schedule above stays usable.
 */
function PartialBanner() {
  return (
    <p
      className="workspace-surface--partial mb-4 flex items-center gap-2 text-xs font-medium text-[var(--que-ink-muted)]"
      role="status"
    >
      <CircleAlert size={14} strokeWidth={2} aria-hidden="true" />
      Some counts on this page are approximated because part of the data service is loading slowly.
      The schedule shown above is current.
    </p>
  );
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

/**
 * Phase 1.3: overdue detection for the attention panel. A pending booking
 * whose scheduled window has passed is no longer just "needs confirmation" —
 * it is an amber risk that tightens with every passing minute. This is the
 * one place where the home surface escalates from a neutral list row to a
 * signal block, and the escalation stays conservative (overdue only) so the
 * panel never becomes an alarm feed.
 */
function isOverdue(scheduledAt: string): boolean {
  const scheduled = Date.parse(scheduledAt);
  if (Number.isNaN(scheduled)) return false;
  // A 30-minute grace period avoids flickering a risk banner the moment a
  // booking's window closes during a normal refresh cycle.
  return scheduled + 30 * 60_000 < Date.now();
}
const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function formatWhen(value: string) {
  const date = new Date(value);
  return {
    day: dateFormatter.format(date),
    time: timeFormatter.format(date),
  };
}

function BookingStatus({ status }: { status: Booking["status"] }) {
  const label =
    status === "confirmed"
      ? "Confirmed"
      : status === "pending"
        ? "Needs confirmation"
        : status.replace("_", " ");
  const className =
    status === "pending"
      ? "workspace-status workspace-status--warning"
      : "workspace-status workspace-status--info";
  return <span className={className}>{label}</span>;
}

function ScheduleRow({ booking, showStaff = false }: { booking: Booking; showStaff?: boolean }) {
  const when = formatWhen(booking.scheduled_at);
  return (
    <li className="workspace-schedule-row">
      <div className="workspace-schedule-row__time">
        <time dateTime={booking.scheduled_at}>{when.time}</time>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-[var(--que-ink)]">
          {booking.customer_name || "Customer booking"}
        </p>
        <p className="mt-0.5 truncate text-sm text-[var(--que-ink-muted)]">
          {booking.service?.name || "Booking"}
          {booking.service?.duration_minutes ? ` · ${booking.service.duration_minutes} min` : ""}
          {showStaff && booking.staff?.display_name ? ` · ${booking.staff.display_name}` : ""}
        </p>
      </div>
      <BookingStatus status={booking.status} />
    </li>
  );
}

function PulseMetric({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: typeof CalendarDays;
  label: string;
  value: string | number;
  tone?: "default" | "attention" | "clear";
}) {
  return (
    <div className={`workspace-pulse-metric workspace-pulse-metric--${tone}`}>
      <span className="workspace-pulse-metric__icon" aria-hidden="true">
        <Icon size={16} strokeWidth={1.9} />
      </span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function EmptySchedule({ staff = false }: { staff?: boolean }) {
  return (
    <div className="workspace-empty-state">
      <span className="workspace-empty-state__icon" aria-hidden="true">
        <CalendarDays size={20} strokeWidth={1.8} />
      </span>
      <div>
        <p className="font-semibold text-[var(--que-ink)]">
          {staff ? "Your queue is clear" : "No upcoming appointments"}
        </p>
        <p>
          {staff
            ? "New assigned work will appear here as it is scheduled."
            : "Your next confirmed and pending appointments will appear here."}
        </p>
      </div>
    </div>
  );
}

export function OwnerWorkspaceHome({ pulse }: { pulse: OwnerPulse }) {
  const next = pulse.nextBookings[0];
  const today = dateFormatter.format(new Date());

  return (
    <div className="workspace-home">
      {pulse.partial && <PartialBanner />}
      <header className="workspace-home__heading">
        <div>
          <p className="workspace-eyebrow">Business pulse</p>
          <h1 className="workspace-display">Good morning, {pulse.company.name}</h1>
          <p>{today}. Here is the work that needs your attention.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/dashboard/calendar"
            search={{ connected: undefined, tab: "calendar" }}
            preload="intent"
            className="workspace-button workspace-button--secondary"
          >
            <CalendarDays size={16} strokeWidth={1.9} aria-hidden="true" />
            Open calendar
          </Link>
          <Link
            to="/dashboard/bookings"
            preload="intent"
            className="workspace-button workspace-button--primary"
          >
            <ListChecks size={16} strokeWidth={1.9} aria-hidden="true" />
            Manage bookings
          </Link>
        </div>
      </header>

      <section className="workspace-pulse-strip" aria-label="Business workload">
        <PulseMetric icon={CalendarCheck2} label="Upcoming" value={pulse.activeUpcomingCount} />
        <PulseMetric
          icon={CircleAlert}
          label="Needs review"
          value={pulse.pendingBookingCount}
          tone={pulse.pendingBookingCount ? "attention" : "clear"}
        />
        <PulseMetric
          icon={Clock3}
          label="Next appointment"
          value={next ? formatWhen(next.scheduled_at).time : "Clear"}
        />
      </section>

      <div className="workspace-home__grid">
        <section
          className="workspace-panel workspace-panel--schedule"
          aria-labelledby="next-appointments-title"
        >
          <div className="workspace-panel__header">
            <div>
              <p className="workspace-eyebrow">Run sheet</p>
              <h2 id="next-appointments-title">Next appointments</h2>
            </div>
            <Link to="/dashboard/bookings" preload="intent" className="workspace-panel__link">
              View all <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
          {next ? (
            <div className="workspace-next-booking">
              <div className="workspace-next-booking__icon" aria-hidden="true">
                <Clock3 size={20} strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="workspace-eyebrow">Next up · {formatWhen(next.scheduled_at).time}</p>
                <p className="mt-1 truncate text-lg font-bold text-[var(--que-ink)]">
                  {next.customer_name || "Customer booking"}
                </p>
                <p className="mt-1 truncate text-sm text-[var(--que-ink-muted)]">
                  {next.service?.name || "Booking"}
                  {next.staff?.display_name ? ` with ${next.staff.display_name}` : ""}
                </p>
              </div>
              <BookingStatus status={next.status} />
            </div>
          ) : null}
          {pulse.nextBookings.length ? (
            <ul className="mt-2 divide-y divide-[var(--que-hairline)]">
              {pulse.nextBookings.slice(next ? 1 : 0).map((booking) => (
                <ScheduleRow key={booking.id} booking={booking} showStaff />
              ))}
            </ul>
          ) : (
            <EmptySchedule />
          )}
        </section>

        <aside
          className="workspace-panel workspace-panel--attention"
          aria-labelledby="attention-title"
        >
          <div className="workspace-panel__header">
            <div>
              <p className="workspace-eyebrow">Needs attention</p>
              <h2 id="attention-title">Booking follow-up</h2>
            </div>
            <span
              className="workspace-counter"
              aria-label={`${pulse.pendingBookingCount} bookings need confirmation`}
            >
              {pulse.pendingBookingCount}
            </span>
          </div>
          {pulse.pendingBookings.length ? (
            <>
              {pulse.pendingBookingCount > pulse.pendingBookings.length && (
                <p className="mt-2 text-xs font-medium text-[var(--que-ink-muted)]">
                  Showing the earliest {pulse.pendingBookings.length} of {pulse.pendingBookingCount}{" "}
                  pending bookings.
                </p>
              )}
              {/*
               * Phase 1.3: overdue pending bookings render as explicit risk
               * exceptions instead of neutral rows. Each overdue booking
               * names the affected object, carries one resolve path, and
               * the amber axis signals a tightening window — never an alarm.
               */}
              {pulse.pendingBookings
                .filter((booking) => isOverdue(booking.scheduled_at))
                .map((booking) => (
                  <ExceptionBlock
                    key={`exception-${booking.id}`}
                    kind="risk"
                    title="Pending booking is overdue"
                    affected={`Booking for ${booking.customer_name || "customer"} passed its scheduled window.`}
                    resolveLabel="Review booking"
                    resolveHref="/dashboard/bookings"
                  />
                ))}
              <ul className="mt-2 space-y-2">
                {pulse.pendingBookings.map((booking) => (
                  <li
                    key={booking.id}
                    className={`workspace-attention-row${isOverdue(booking.scheduled_at) ? " workspace-attention-row--overdue" : ""}`}
                  >
                    <CircleAlert size={17} strokeWidth={1.9} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-[var(--que-ink)]">
                        {booking.customer_name || "Customer booking"}
                      </p>
                      <p>
                        {formatWhen(booking.scheduled_at).day} ·{" "}
                        {formatWhen(booking.scheduled_at).time}
                        {isOverdue(booking.scheduled_at) ? " · overdue" : ""}
                      </p>
                    </div>
                    <Link
                      to="/dashboard/bookings"
                      preload="intent"
                      aria-label={`Review booking for ${booking.customer_name || "customer"}`}
                      className="workspace-inline-icon-button"
                    >
                      <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="workspace-empty-state workspace-empty-state--compact">
              <span
                className="workspace-empty-state__icon workspace-empty-state__icon--success"
                aria-hidden="true"
              >
                <CheckCircle2 size={20} strokeWidth={1.8} />
              </span>
              <div>
                <p className="font-semibold text-[var(--que-ink)]">Nothing is blocked</p>
                <p>There are no pending bookings to review.</p>
              </div>
            </div>
          )}
        </aside>
      </div>

      <section className="workspace-action-strip" aria-label="Workspace shortcuts">
        <div>
          <p className="workspace-eyebrow">Workspace</p>
          <p className="font-semibold text-[var(--que-ink)]">
            Keep your public booking experience current.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/dashboard/services" className="workspace-button workspace-button--secondary">
            <UsersRound size={16} strokeWidth={1.9} aria-hidden="true" /> Services
          </Link>
          <Link
            to="/u/$slug"
            params={{ slug: pulse.company.slug }}
            className="workspace-button workspace-button--secondary"
          >
            <ExternalLink size={16} strokeWidth={1.9} aria-hidden="true" /> Public page
          </Link>
        </div>
      </section>
    </div>
  );
}

export function StaffWorkspaceHome({ pulse }: { pulse: StaffPulse }) {
  const next = pulse.nextBookings[0];
  const today = dateFormatter.format(new Date());
  const name = pulse.staff.display_name || "there";

  return (
    <div className="workspace-home">
      {pulse.partial && <PartialBanner />}
      <header className="workspace-home__heading">
        <div>
          <p className="workspace-eyebrow">My shift</p>
          <h1 className="workspace-display">Welcome back, {name}</h1>
          <p>{today}. Focus on your next assigned appointment.</p>
        </div>
        <Link to="/staff" preload="intent" className="workspace-button workspace-button--secondary">
          <UsersRound size={16} strokeWidth={1.9} aria-hidden="true" /> My profile
        </Link>
      </header>

      <section
        className="workspace-pulse-strip workspace-pulse-strip--two"
        aria-label="My shift workload"
      >
        <PulseMetric icon={ListTodo} label="My queue" value={pulse.queueCount} />
        <PulseMetric
          icon={Clock3}
          label="Next up"
          value={next ? formatWhen(next.scheduled_at).time : "Clear"}
          tone={next ? "default" : "clear"}
        />
      </section>

      <div className="workspace-home__grid workspace-home__grid--staff">
        <section
          className="workspace-panel workspace-panel--schedule"
          aria-labelledby="my-queue-title"
        >
          <div className="workspace-panel__header">
            <div>
              <p className="workspace-eyebrow">My queue</p>
              <h2 id="my-queue-title">Assigned appointments</h2>
            </div>
            <Link to="/staff" preload="intent" className="workspace-panel__link">
              Open shift <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
          {next ? (
            <div className="workspace-next-booking">
              <div className="workspace-next-booking__icon" aria-hidden="true">
                <Clock3 size={20} strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="workspace-eyebrow">Next up · {formatWhen(next.scheduled_at).time}</p>
                <p className="mt-1 truncate text-lg font-bold text-[var(--que-ink)]">
                  {next.customer_name || "Customer booking"}
                </p>
                <p className="mt-1 text-sm text-[var(--que-ink-muted)]">
                  {next.service?.name || "Booking"}
                </p>
              </div>
              <BookingStatus status={next.status} />
            </div>
          ) : null}
          {pulse.nextBookings.length ? (
            <>
              {pulse.queueCount > pulse.nextBookings.length && (
                <p className="mt-2 text-xs font-medium text-[var(--que-ink-muted)]">
                  Showing the next {pulse.nextBookings.length} of {pulse.queueCount} assigned
                  appointments.
                </p>
              )}
              <ul className="mt-2 divide-y divide-[var(--que-hairline)]">
                {pulse.nextBookings.slice(next ? 1 : 0).map((booking) => (
                  <ScheduleRow key={booking.id} booking={booking} />
                ))}
              </ul>
            </>
          ) : (
            <EmptySchedule staff />
          )}
        </section>

        <aside className="workspace-panel workspace-panel--attention" aria-labelledby="shift-title">
          <p className="workspace-eyebrow">Shift status</p>
          <h2 id="shift-title" className="mt-1">
            {pulse.queueCount ? "Your next task is ready" : "Your queue is clear"}
          </h2>
          <p className="mt-2 text-sm text-[var(--que-ink-muted)]">
            {pulse.queueCount
              ? `${pulse.queueCount} assigned ${pulse.queueCount === 1 ? "appointment needs" : "appointments need"} your attention. Open your shift to update status and availability.`
              : "You have no active assigned appointments. Your next scheduled task will appear here."}
          </p>
          <div className="mt-6 grid gap-2">
            <Link
              to="/staff"
              preload="intent"
              className="workspace-button workspace-button--primary"
            >
              <ListChecks size={16} strokeWidth={1.9} aria-hidden="true" />{" "}
              {pulse.queueCount ? "Open my queue" : "Open my shift"}
            </Link>
            <Link
              to="/dashboard/calendar"
              search={{ connected: undefined, tab: "calendar" }}
              preload="intent"
              className="workspace-button workspace-button--secondary"
            >
              <CalendarDays size={16} strokeWidth={1.9} aria-hidden="true" /> View calendar
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function WorkspaceAccessEmpty() {
  return (
    <section
      className="workspace-panel mx-auto max-w-xl text-center"
      aria-labelledby="workspace-access-title"
    >
      <span className="workspace-empty-state__icon mx-auto" aria-hidden="true">
        <UsersRound size={20} strokeWidth={1.8} />
      </span>
      <p className="workspace-eyebrow mt-4">Workspace access</p>
      <h1
        id="workspace-access-title"
        className="workspace-display mt-2 text-2xl font-bold text-[var(--que-ink)]"
      >
        Your workspace is not ready yet
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm text-[var(--que-ink-muted)]">
        Ask your account owner to link your account to a workspace, then return here to manage your
        assigned work.
      </p>
    </section>
  );
}
