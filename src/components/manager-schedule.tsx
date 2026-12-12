import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useDeferredValue, useState } from "react";
import {
  getManagerDirectory,
  getMyManagerScopes,
  listManagerBookingSchedule,
} from "@/lib/manager-workspace.functions";
import {
  addCompanyDays,
  companyLocalDateString,
  formatCompanyDay,
  formatCompanyWhen,
} from "@/lib/decision-deck";
import { BOOKING_LIFECYCLE_STATUSES, type BookingLifecycleStatus } from "@/lib/booking-lifecycle";
import { dayKeyOfIsoInTimezone } from "@/lib/workspace-calendar";
import { TeamShell } from "@/components/team-shell";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type ScheduledBooking = Awaited<ReturnType<typeof listManagerBookingSchedule>>["rows"][number];

const inputClass = "min-w-0 rounded-md border border-border bg-card px-2 py-1";
const actionClass = "workspace-button workspace-button--secondary";

export function ManagerSchedule({ calendar }: { calendar: boolean }) {
  const readScopes = useServerFn(getMyManagerScopes);
  const scopes = useQuery({ queryKey: ["manager-scopes"], queryFn: () => readScopes() });
  const [company, setCompany] = useState("");
  const scope = scopes.data?.find((item) => item.company_id === company) ?? scopes.data?.[0];

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4">
        <header className="workspace-page-header">
          <div>
            <h1 className="workspace-page-title">{calendar ? "Calendar" : "Bookings"}</h1>
            {scope && (
              <p className="text-sm text-muted-foreground">
                {scope.location_name ?? scope.company_name}
              </p>
            )}
          </div>
          {(scopes.data?.length ?? 0) > 1 && (
            <label className="grid gap-1 text-sm">
              Workspace
              <select
                className={inputClass}
                value={scope?.company_id}
                onChange={(event) => setCompany(event.currentTarget.value)}
              >
                {scopes.data?.map((item) => (
                  <option key={item.company_id} value={item.company_id}>
                    {item.company_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {scope && (
            <Link
              to="/manager/bookings/new"
              search={{ company: scope.company_id }}
              className="workspace-button workspace-button--primary"
            >
              New booking
            </Link>
          )}
        </header>
        {scopes.isPending && <p role="status">Loading manager access…</p>}
        {scopes.isError && (
          <div role="alert">
            <p>Manager access could not be loaded.</p>
            <button type="button" className={actionClass} onClick={() => void scopes.refetch()}>
              Try again
            </button>
          </div>
        )}
        {scopes.isSuccess && !scope && (
          <p>There is no active Manager assignment on this account.</p>
        )}
        {scope && (
          <Schedule
            key={scope.company_id}
            companyId={scope.company_id}
            timezone={scope.timezone ?? "UTC"}
            calendar={calendar}
          />
        )}
      </section>
    </TeamShell>
  );
}

function Schedule({
  companyId,
  timezone,
  calendar,
}: {
  companyId: string;
  timezone: string;
  calendar: boolean;
}) {
  const today = companyLocalDateString(timezone, new Date());
  const [date, setDate] = useState(today);
  const [week, setWeek] = useState(calendar);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<BookingLifecycleStatus | "">("");
  const [search, setSearch] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const searchTerm = useDeferredValue(search.trim());
  const read = useServerFn(listManagerBookingSchedule);
  const readDirectory = useServerFn(getManagerDirectory);
  const directory = useQuery({
    queryKey: ["manager-directory", companyId],
    queryFn: () => readDirectory({ data: { companyId } }),
  });
  const through = week ? addCompanyDays(date, 6) : date;
  const schedule = useQuery({
    queryKey: [
      "manager-schedule",
      companyId,
      date,
      through,
      page,
      status,
      searchTerm,
      professionalId,
    ],
    queryFn: () =>
      read({
        data: {
          companyId,
          from: date,
          through,
          page,
          status: status || undefined,
          search: searchTerm || undefined,
          professionalId: professionalId || undefined,
        },
      }),
  });
  const detail = schedule.data?.rows.find((row) => row.id === selectedId);
  function selectDate(value: string) {
    if (value) {
      setDate(value);
      setPage(0);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        {!calendar && (
          <label className="grid min-w-0 gap-1 text-sm">
            Search bookings
            <input
              className={inputClass}
              type="search"
              placeholder="Customer, reference, or service"
              maxLength={120}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
                setPage(0);
              }}
            />
          </label>
        )}
        <label className="grid min-w-0 gap-1 text-sm">
          Professional
          <select
            aria-label="Professional"
            className={`${inputClass} max-w-full`}
            value={professionalId}
            disabled={!directory.data}
            onChange={(event) => {
              setProfessionalId(event.currentTarget.value);
              setPage(0);
            }}
          >
            <option value="">
              {directory.isError
                ? "Professionals unavailable"
                : directory.isPending
                  ? "Loading professionals"
                  : "All professionals"}
            </option>
            {directory.data?.team.map((professional) => (
              <option key={professional.id} value={professional.id}>
                {professional.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Date
          <input
            className={inputClass}
            type="date"
            value={date}
            onChange={(event) => selectDate(event.currentTarget.value)}
          />
        </label>
        {calendar && (
          <label className="grid gap-1 text-sm">
            View
            <select
              aria-label="View"
              className={inputClass}
              value={week ? "week" : "day"}
              onChange={(event) => {
                setWeek(event.currentTarget.value === "week");
                setPage(0);
              }}
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm">
          Status
          <select
            className={inputClass}
            value={status}
            onChange={(event) => {
              setStatus(event.currentTarget.value as BookingLifecycleStatus | "");
              setPage(0);
            }}
          >
            <option value="">All statuses</option>
            {BOOKING_LIFECYCLE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            className={actionClass}
            onClick={() => selectDate(addCompanyDays(date, week ? -7 : -1))}
          >
            Previous {week ? "week" : "day"}
          </button>
          <button type="button" className={actionClass} onClick={() => selectDate(today)}>
            Today
          </button>
          <button
            type="button"
            className={actionClass}
            onClick={() => selectDate(addCompanyDays(date, week ? 7 : 1))}
          >
            Next {week ? "week" : "day"}
          </button>
        </div>
      </div>
      {schedule.isPending && <p role="status">Loading bookings…</p>}
      {schedule.isError && (
        <div role="alert">
          <p>Bookings could not be loaded.</p>
          <button type="button" className={actionClass} onClick={() => void schedule.refetch()}>
            Try again
          </button>
        </div>
      )}
      {schedule.data && (
        <section className="space-y-3 rounded-lg border border-border bg-card p-4">
          <h2 className="font-medium">
            {formatCompanyDay(timezone, date)}
            {week && ` – ${formatCompanyDay(timezone, through)}`}
          </h2>
          {!schedule.data.rows.length && (
            <p className="text-sm text-muted-foreground">No bookings match this view.</p>
          )}
          {calendar ? (
            <div className={week ? "grid gap-2 sm:grid-cols-2 xl:grid-cols-7" : "grid gap-2"}>
              {Array.from({ length: week ? 7 : 1 }, (_, offset) =>
                addCompanyDays(date, offset),
              ).map((day) => {
                const rows =
                  schedule.data?.rows.filter(
                    (row) => dayKeyOfIsoInTimezone(row.scheduled_at, timezone) === day,
                  ) ?? [];
                return (
                  <section key={day} className="min-w-0 rounded-md border border-border p-2">
                    <h3 className="pb-2 text-sm font-medium">{formatCompanyDay(timezone, day)}</h3>
                    <ul className="space-y-2">
                      {rows.map((row) => (
                        <li
                          key={row.id}
                          className="rounded border border-border bg-background p-2 text-xs [overflow-wrap:anywhere]"
                        >
                          <time dateTime={row.scheduled_at}>
                            {formatCompanyWhen(row.scheduled_at, timezone).time}
                          </time>
                          <button
                            type="button"
                            className="workspace-panel__link text-left font-medium"
                            onClick={() => setSelectedId(row.id)}
                          >
                            {row.customer_name ?? "Customer booking"}
                          </button>
                          <p>
                            {row.service} · {row.professional ?? "Unassigned"}
                          </p>
                          <p className="capitalize">{row.status.replaceAll("_", " ")}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          ) : (
            !!schedule.data.rows.length && (
              <div className="max-w-full">
                <table className="block w-full text-left text-sm md:table">
                  <thead className="hidden border-b border-border md:table-header-group">
                    <tr>
                      {[
                        "Date & time",
                        "Customer",
                        "Service",
                        "Professional",
                        "Status",
                        "Action",
                      ].map((header) => (
                        <th className="px-3 py-2 font-normal" scope="col" key={header}>
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="block divide-y divide-border md:table-row-group">
                    {schedule.data.rows.map((row) => {
                      const when = formatCompanyWhen(row.scheduled_at, timezone);
                      return (
                        <tr key={row.id} className="grid grid-cols-2 gap-x-2 py-2 md:table-row">
                          <td className="min-w-0 px-2 py-1 [overflow-wrap:anywhere] md:px-3 md:py-2">
                            <span className="block text-xs text-muted-foreground md:hidden">
                              Date &amp; time
                            </span>
                            <time dateTime={row.scheduled_at}>
                              {when.day} · {when.time}
                            </time>
                          </td>
                          <td className="min-w-0 px-2 py-1 [overflow-wrap:anywhere] md:px-3 md:py-2">
                            <span className="block text-xs text-muted-foreground md:hidden">
                              Customer
                            </span>
                            <span>{row.customer_name ?? "Customer booking"}</span>
                          </td>
                          <td className="min-w-0 px-2 py-1 [overflow-wrap:anywhere] md:px-3 md:py-2">
                            <span className="block text-xs text-muted-foreground md:hidden">
                              Service
                            </span>
                            {row.service}
                          </td>
                          <td className="min-w-0 px-2 py-1 [overflow-wrap:anywhere] md:px-3 md:py-2">
                            <span className="block text-xs text-muted-foreground md:hidden">
                              Professional
                            </span>
                            {row.professional ?? "Unassigned"}
                          </td>
                          <td className="min-w-0 px-2 py-1 capitalize [overflow-wrap:anywhere] md:px-3 md:py-2">
                            <span className="block text-xs text-muted-foreground md:hidden">
                              Status
                            </span>
                            {row.status.replaceAll("_", " ")}
                          </td>
                          <td className="px-2 py-1 md:px-3 md:py-2">
                            <button
                              type="button"
                              className="workspace-panel__link"
                              onClick={() => setSelectedId(row.id)}
                            >
                              View details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}
          <footer className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>{schedule.data.total} matching bookings</p>
            <div className="flex gap-2">
              <button
                type="button"
                className={actionClass}
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous page
              </button>
              <button
                type="button"
                className={actionClass}
                disabled={(page + 1) * 50 >= schedule.data.total || page === 10_000}
                onClick={() => setPage(page + 1)}
              >
                Next page
              </button>
            </div>
          </footer>
        </section>
      )}
      <Sheet
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Booking details</SheetTitle>
            <SheetDescription>Appointment information in your assigned scope.</SheetDescription>
          </SheetHeader>
          {detail && <BookingDetails booking={detail} timezone={timezone} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function BookingDetails({ booking, timezone }: { booking: ScheduledBooking; timezone: string }) {
  const when = formatCompanyWhen(booking.scheduled_at, timezone);
  return (
    <dl className="mt-5 grid grid-cols-2 gap-3 text-sm [overflow-wrap:anywhere]">
      <dt>Customer</dt>
      <dd>{booking.customer_name ?? "Customer booking"}</dd>
      <dt>Date and time</dt>
      <dd>
        {when.day} · {when.time}
      </dd>
      <dt>Service</dt>
      <dd>{booking.service}</dd>
      <dt>Professional</dt>
      <dd>{booking.professional ?? "Unassigned"}</dd>
      <dt>Status</dt>
      <dd className="capitalize">{booking.status.replaceAll("_", " ")}</dd>
    </dl>
  );
}
