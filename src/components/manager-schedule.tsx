import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getMyManagerScopes, listManagerBookingSchedule } from "@/lib/manager-workspace.functions";
import {
  addCompanyDays,
  companyLocalDateString,
  formatCompanyDay,
  formatCompanyWhen,
} from "@/lib/decision-deck";
import { BOOKING_LIFECYCLE_STATUSES, type BookingLifecycleStatus } from "@/lib/booking-lifecycle";
import { dayKeyOfIsoInTimezone } from "@/lib/workspace-calendar";
import { TeamShell } from "@/components/team-shell";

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
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
          <div>
            <h1 className="text-2xl font-light">{calendar ? "Calendar" : "Bookings"}</h1>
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
  const [status, setStatus] = useState<BookingLifecycleStatus | "">("");
  const read = useServerFn(listManagerBookingSchedule);
  const through = week ? addCompanyDays(date, 6) : date;
  const schedule = useQuery({
    queryKey: ["manager-schedule", companyId, date, through, page, status],
    queryFn: () =>
      read({ data: { companyId, from: date, through, page, status: status || undefined } }),
  });
  function selectDate(value: string) {
    if (value) {
      setDate(value);
      setPage(0);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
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
                          <p className="font-medium">{row.customer_name ?? "Customer booking"}</p>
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
              <div className="max-w-full overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="border-b border-border">
                    <tr>
                      {["Date & time", "Customer", "Service", "Professional", "Status"].map(
                        (header) => (
                          <th className="px-3 py-2 font-normal" scope="col" key={header}>
                            {header}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {schedule.data.rows.map((row) => {
                      const when = formatCompanyWhen(row.scheduled_at, timezone);
                      return (
                        <tr key={row.id}>
                          <td className="px-3 py-2">
                            <time dateTime={row.scheduled_at}>
                              {when.day} · {when.time}
                            </time>
                          </td>
                          <td className="px-3 py-2">{row.customer_name ?? "Customer booking"}</td>
                          <td className="px-3 py-2">{row.service}</td>
                          <td className="px-3 py-2">{row.professional ?? "Unassigned"}</td>
                          <td className="px-3 py-2 capitalize">
                            {row.status.replaceAll("_", " ")}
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
    </>
  );
}
