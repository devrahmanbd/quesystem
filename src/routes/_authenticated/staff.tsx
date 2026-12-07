import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { TeamShell } from "@/components/team-shell";
import { formatCompanyDay } from "@/lib/decision-deck";
import { formatBookingTime } from "@/lib/workspace-calendar";
import { getMyStaffSchedule, getMyStaffProfile } from "@/lib/staff-portal.functions";

export const Route = createFileRoute("/_authenticated/staff")({
  component: StaffPage,
  head: () => ({
    meta: [
      { title: "My Day | QUE" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "googlebot", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function StaffPage() {
  const getMe = useServerFn(getMyStaffProfile);
  const {
    data: profile,
    error,
    isLoading,
  } = useQuery({
    queryKey: ["my-staff-profile"],
    queryFn: () => getMe(),
    staleTime: 60_000,
    retry: 1,
  });

  if (error) throw error;
  if (isLoading)
    return (
      <TeamShell>
        <section
          className="workspace-staff-self-skeleton"
          aria-busy="true"
          aria-label="Loading staff workspace"
        >
          <div className="workspace-skeleton h-9 w-52" />
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="workspace-skeleton h-96" />
            <div className="workspace-skeleton h-80" />
          </div>
        </section>
      </TeamShell>
    );

  if (!profile) {
    return (
      <TeamShell>
        <div className="workspace-staff-unlinked">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Staff portal
          </p>
          <h1 className="mt-3 font-display text-3xl">You're not linked to a team yet</h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
            Ask your business owner to link your email to a staff profile from their dashboard. Once
            linked, your queue and schedule appear here.
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-block rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted"
          >
            Go to my dashboard
          </Link>
        </div>
      </TeamShell>
    );
  }

  return (
    <TeamShell>
      <div className="workspace-staff-self__header">
        <div>
          <h1 className="text-2xl font-light">My Day</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {profile.display_name} · {profile.company?.name}
          </p>
        </div>
        {profile.company?.slug && (
          <Link
            to="/u/$slug"
            params={{ slug: profile.company.slug }}
            className="text-xs font-medium uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            View public page →
          </Link>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <StaffDay />
        <nav className="flex flex-wrap gap-4" aria-label="My workspace">
          <Link className="workspace-panel__link" to="/staff/availability">
            My Availability
          </Link>
          <Link className="workspace-panel__link" to="/staff/profile">
            My Profile
          </Link>
        </nav>
      </div>
    </TeamShell>
  );
}

function StaffDay() {
  const read = useServerFn(getMyStaffSchedule);
  const schedule = useQuery({
    queryKey: ["my-staff-day"],
    queryFn: () => read({ data: { days: 1 } }),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (schedule.isPending) return <p role="status">Loading today’s appointments…</p>;
  if (schedule.isError) {
    return (
      <div role="alert">
        <p>Today’s schedule could not be loaded.</p>
        <button
          className="workspace-panel__link"
          type="button"
          onClick={() => void schedule.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }
  if (!schedule.data) return null;

  const { day, timezone, bookings } = schedule.data;
  const upcoming = bookings.find(
    (booking) =>
      (booking.status === "pending" || booking.status === "confirmed") &&
      Date.parse(booking.scheduled_at) >= Date.now(),
  );
  const pending = bookings.filter((booking) => booking.status === "pending").length;
  const scheduled = bookings.filter((booking) => booking.status !== "cancelled").length;

  return (
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section
        className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5"
        aria-labelledby="staff-day-next"
      >
        <h2 id="staff-day-next" className="font-medium">
          Next appointment
        </h2>
        {upcoming ? (
          <>
            <p className="text-xl font-medium [overflow-wrap:anywhere]">{upcoming.customer_name}</p>
            <p className="text-sm text-muted-foreground">
              {upcoming.service?.name || "Appointment"} ·{" "}
              {formatBookingTime(upcoming.scheduled_at, timezone)}
            </p>
            <p className="text-sm capitalize">{upcoming.status}</p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No more scheduled appointments today.</p>
        )}
        <Link className="workspace-panel__link" to="/staff/bookings">
          Open My Bookings
        </Link>
      </section>
      <section
        className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5"
        aria-labelledby="staff-day-overview"
      >
        <h2 id="staff-day-overview" className="font-medium">
          Today’s schedule overview
        </h2>
        <p className="text-sm text-muted-foreground">{formatCompanyDay(timezone, day)}</p>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt>Scheduled</dt>
            <dd className="tabular-nums">{scheduled}</dd>
          </div>
          <div>
            <dt>Awaiting confirmation</dt>
            <dd className="tabular-nums">{pending}</dd>
          </div>
        </dl>
      </section>
      <section
        className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5 lg:col-span-2"
        aria-labelledby="staff-day-list"
      >
        <h2 id="staff-day-list" className="font-medium">
          My appointments today
        </h2>
        {bookings.length ? (
          <ul className="divide-y divide-border">
            {bookings.map((booking) => (
              <li
                key={booking.id}
                className="flex flex-wrap items-baseline justify-between gap-3 py-2 text-sm"
              >
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-medium">{booking.customer_name}</p>
                  <p className="text-muted-foreground">{booking.service?.name || "Appointment"}</p>
                </div>
                <time dateTime={booking.scheduled_at} className="tabular-nums">
                  {formatBookingTime(booking.scheduled_at, timezone)}
                </time>
                <span className="capitalize">{booking.status.replaceAll("_", " ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No appointments assigned for this day.</p>
        )}
      </section>
    </div>
  );
}
