import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useDeferredValue, useRef, useState } from "react";
import {
  getManagerDirectory,
  getManagerRescheduleOfferedSlots,
  mutateManagerBooking,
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
  const scope = scopes.isError
    ? undefined
    : (scopes.data?.find((item) => item.company_id === company) ?? scopes.data?.[0]);

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4">
        <header className="workspace-page-header">
          <div>
            <h1 className="workspace-page-title">{calendar ? "Calendar" : "Bookings"}</h1>
            {scope && (
              <p className="text-sm text-muted-foreground">
                {scope.scope === "location" ? scope.location_name : scope.company_name}
              </p>
            )}
            {scope && (
              <p className="text-xs text-muted-foreground">
                {scope.scope === "location" ? "Location scope" : "Company-wide scope"}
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
            key={`${scope.company_id}:${scope.location_id ?? scope.scope}`}
            companyId={scope.company_id}
            scopeKey={scope.location_id ?? scope.scope}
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
  scopeKey,
  timezone,
  calendar,
}: {
  companyId: string;
  scopeKey: string;
  timezone: string;
  calendar: boolean;
}) {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState("");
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
    queryKey: ["manager-directory", companyId, scopeKey],
    queryFn: () => readDirectory({ data: { companyId } }),
  });
  const through = week ? addCompanyDays(date, 6) : date;
  const schedule = useQuery({
    queryKey: [
      "manager-schedule",
      companyId,
      scopeKey,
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
      {notice && <p role="status">{notice}</p>}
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
          {detail && (
            <BookingDetails
              key={detail.id}
              booking={detail}
              timezone={timezone}
              onRefresh={async (message) => {
                if (message) setNotice(message);
                await Promise.all([
                  queryClient.invalidateQueries({ queryKey: ["manager-schedule", companyId] }),
                  queryClient.invalidateQueries({ queryKey: ["manager-overview", companyId] }),
                  queryClient.invalidateQueries({ queryKey: ["manager-scopes"] }),
                ]);
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

type ManagerAction =
  | { action: "transition"; status: "confirmed" | "completed" | "no_show" }
  | { action: "cancel"; reason: string }
  | { action: "reschedule"; scheduledAt: string };

function BookingDetails({
  booking,
  timezone,
  onRefresh,
}: {
  booking: ScheduledBooking;
  timezone: string;
  onRefresh: (message?: string) => Promise<void>;
}) {
  const mutate = useServerFn(mutateManagerBooking);
  const readSlots = useServerFn(getManagerRescheduleOfferedSlots);
  const [editor, setEditor] = useState<"cancel" | "reschedule" | null>(null);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(dayKeyOfIsoInTimezone(booking.scheduled_at, timezone));
  const [slot, setSlot] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const lastRequest = useRef<{ key: string; operationId: string } | null>(null);
  const editable = booking.status === "pending" || booking.status === "confirmed";
  const offered = useQuery({
    queryKey: ["manager-booking-offers", booking.id, booking.operation_version, date],
    queryFn: () => readSlots({ data: { bookingId: booking.id, date } }),
    enabled: editable && editor === "reschedule" && !!date,
    retry: false,
  });
  const slots = offered.data?.supported ? offered.data.slots : [];
  const when = formatCompanyWhen(booking.scheduled_at, timezone);

  async function submit(action: ManagerAction) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const base = { id: booking.id, expectedVersion: booking.operation_version, ...action };
    const key = JSON.stringify(base);
    const operationId =
      lastRequest.current?.key === key ? lastRequest.current.operationId : crypto.randomUUID();
    lastRequest.current = { key, operationId };
    try {
      const result = await mutate({ data: { ...base, operationId } });
      if (result.ok) {
        setEditor(null);
        setReason("");
        setSlot("");
        await onRefresh("Booking updated.");
      } else if (result.reason === "conflict") {
        setError("This booking changed. Review the refreshed details before trying again.");
        setSlot("");
        await onRefresh();
      } else if (result.reason === "forbidden") {
        setError("This booking is no longer available in your assigned scope.");
        await onRefresh();
      } else {
        setError(
          action.action === "reschedule"
            ? "The booking could not be moved. Check the available times and try again."
            : "The booking could not be updated. Try again.",
        );
        if (action.action === "reschedule") {
          setSlot("");
          await offered.refetch();
        }
      }
    } catch {
      setError("The update could not be verified. Try again to check the result.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <dl className="grid grid-cols-2 gap-3 text-sm [overflow-wrap:anywhere]">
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
      {editable && (
        <fieldset disabled={busy} className="space-y-3 border-t border-border pt-4">
          <legend className="text-sm font-semibold">Booking actions</legend>
          <div className="flex flex-wrap gap-2">
            {booking.status === "pending" ? (
              <button
                type="button"
                className={actionClass}
                onClick={() => void submit({ action: "transition", status: "confirmed" })}
              >
                Confirm booking
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => void submit({ action: "transition", status: "completed" })}
                >
                  Mark completed
                </button>
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => void submit({ action: "transition", status: "no_show" })}
                >
                  Mark no-show
                </button>
              </>
            )}
            <button
              type="button"
              className={actionClass}
              aria-expanded={editor === "cancel"}
              onClick={() => setEditor(editor === "cancel" ? null : "cancel")}
            >
              Cancel booking
            </button>
            <button
              type="button"
              className={actionClass}
              aria-expanded={editor === "reschedule"}
              onClick={() => setEditor(editor === "reschedule" ? null : "reschedule")}
            >
              Reschedule
            </button>
          </div>
          {editor === "cancel" && (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (reason.trim()) void submit({ action: "cancel", reason: reason.trim() });
              }}
            >
              <label className="grid gap-1 text-sm">
                Cancellation reason
                <textarea
                  className={inputClass}
                  value={reason}
                  maxLength={500}
                  required
                  onChange={(event) => setReason(event.currentTarget.value)}
                />
              </label>
              <button type="submit" className={actionClass} disabled={!reason.trim()}>
                Submit cancellation
              </button>
            </form>
          )}
          {editor === "reschedule" && (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (slots.includes(slot)) void submit({ action: "reschedule", scheduledAt: slot });
              }}
            >
              <label className="grid gap-1 text-sm">
                New date
                <input
                  className={inputClass}
                  type="date"
                  value={date}
                  min={companyLocalDateString(timezone, new Date())}
                  required
                  onChange={(event) => {
                    setDate(event.currentTarget.value);
                    setSlot("");
                  }}
                />
              </label>
              {date && offered.isFetching && <p role="status">Checking available times…</p>}
              {offered.isError && (
                <div role="alert">
                  Available times could not be loaded.
                  <button
                    type="button"
                    className={actionClass}
                    onClick={() => void offered.refetch()}
                  >
                    Try again
                  </button>
                </div>
              )}
              {offered.data?.supported === false && <p>This booking cannot be rescheduled.</p>}
              {offered.data?.supported && slots.length === 0 && (
                <p>No times are available on this date.</p>
              )}
              {slots.length > 0 && (
                <label className="grid gap-1 text-sm">
                  New time
                  <select
                    className={inputClass}
                    value={slot}
                    required
                    onChange={(event) => setSlot(event.currentTarget.value)}
                  >
                    <option value="">Select a time</option>
                    {slots.map((start) => (
                      <option key={start} value={start}>
                        {new Intl.DateTimeFormat(undefined, {
                          timeZone: timezone,
                          hour: "numeric",
                          minute: "2-digit",
                          timeZoneName: "short",
                        }).format(new Date(start))}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="submit"
                className={actionClass}
                disabled={offered.isFetching || !slots.includes(slot)}
              >
                Save new time
              </button>
            </form>
          )}
        </fieldset>
      )}
      {busy && <p role="status">Saving booking…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
