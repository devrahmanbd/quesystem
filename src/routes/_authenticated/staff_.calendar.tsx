import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { TeamShell } from "@/components/team-shell";
import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import { addCompanyDays, companyLocalDateString, formatCompanyDay } from "@/lib/decision-deck";
import { getMyStaffSchedule } from "@/lib/staff-portal.functions";
import { formatBookingTime } from "@/lib/workspace-calendar";

export const Route = createFileRoute("/_authenticated/staff_/calendar")({
  component: StaffCalendarPage,
  head: () => ({ meta: [{ title: "My Calendar | QUE" }] }),
});

function StaffCalendarPage() {
  const read = useServerFn(getMyStaffSchedule);
  const [date, setDate] = useState<string>();
  const [days, setDays] = useState<1 | 7>(1);
  const query = useQuery({
    queryKey: ["my-staff-calendar", date, days],
    queryFn: () => read({ data: { date, days } }),
  });
  const calendar = query.data;
  const displayedDate = date ?? calendar?.day;
  const calendarDays = calendar
    ? Array.from({ length: days }, (_, index) => addCompanyDays(calendar.day, index))
    : [];
  const move = (direction: -1 | 1) => {
    if (displayedDate) setDate(addCompanyDays(displayedDate, direction * days));
  };

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4" aria-labelledby="staff-calendar-title">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <h1 id="staff-calendar-title" className="workspace-page-title">
            My Calendar
          </h1>
          <Link to="/staff/bookings" className="workspace-button workspace-button--secondary">
            My Bookings
          </Link>
        </header>
        <div className="flex flex-wrap items-end gap-2">
          <button
            type="button"
            className="workspace-button workspace-button--secondary"
            disabled={!displayedDate}
            onClick={() => move(-1)}
          >
            Previous
          </button>
          <label className="grid gap-1 text-sm">
            Start date
            <input
              type="date"
              className="min-h-9 rounded-md border border-border bg-background px-2"
              value={displayedDate ?? ""}
              onChange={(event) => {
                const value = CompanyLocalDateSchema.safeParse(event.currentTarget.value);
                if (value.success) setDate(value.data);
              }}
            />
          </label>
          <button
            type="button"
            className="workspace-button workspace-button--secondary"
            disabled={!displayedDate}
            onClick={() => move(1)}
          >
            Next
          </button>
          <button
            type="button"
            className="workspace-button workspace-button--secondary"
            onClick={() => setDate(undefined)}
          >
            Today
          </button>
          <div aria-label="Calendar view" role="group" className="flex gap-2">
            <button
              type="button"
              aria-pressed={days === 1}
              className="workspace-button workspace-button--secondary"
              onClick={() => setDays(1)}
            >
              Day
            </button>
            <button
              type="button"
              aria-pressed={days === 7}
              className="workspace-button workspace-button--secondary"
              onClick={() => setDays(7)}
            >
              Week
            </button>
          </div>
        </div>
        {query.isPending ? (
          <p role="status">Loading your calendar…</p>
        ) : query.isError ? (
          <div role="alert">
            <p>Your calendar could not be loaded.</p>
            <button
              type="button"
              className="workspace-panel__link"
              onClick={() => void query.refetch()}
            >
              Try again
            </button>
          </div>
        ) : !calendar ? (
          <p>This page requires a linked staff profile.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Times shown in {calendar.timezone}</p>
            <div
              className={
                days === 7 ? "grid min-w-0 gap-2 md:grid-cols-2 xl:grid-cols-7" : "grid min-w-0"
              }
            >
              {calendarDays.map((day) => {
                const bookings = calendar.bookings.filter(
                  (booking) =>
                    companyLocalDateString(calendar.timezone, new Date(booking.scheduled_at)) ===
                    day,
                );
                return (
                  <section
                    key={day}
                    className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3"
                    aria-labelledby={`staff-calendar-${day}`}
                  >
                    <h2 id={`staff-calendar-${day}`} className="text-sm font-medium">
                      {formatCompanyDay(calendar.timezone, day)}
                    </h2>
                    {bookings.length > 0 ? (
                      <ul className="space-y-2">
                        {bookings.map((booking) => (
                          <li
                            key={booking.id}
                            className="rounded-md border border-border p-2 text-sm [overflow-wrap:anywhere]"
                          >
                            <time
                              className="font-medium tabular-nums"
                              dateTime={booking.scheduled_at}
                            >
                              {formatBookingTime(booking.scheduled_at, calendar.timezone)}
                            </time>
                            <p>{booking.customer_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {booking.service?.name || "Appointment"}
                            </p>
                            <p className="text-xs capitalize text-muted-foreground">
                              {booking.status.replaceAll("_", " ")}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">No appointments</p>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </section>
    </TeamShell>
  );
}
