import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Calendar } from "@/components/icons";
import { getMyCompanyTimezone } from "@/lib/bookings.functions";
import { formatCompanyWhen } from "@/lib/decision-deck";
import { usePermissions } from "@/hooks/use-permissions";
import {
  BOOKING_LIFECYCLE_STATUSES,
  operatorNextStatuses,
  classifyBookingLifecycleFailure,
  type BookingLifecycleStatus,
} from "@/lib/booking-lifecycle";
import {
  canAuthorizedOperatorCancelBooking,
  classifyBookingCancellationFailure,
} from "@/lib/booking-cancellation";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import { TeamShell } from "@/components/team-shell";
import {
  listMyAssignedBookings,
  updateMyAssignedBookingStatus,
} from "@/lib/staff-portal.functions";

export const Route = createFileRoute("/_authenticated/staff_/bookings")({
  component: StaffBookingsPage,
  head: () => ({ meta: [{ title: "My Bookings | QUE" }] }),
});

function StaffBookingsPage() {
  const access = usePermissions();
  return (
    <TeamShell>
      <section className="min-w-0 space-y-4" aria-labelledby="staff-bookings-heading">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <h1 id="staff-bookings-heading" className="workspace-page-title">
            My Bookings
          </h1>
          {!access.loading && !access.error && access.has("bookings.create") && (
            <Link
              to="/dashboard/bookings/new"
              className="workspace-button workspace-button--primary"
            >
              New booking
            </Link>
          )}
        </header>
        <BookingsPanel />
      </section>
    </TeamShell>
  );
}

const STAFF_HISTORY_PAGE_SIZE = 20;
const STAFF_BOOKING_READ_LIMIT = 500;
type Status = BookingLifecycleStatus;
const ACTION_LABEL: Partial<Record<Status, string>> = {
  confirmed: "Confirm appointment",
  completed: "Mark completed",
  no_show: "Mark no-show",
};

function BookingsPanel() {
  const list = useServerFn(listMyAssignedBookings);
  const getTimezone = useServerFn(getMyCompanyTimezone);
  const { data: zone, isPending: timezoneLoading } = useQuery({
    queryKey: ["my-company-timezone"],
    queryFn: () => getTimezone(),
  });
  const timezone = zone?.timezone ?? "UTC";
  const [range, setRange] = useState("all");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [pastLimit, setPastLimit] = useState(STAFF_HISTORY_PAGE_SIZE);
  const update = useServerFn(updateMyAssignedBookingStatus);
  const access = usePermissions();
  const request = useRef<{
    id: string;
    expectedVersion: number;
    status: Status;
    reason?: string;
    operationId: string;
  } | null>(null);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ id: string; text: string; error?: boolean } | null>(
    null,
  );
  const qc = useQueryClient();
  const {
    data: rows = [],
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["my-assigned-bookings"],
    queryFn: () => list(),
    staleTime: 30_000,
    retry: 1,
  });

  const mut = useMutation({
    mutationFn: update,
  });

  async function updateBooking({
    id,
    status,
    expectedVersion,
    reason,
  }: {
    id: string;
    status: Status;
    expectedVersion: number;
    reason?: string;
  }) {
    if (submitting.current || access.loading || access.error) return;
    if (!access.has(status === "cancelled" ? "bookings.cancel" : "bookings.edit")) return;
    submitting.current = true;
    setSaving(true);
    setFeedback(null);
    const previous = request.current;
    const command =
      previous?.id === id &&
      previous.status === status &&
      previous.expectedVersion === expectedVersion &&
      previous.reason === reason
        ? previous
        : { id, status, expectedVersion, reason, operationId: crypto.randomUUID() };
    request.current = command;
    try {
      const result = await mut.mutateAsync({ data: command });
      request.current = null;
      await refreshBookingWorkspaces(qc);
      const saved = qc
        .getQueryData<typeof rows>(["my-assigned-bookings"])
        ?.find((row) => row.id === id);
      if (
        qc.getQueryState(["my-assigned-bookings"])?.status === "success" &&
        saved?.status === status &&
        saved.operation_version === result.operation_version
      ) {
        setFeedback({ id, text: "Appointment updated." });
      } else {
        setFeedback({
          id,
          text: "Could not verify the change. Reload before trying again.",
          error: true,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : undefined;
      const kind =
        status === "cancelled"
          ? classifyBookingCancellationFailure(message)
          : classifyBookingLifecycleFailure(message);
      if (kind === "conflict" || kind === "forbidden" || kind === "invalid") {
        request.current = null;
        await Promise.all([refetch(), kind === "forbidden" ? access.retry() : undefined]);
      }
      const text =
        kind === "conflict"
          ? "This appointment changed. Review its current status before trying again."
          : kind === "forbidden"
            ? "You do not have permission to change this appointment."
            : kind === "invalid"
              ? "This change is no longer available for the appointment."
              : "The change could not be verified. Try again to check the same request.";
      setFeedback({ id, text, error: true });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  if (isLoading || timezoneLoading) return <StaffQueueSkeleton />;
  if (error) {
    return (
      <section className="rounded-xl border border-border bg-card p-6" role="alert">
        <h2 className="font-display text-lg">My queue</h2>
        <p className="mt-2 text-sm">Your assigned bookings could not be loaded.</p>
        <button type="button" className="workspace-panel__link mt-3" onClick={() => void refetch()}>
          Retry assigned bookings
        </button>
      </section>
    );
  }

  const recentCutoff = Date.now() - 60 * 60 * 1000;
  const term = search.trim().toLowerCase();
  const filtered = rows.filter(
    (row) =>
      (!statusFilter || row.status === statusFilter) &&
      (!term ||
        [row.customer_name, row.service?.name].some((value) =>
          value?.toLowerCase().includes(term),
        )),
  );
  const upcoming =
    range === "past"
      ? []
      : filtered.filter((row) => new Date(row.scheduled_at).getTime() >= recentCutoff).reverse();
  const past =
    range === "upcoming"
      ? []
      : filtered.filter((row) => new Date(row.scheduled_at).getTime() < recentCutoff);
  const reachedReadLimit = rows.length >= STAFF_BOOKING_READ_LIMIT;

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <header className="mb-4 flex items-center gap-2">
        <Calendar className="h-4 w-4 text-signature-coral" />
        <h2 className="font-display text-lg">My queue</h2>
        <span className="ml-auto text-xs text-muted-foreground">
          {rows.length} {reachedReadLimit ? "loaded" : "total"}
        </span>
      </header>

      <div className="mb-4 grid gap-3 text-sm sm:grid-cols-3">
        <label className="grid gap-1">
          Search bookings
          <input
            type="search"
            placeholder="Search customer or service"
            className="min-w-0 rounded-md border border-border bg-background px-3 py-2"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
        <label className="grid gap-1">
          Range
          <select
            className="rounded-md border border-border bg-background px-3 py-2"
            value={range}
            onChange={(event) => setRange(event.currentTarget.value)}
          >
            <option value="all">All bookings</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
        </label>
        <label className="grid gap-1">
          Status
          <select
            className="rounded-md border border-border bg-background px-3 py-2"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.currentTarget.value)}
          >
            <option value="">All statuses</option>
            {BOOKING_LIFECYCLE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.length > 0 && upcoming.length === 0 && past.length === 0 && (
        <p role="status">No bookings match these filters.</p>
      )}
      <p className="mb-3 text-xs text-muted-foreground">
        {zone?.timezone
          ? `Times shown in ${timezone}`
          : "Company time zone unavailable. Times shown in UTC."}
      </p>
      {reachedReadLimit && (
        <p className="mb-3 text-sm text-muted-foreground">
          Older bookings may be missing from this queue.
        </p>
      )}

      {rows.length === 0 && (
        <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No bookings assigned to you yet.
        </p>
      )}

      {upcoming.length > 0 && (
        <>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Upcoming
          </h3>
          <BookingColumns />
          <ul className="divide-y divide-border rounded-b-lg border border-t-0 border-border">
            {upcoming.map((b) => (
              <BookingRow
                key={b.id}
                b={b}
                timezone={timezone}
                disabled={saving || access.loading}
                canEdit={!access.error && access.has("bookings.edit")}
                canCancel={!access.error && access.has("bookings.cancel")}
                feedback={feedback?.id === b.id ? feedback : null}
                onStatus={(status, reason) =>
                  updateBooking({
                    id: b.id,
                    status,
                    expectedVersion: b.operation_version,
                    reason,
                  })
                }
              />
            ))}
          </ul>
        </>
      )}

      {past.length > 0 && (
        <>
          <h3 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Past
          </h3>
          <BookingColumns />
          <ul className="divide-y divide-border rounded-b-lg border border-t-0 border-border">
            {past.slice(0, pastLimit).map((b) => (
              <BookingRow
                key={b.id}
                b={b}
                timezone={timezone}
                disabled={saving || access.loading}
                canEdit={!access.error && access.has("bookings.edit")}
                canCancel={!access.error && access.has("bookings.cancel")}
                feedback={feedback?.id === b.id ? feedback : null}
                onStatus={(status, reason) =>
                  updateBooking({
                    id: b.id,
                    status,
                    expectedVersion: b.operation_version,
                    reason,
                  })
                }
              />
            ))}
          </ul>
          {past.length > pastLimit && (
            <button
              type="button"
              className="workspace-panel__link mt-3"
              onClick={() => setPastLimit((limit) => limit + STAFF_HISTORY_PAGE_SIZE)}
            >
              Show older bookings
            </button>
          )}
        </>
      )}
    </section>
  );
}

function StaffQueueSkeleton() {
  return (
    <section
      className="rounded-xl border border-border bg-card p-6"
      aria-busy="true"
      aria-label="Loading your assigned appointments"
    >
      <div className="h-5 w-28 animate-pulse rounded bg-muted" />
      <div className="mt-5 space-y-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-20 animate-pulse rounded-lg border border-border bg-background"
          />
        ))}
      </div>
    </section>
  );
}

const bookingColumns =
  "lg:grid-cols-[minmax(8rem,1fr)_minmax(7rem,1fr)_minmax(7rem,1fr)_minmax(5rem,0.8fr)_minmax(5rem,0.7fr)_minmax(8rem,1.2fr)]";

function BookingColumns() {
  return (
    <div
      aria-hidden="true"
      className={`hidden gap-3 rounded-t-lg border border-border px-4 py-2 text-xs text-muted-foreground lg:grid ${bookingColumns}`}
    >
      <span>Date &amp; time</span>
      <span>Customer</span>
      <span>Service</span>
      <span>Location</span>
      <span>Status</span>
      <span>Action</span>
    </div>
  );
}

function BookingRow({
  b,
  timezone,
  onStatus,
  disabled,
  canEdit,
  canCancel,
  feedback,
}: {
  b: Awaited<ReturnType<typeof listMyAssignedBookings>>[number];
  timezone: string;
  onStatus: (status: Status, reason?: string) => Promise<void>;
  disabled: boolean;
  canEdit: boolean;
  canCancel: boolean;
  feedback: { text: string; error?: boolean } | null;
}) {
  const when = formatCompanyWhen(b.scheduled_at, timezone);
  const [reason, setReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const hasVersion = Number.isInteger(b.operation_version) && b.operation_version >= 1;
  const actions = canEdit && hasVersion ? operatorNextStatuses(b.status) : [];
  const cancellable = canCancel && hasVersion && canAuthorizedOperatorCancelBooking(b.status);
  return (
    <li className="border-border p-4 text-sm first:border-t lg:first:border-t-0">
      <div
        className={`grid grid-cols-2 items-start gap-3 [overflow-wrap:anywhere] ${bookingColumns}`}
      >
        <div>
          <span className="block text-xs text-muted-foreground lg:hidden">Date &amp; time</span>
          <time dateTime={b.scheduled_at} className="tabular-nums">
            {when.day} · {when.time}
          </time>
        </div>
        <div>
          <span className="block text-xs text-muted-foreground lg:hidden">Customer</span>
          <span data-booking-private className="font-medium">
            {b.customer_name}
          </span>
        </div>
        <div>
          <span className="block text-xs text-muted-foreground lg:hidden">Service</span>
          {b.service?.name || "Booking"}
          {b.service?.duration_minutes ? ` · ${b.service.duration_minutes} min` : ""}
        </div>
        <div>
          <span className="block text-xs text-muted-foreground lg:hidden">Location</span>
          {b.location?.name ?? "—"}
        </div>
        <div>
          <span className="block text-xs text-muted-foreground lg:hidden">Status</span>
          <span className="capitalize">{b.status.replaceAll("_", " ")}</span>
        </div>
        <div className="col-span-2 flex flex-wrap gap-x-3 gap-y-1 lg:col-span-1">
          {actions.map((status) => (
            <button
              key={status}
              type="button"
              className="workspace-panel__link text-left disabled:opacity-50"
              disabled={disabled || showCancel}
              onClick={() => void onStatus(status)}
            >
              {ACTION_LABEL[status]}
            </button>
          ))}
          {cancellable && !showCancel && (
            <button
              type="button"
              className="workspace-panel__link text-left disabled:opacity-50"
              disabled={disabled}
              onClick={() => setShowCancel(true)}
            >
              Cancel appointment
            </button>
          )}
        </div>
      </div>
      {b.notes && (
        <p data-booking-private className="mt-2 text-xs text-muted-foreground">
          {b.notes}
        </p>
      )}
      {cancellable && showCancel && (
        <form
          className="mt-3 grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) void onStatus("cancelled", reason.trim());
          }}
        >
          <label className="grid gap-1">
            Reason for cancellation
            <textarea
              required
              maxLength={500}
              value={reason}
              disabled={disabled}
              className="rounded-md border border-input p-2"
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              disabled={disabled}
              onClick={() => setShowCancel(false)}
            >
              Keep appointment
            </button>
            <button
              type="submit"
              className="workspace-button workspace-button--danger"
              disabled={disabled || !reason.trim()}
            >
              Confirm cancellation
            </button>
          </div>
        </form>
      )}
      {feedback && (
        <p role={feedback.error ? "alert" : "status"} className="mt-2 text-sm">
          {feedback.text}
        </p>
      )}
    </li>
  );
}
