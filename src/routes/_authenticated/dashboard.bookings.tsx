import { BookingWaitlist } from "@/components/booking-waitlist";
import { OperatorReschedule } from "@/components/operator-reschedule";
import { createFileRoute } from "@tanstack/react-router";
/*
 * Signal Meridian bookings workbench: dense operations retain semantic controls,
 * readable status states, and safe mobile containment without changing updates.
 * One shared icon facade keeps schedule, search, status, and view-switcher
 * signals visually coherent across the workspace.
 */
import { useServerFn } from "@tanstack/react-start";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Calendar, CalendarClock, List, RefreshCw, Search, X } from "@/components/icons";
import { bookingStaffNames, dayKeyOfIsoInTimezone } from "@/lib/workspace-calendar";
import { refreshBookingWorkspaces, summarizeBookingQueue } from "@/lib/booking-queue";
import { businessTimezoneSentence, companyLocalDateString } from "@/lib/decision-deck";
import { downloadCsv } from "@/lib/download-csv";
import { useRoles } from "@/hooks/use-roles";
import { listLocations } from "@/lib/locations.functions";
import { LOCATIONS_QUERY_KEY, locationLabel, timezoneBanner } from "@/lib/workspace-reliability";
import { listMyServices } from "@/lib/services.functions";
import { listMyStaff } from "@/lib/staff.functions";
import {
  getBookingOperationsSnapshot,
  type BookingOperationsSnapshot,
} from "@/lib/booking-operations.functions";
import {
  getMyCompanyTimezone,
  listMyBookings,
  transitionBookingForOperator,
} from "@/lib/bookings.functions";
import { AppointmentDetailDrawer } from "@/components/decision-deck";
import type { DecisionRunSheetRow } from "@/lib/decision-deck";
import { cancelBookingForAuthorizedOperator } from "@/lib/booking-cancellations.functions";
import {
  canAuthorizedOperatorCancelBooking,
  classifyBookingCancellationFailure,
} from "@/lib/booking-cancellation";
import {
  operatorNextStatuses,
  type BookingLifecycleStatus,
  classifyBookingLifecycleFailure,
} from "@/lib/booking-lifecycle";
import { usePermissions } from "@/hooks/use-permissions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ActionAck, useTactileFeedback } from "@/components/workspace-feedback";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_BOOKINGS,
  LOCAL_VISUAL_BOOKING_OPERATIONS,
  LOCAL_VISUAL_LOCATIONS,
  LOCAL_VISUAL_SERVICES,
  LOCAL_VISUAL_STAFF,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/bookings")({
  component: Bookings,
});

type Status = BookingLifecycleStatus;
const BOOKING_LIST_LIMIT = 100;

/**
 * Booking status display (design direction: colour-coded soft tint + a
 * shape/icon, never colour alone, never a plain native select). The badge
 * is the status display; the "Change status" select beside it is the
 * action, listing only the statuses the booking can move to next.
 */
const STATUS_BADGE: Record<Status, { label: string; icon: string }> = {
  pending: { label: "Pending", icon: "○" },
  confirmed: { label: "Confirmed", icon: "●" },
  completed: { label: "Completed", icon: "✓" },
  cancelled: { label: "Cancelled", icon: "✕" },
  no_show: { label: "No show", icon: "!" },
};

/**
 * Short booking reference: the first 6 of the booking id, the same form
 * the public confirmation page shows ("Reference: f3dedd"). Two bookings
 * at the same slot are distinct bookings — same customer, service, staff,
 * and time — and the reference is what tells them apart. No friendlier
 * reference exists in the data (random UUID, no short-code column).
 */
function bookingReference(id: string): string {
  return `#${String(id ?? "").slice(0, 6)}`;
}

/** When the booking was created, without seconds ("Nov 20, 20:07") — 24-hour,
 * like Today, in the company timezone when known. */
function formatBookedAt(iso: string | null | undefined, timezone?: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone ?? "UTC",
  });
}

/** Directory Date & Time cell: "Dec 13 · 11:00–11:45" in the company
 * timezone, Manrope tabular (never mono — mono is for the reference ID).
 * The end time derives from the service duration; without one, only the
 * start renders. */
function formatBookingWhen(
  scheduledAt: string,
  durationMinutes: number | null | undefined,
  timezone?: string | null,
): string {
  const start = new Date(scheduledAt);
  const zone = timezone ?? "UTC";
  const day = start.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: zone,
  });
  const time = (date: Date) =>
    date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: zone,
    });
  if (typeof durationMinutes === "number" && durationMinutes > 0) {
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    return `${day} · ${time(start)}–${time(end)}`;
  }
  return `${day} · ${time(start)}`;
}

/** Directory Fee cell: the booking's persisted total (total_cents) in the
 * company currency. A zero/absent total means no fee was recorded on the
 * booking — it renders as an em dash, never as the service's current
 * price dressed up as the charged fee. */
function formatBookingFee(totalCents: number | null | undefined, currency: string | null): string {
  if (typeof totalCents !== "number" || totalCents <= 0) return "—";
  if (currency && /^[A-Za-z]{3}$/.test(currency)) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(totalCents / 100);
  }
  return (totalCents / 100).toFixed(2);
}

type BookingRow = Awaited<ReturnType<typeof listMyBookings>>["rows"][number];

/** Status pill: soft semantic tint + shape icon + label, never colour
 * alone. The desktop directory shows the pill only (Stitch hierarchy);
 * lifecycle actions live in the Manage drawer. Mobile cards and the
 * by-day list keep the inline change/cancel controls beside the pill. */
function BookingStatusPill({ booking }: { booking: BookingRow }) {
  const badge = STATUS_BADGE[booking.status as Status] ?? {
    label: (booking.status as string).replace("_", " "),
    icon: "•",
  };
  return (
    <span className={`workspace-status-badge workspace-status-badge--${booking.status}`}>
      <span className="workspace-status-badge__icon" aria-hidden="true">
        {badge.icon}
      </span>
      {badge.label}
    </span>
  );
}

function BookingStatusControl({
  booking,
  onTransition,
  onCancel,
  canCancel,
  isPending,
  disabled,
  className,
}: {
  booking: BookingRow;
  onTransition: (status: Status) => void;
  onCancel: () => void;
  canCancel: boolean;
  isPending: boolean;
  disabled: boolean;
  className: string;
}) {
  // Phase 4 cancellation is absent from the generic lifecycle graph and uses
  // a dedicated confirmed command so it cannot bypass its reason, capability,
  // audit, and durable-work boundary.
  const next = operatorNextStatuses(booking.status as Status);
  const isTerminal = next.length === 0;
  const customer = booking.customer_name || "booking";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <BookingStatusPill booking={booking} />
      {!isTerminal && (
        <select
          value=""
          onChange={(event) => {
            const nextStatus = event.target.value as Status;
            if (nextStatus) onTransition(nextStatus);
          }}
          disabled={disabled}
          aria-busy={isPending || undefined}
          aria-describedby="booking-status-effect"
          aria-label={`Change status for ${customer}`}
          className={className}
        >
          <option value="" disabled>
            Change status
          </option>
          {next.map((status) => (
            <option key={status} value={status}>
              {STATUS_BADGE[status]?.label ?? status.replace("_", " ")}
            </option>
          ))}
        </select>
      )}
      {canCancel && (
        <button
          type="button"
          className="workspace-cancel-button"
          onClick={onCancel}
          // The populated visual fixture may open this dialog to exercise the
          // real destructive-action disclosure, but it can never submit a
          // mutation. Production keeps the normal pending-state disablement.
          disabled={disabled && !isLocalVisualDashboardFixture()}
          aria-label={`Cancel ${booking.customer_name || "booking"}`}
        >
          <span className="workspace-cancel-button__icon" aria-hidden="true">
            ✕
          </span>
          Cancel
        </button>
      )}
    </div>
  );
}

function BookingsSkeleton() {
  return (
    <section className="space-y-6" aria-busy="true" aria-label="Loading bookings">
      <div className="flex items-center justify-between">
        <div className="h-8 w-36 animate-pulse rounded bg-muted" />
        <div className="h-9 w-32 animate-pulse rounded bg-muted" />
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card p-4">
        <div className="space-y-3">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-14 animate-pulse rounded bg-muted" />
          ))}
        </div>
      </div>
    </section>
  );
}

function OperationsUnavailable({ title, message }: { title: string; message: string | null }) {
  return (
    <div className="workspace-booking-operations__unavailable" data-prism-degraded="unavailable">
      <strong>{title}</strong>
      <span>{message ?? "This operational source is temporarily unavailable."}</span>
    </div>
  );
}

function BookingOperationsSummary({
  snapshot,
  error,
  isLoading,
  isRefreshing,
  onRefresh,
  companyTimezone,
}: {
  snapshot: BookingOperationsSnapshot | undefined;
  error: Error | null;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  /** Company timezone for lifecycle times (D2); null while unknown. */
  companyTimezone?: string | null;
}) {
  const message = error?.message ?? "";
  // The server remains authoritative: a staff member who reaches this route
  // receives a 403, and the optional management summary simply stays absent.
  if (/not available for this role/i.test(message)) return null;

  if (error) {
    return (
      <section
        className="workspace-booking-operations workspace-booking-operations--error"
        aria-labelledby="booking-operations-title"
        data-prism-degraded="unavailable"
      >
        <div>
          <h2 id="booking-operations-title">Booking operations</h2>
          <p>Unavailable. No replacement figures are shown.</p>
        </div>
        <button
          type="button"
          className="workspace-button workspace-button--secondary"
          onClick={onRefresh}
          disabled={isRefreshing}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {isRefreshing ? "Refreshing" : "Try again"}
        </button>
      </section>
    );
  }

  if (isLoading || !snapshot) {
    return (
      <section
        className="workspace-booking-operations workspace-booking-operations--loading"
        aria-label="Loading booking operations"
        aria-busy="true"
        data-prism-degraded="loading"
      >
        <div className="workspace-booking-operations__skeleton-heading" />
        <div className="workspace-booking-operations__grid" aria-hidden="true">
          {["lifecycle", "reminders", "follow-ups"].map((key) => (
            <div key={key} className="workspace-booking-operations__skeleton-card" />
          ))}
        </div>
      </section>
    );
  }

  const lifecycle = snapshot.lifecycle;
  const reminders = snapshot.reminders;
  const followUps = snapshot.followUps;
  const hasUnavailableSource =
    lifecycle.status === "unavailable" ||
    reminders.status === "unavailable" ||
    followUps.status === "unavailable";

  return (
    <section
      className="workspace-booking-operations"
      aria-labelledby="booking-operations-title"
      data-prism-degraded={snapshot.partial ? "partial" : undefined}
    >
      <header className="workspace-booking-operations__header">
        <div>
          <h2 id="booking-operations-title">Booking operations</h2>
        </div>
        <button
          type="button"
          className="workspace-button workspace-button--secondary"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh booking operations summary"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {isRefreshing ? "Refreshing" : "Refresh"}
        </button>
      </header>

      {snapshot.partial && (
        <p className="workspace-booking-operations__notice" role="status">
          Some sources unavailable
        </p>
      )}

      <div className="workspace-booking-operations__grid">
        <article className="workspace-booking-operations__card">
          <header>
            <div>
              <h3>Recent lifecycle activity</h3>
            </div>
          </header>
          {lifecycle.status === "unavailable" ? (
            <OperationsUnavailable
              title="Lifecycle activity unavailable"
              message={lifecycle.unavailableReason}
            />
          ) : lifecycle.recent.length ? (
            <ol className="workspace-booking-operations__timeline">
              {lifecycle.recent.map((event, index) => (
                <li key={`${event.occurredAt}-${event.status}-${index}`}>
                  <span className="workspace-booking-operations__event">
                    <span className={`workspace-booking-operations__status is-${event.status}`}>
                      {event.status.replace("_", " ")}
                    </span>
                    <span className="workspace-booking-operations__event-name">
                      {event.customerName || "Customer booking"}
                      {event.serviceName ? ` · ${event.serviceName}` : ""}
                    </span>
                  </span>
                  <time dateTime={event.occurredAt}>
                    {new Date(event.occurredAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                      timeZone: companyTimezone ?? "UTC",
                    })}
                  </time>
                </li>
              ))}
            </ol>
          ) : (
            <p className="workspace-booking-operations__empty">
              No lifecycle activity is available yet.
            </p>
          )}
        </article>

        <article className="workspace-booking-operations__card">
          <header>
            <div>
              <h3>Reminder delivery overview</h3>
            </div>
          </header>
          {reminders.status === "unavailable" ? (
            <OperationsUnavailable
              title="Reminder overview unavailable"
              message={reminders.unavailableReason}
            />
          ) : (
            <>
              <p className="workspace-booking-operations__scope">
                {reminders.total} {reminders.total === 1 ? "reminder" : "reminders"} across{" "}
                {reminders.bookingsWithReminders}{" "}
                {reminders.bookingsWithReminders === 1 ? "booking" : "bookings"}
                {reminders.capped ? " — first 250 shown" : ""}
              </p>
              <dl className="workspace-booking-operations__metrics">
                <div>
                  <dt>Pending</dt>
                  <dd>{reminders.pending}</dd>
                </div>
                <div>
                  <dt>Sent</dt>
                  <dd>{reminders.sent}</dd>
                </div>
                <div>
                  <dt>Failed</dt>
                  <dd>{reminders.failed}</dd>
                </div>
                <div>
                  <dt>Suppressed</dt>
                  <dd>{reminders.suppressed}</dd>
                </div>
                <div>
                  <dt>Cancelled</dt>
                  <dd>{reminders.cancelled}</dd>
                </div>
              </dl>
              {/*
               * Due soon is a DIFFERENT measure from the five reminder-status
               * totals above: a time-window count (scheduled in the next N
               * hours), not a delivery status. Those five totals sum to the
               * total in the scope line; this count overlaps them (a due-soon
               * reminder is also pending, sent, etc.), so it must never sit
               * in the same grid — adding all six figures gave 59 against a
               * total of 47. It lives in its own separated group below the
               * grid, labelled as a different axis, and is not added to the
               * total.
               */}
              <div className="workspace-booking-operations__soon">
                <p className="workspace-booking-operations__soon-label">Due soon</p>
                <p className="workspace-booking-operations__soon-value">
                  <strong>{reminders.scheduledSoon}</strong> scheduled in the next{" "}
                  {reminders.windowHours}h
                </p>
                <p className="workspace-booking-operations__soon-note">
                  These reminders are also counted in the reminder totals above, so this number is
                  not added to the total.
                </p>
              </div>
            </>
          )}
        </article>

        <article className="workspace-booking-operations__card">
          <header>
            <div>
              <h3>Follow-up queue</h3>
            </div>
          </header>
          {followUps.status === "unavailable" ? (
            <OperationsUnavailable
              title="Follow-up overview unavailable"
              message={followUps.unavailableReason}
            />
          ) : (
            <>
              <dl className="workspace-booking-operations__metrics workspace-booking-operations__metrics--three">
                <div>
                  <dt>Open</dt>
                  <dd>{followUps.open}</dd>
                </div>
                <div>
                  <dt>Urgent</dt>
                  <dd>{followUps.urgent}</dd>
                </div>
                <div>
                  <dt>Overdue</dt>
                  <dd>{followUps.overdue}</dd>
                </div>
              </dl>
              <p className="workspace-booking-operations__queue-note">
                {followUps.open === 0 ? "No follow-up work is open." : null}
              </p>
            </>
          )}
        </article>
      </div>

      {hasUnavailableSource && !snapshot.partial && (
        <p className="sr-only">An operational source is unavailable.</p>
      )}
    </section>
  );
}

function BookingFilter({
  label,
  value,
  options,
  onChange,
  error,
  pending,
  allLabel = "All",
  srOnlyLabel = false,
}: {
  label: string;
  value: string;
  options: Array<{ id: string; name: string }>;
  onChange: (value: string) => void;
  error: boolean;
  pending: boolean;
  /** Empty-option text; the directory toolbar reads "All staff" etc. */
  allLabel?: string;
  /** Toolbar selects carry their label accessibly only (Stitch row). */
  srOnlyLabel?: boolean;
}) {
  return (
    <label className={srOnlyLabel ? "ws-bookings-filter" : "grid gap-1 text-xs"}>
      <span className={srOnlyLabel ? "sr-only" : undefined}>{label}</span>
      <select
        aria-label={label}
        className={
          srOnlyLabel
            ? "ws-bookings-filter-select"
            : "min-h-8 max-w-52 rounded-md border border-border bg-card px-2"
        }
        value={value}
        disabled={pending || error}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        <option value="">{error ? "Unavailable" : pending ? "Loading…" : allLabel}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Bookings() {
  const list = useServerFn(listMyBookings);
  const transition = useServerFn(transitionBookingForOperator);
  const cancelForAuthorizedOperator = useServerFn(cancelBookingForAuthorizedOperator);
  const getOperations = useServerFn(getBookingOperationsSnapshot);
  const getTimezone = useServerFn(getMyCompanyTimezone);
  const qc = useQueryClient();
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const { has: hasPermission, loading: permissionsLoading } = usePermissions({
    enabled: !isLocalVisualFixture,
  });
  const { isOwner, isSuperAdmin } = useRoles();
  // The recovery queue resolves its company only for an owner (or a super
  // admin); a staff member who follows the link lands on an "unavailable"
  // surface. The link is a usable destination only for a manager, so it
  // renders only then — the shell's "only usable authorized destinations"
  // rule (verifier D4, related finding).
  const canOpenRecovery = isOwner || isSuperAdmin;
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [selectedDay, setSelectedDay] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [locationId, setLocationId] = useState("");
  const readServices = useServerFn(listMyServices);
  const readProfessionals = useServerFn(listMyStaff);
  const readLocations = useServerFn(listLocations);
  const services = useQuery({
    queryKey: ["booking-filter-services"],
    queryFn: () => readServices(),
    enabled: isOwner && !isLocalVisualFixture,
  });
  const professionals = useQuery({
    queryKey: ["booking-filter-professionals"],
    queryFn: () => readProfessionals(),
    enabled: isOwner && !isLocalVisualFixture,
  });
  const locations = useQuery({
    queryKey: LOCATIONS_QUERY_KEY,
    queryFn: () => readLocations({ data: {} }),
    enabled: isOwner && !isLocalVisualFixture,
  });
  // D15: the drawer path for a pending future booking. Staff Today is
  // today-only and the NEXT card is confirmed-only, so a staff member
  // could not open the drawer for a pending future booking at all; the
  // Bookings rows are the role-safe doorway (the drawer enforces the
  // same actions the role holds). D7: the drawer takes the name from
  // the server-masked row — the real name for the viewer's own
  // appointments, null ("Customer booking") for everyone else. D2:
  // booking times render in the company timezone, labelled.
  const timezoneQuery = useQuery({
    queryKey: ["my-company-timezone"],
    queryFn: () => getTimezone(),
    enabled: !isLocalVisualFixture,
    staleTime: 60_000,
    retry: 1,
  });
  const companyTimezone = timezoneQuery.data?.timezone ?? null;
  // Fee column currency: the company default (bookings carry no currency
  // column). The DEV fixture company is USD (LOCAL_VISUAL_COMPANY).
  const companyCurrency = isLocalVisualFixture ? "USD" : (timezoneQuery.data?.currency ?? null);
  const timezoneSentence = businessTimezoneSentence(companyTimezone);
  const [drawerRow, setDrawerRow] = useState<DecisionRunSheetRow | null>(null);
  const canCancelDrawerBooking = !permissionsLoading && hasPermission("bookings.cancel");
  const openBookingDrawer = (booking: BookingRow) => {
    setDrawerRow({
      id: booking.id,
      customerName: booking.customer_name ?? null,
      scheduledAt: booking.scheduled_at,
      status: booking.status as Status,
      operationVersion:
        typeof booking.operation_version === "number" ? booking.operation_version : null,
      serviceName: booking.service?.name ?? null,
      durationMinutes:
        typeof booking.service?.duration_minutes === "number"
          ? booking.service.duration_minutes
          : null,
      staffDisplayName: bookingStaffNames(booking).join(", ") || null,
      partySize: booking.party_size,
    });
  };
  const {
    data: queuePages,
    error,
    isLoading,
    refetch: refetchBookings,
    hasNextPage: hasMoreBookings,
    fetchNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["my-bookings", selectedDay, statusFilter, serviceId, professionalId, locationId],
    queryFn: ({ pageParam }) =>
      list({
        data: {
          limit: BOOKING_LIST_LIMIT,
          day: selectedDay || undefined,
          status: statusFilter === "all" ? undefined : statusFilter,
          serviceId: serviceId || undefined,
          professionalId: professionalId || undefined,
          locationId: locationId || undefined,
          ...(pageParam ? { cursor: pageParam } : {}),
        },
      }),
    initialPageParam: null as { scheduled_at: string; id: string } | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    retry: 1,
  });
  // The queue is walked page by page in deterministic (scheduled_at, id)
  // order; the flattened rows are the loaded queue so far, and the exact
  // company total rides on every page so the notice below can say
  // "N of M" instead of silently truncating at the first page.
  const rows = useMemo(() => queuePages?.pages.flatMap((page) => page.rows) ?? [], [queuePages]);
  const queueTotal = queuePages?.pages[0]?.total ?? rows.length;
  const visibleRows = isLocalVisualFixture ? LOCAL_VISUAL_BOOKINGS : rows;
  // The drawer must never show a stale snapshot after a mutation refetch:
  // re-derive its status/version/time from the refreshed list row.
  useEffect(() => {
    if (!drawerRow) return;
    const fresh = rows.find((row) => row.id === drawerRow.id);
    if (!fresh) return;
    if (
      fresh.status !== drawerRow.status ||
      fresh.operation_version !== drawerRow.operationVersion ||
      fresh.scheduled_at !== drawerRow.scheduledAt
    ) {
      setDrawerRow({
        ...drawerRow,
        status: fresh.status as Status,
        operationVersion:
          typeof fresh.operation_version === "number" ? fresh.operation_version : null,
        scheduledAt: fresh.scheduled_at,
      });
    }
  }, [rows, drawerRow]);
  const {
    data: queriedOperations,
    error: operationsError,
    isLoading: isOperationsLoading,
    isFetching: isOperationsFetching,
    refetch: refetchOperations,
  } = useQuery({
    queryKey: ["booking-operations"],
    queryFn: () => getOperations(),
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    // The static key otherwise serves the cached snapshot on page re-entry
    // while the filter-keyed bookings table refetches, so Recent lifecycle
    // activity lagged the newest booking. Always refetch on mount.
    refetchOnMount: "always",
    retry: 2,
    retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
  });
  const operationsSnapshot = isLocalVisualFixture
    ? (LOCAL_VISUAL_BOOKING_OPERATIONS as BookingOperationsSnapshot)
    : queriedOperations;
  const [view, setView] = useState<"list" | "calendar">(() => {
    if (typeof window === "undefined") return "list";
    return window.sessionStorage.getItem("que.booking-view") === "calendar" ? "calendar" : "list";
  });
  const [lastUpdate, setLastUpdate] = useState<{ id: string; status: Status } | null>(null);
  const [cancellationTarget, setCancellationTarget] = useState<BookingRow | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const cancellationOperationIdRef = useRef<string | null>(null);
  const feedback = useTactileFeedback();
  const [searchQuery, setSearchQuery] = useState("");
  const [showPastDays, setShowPastDays] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery.trim().toLowerCase());

  useEffect(() => {
    window.sessionStorage.setItem("que.booking-view", view);
  }, [view]);

  const change = useMutation({
    mutationFn: ({
      id,
      status,
      expectedVersion,
    }: {
      id: string;
      status: Status;
      expectedVersion: number;
    }) =>
      transition({
        data: {
          id,
          status,
          expectedVersion,
          operationId: crypto.randomUUID(),
        },
      }),
    onSuccess: (_result, variables) => {
      setLastUpdate(variables);
      // Phase 1.3: every commit action must answer "that is handled" — one
      // tactile acknowledgement per commit, reported to the signal window
      // fire-and-forget. Settled states (completed / cancelled / no_show)
      // render handled; confirmed moves the booking forward and stays a
      // live-state signal instead.
      feedback.acknowledge(
        {
          id: `booking-commit:${variables.id}:${variables.status}`,
          shape: {
            klass: variables.status === "confirmed" ? "live" : "handled",
            kind: "booking",
            objectId: variables.id,
            label: variables.status === "confirmed" ? "booking.confirmed" : "booking.completed",
          },
        },
        `Appointment marked ${variables.status.replace("_", " ")}.`,
      );
      toast.success(`Appointment marked ${variables.status.replace("_", " ")}`);
      void refreshBookingWorkspaces(qc);
    },
    onError: (mutationError) => {
      const kind = classifyBookingLifecycleFailure(
        mutationError instanceof Error ? mutationError.message : undefined,
      );
      if (kind === "conflict") {
        void refetchBookings();
        toast.error(
          "That booking changed elsewhere. The queue is refreshing. Review the new status before trying again.",
        );
      } else if (kind === "forbidden") {
        toast.error("Your role cannot make that lifecycle change.");
      } else if (kind === "invalid") {
        toast.error("That lifecycle change is not allowed from the booking’s current status.");
      } else {
        toast.error("The booking change could not be completed. No customer message was sent.");
      }
    },
  });

  const cancel = useMutation({
    mutationFn: ({
      id,
      expectedVersion,
      operationId,
      reason,
    }: {
      id: string;
      expectedVersion: number;
      operationId: string;
      reason: string;
    }) =>
      cancelForAuthorizedOperator({
        data: { id, expectedVersion, operationId, reason },
      }),
    onSuccess: (result) => {
      setLastUpdate({ id: result.id, status: "cancelled" });
      setCancellationTarget(null);
      setCancellationReason("");
      cancellationOperationIdRef.current = null;
      const workNotice =
        result.cancellation_work_status === "skipped"
          ? "Post-cancellation delivery is disabled."
          : `Post-cancellation work is recorded as ${result.cancellation_work_status}; no delivery worker is included in this release.`;
      feedback.acknowledge(
        {
          id: `booking-cancellation:${result.id}:${result.operation_version}`,
          shape: {
            klass: "handled",
            kind: "booking",
            objectId: result.id,
            label: "booking.cancelled",
          },
        },
        `Appointment cancelled. ${workNotice} No external provider action was sent by this command.`,
      );
      toast.success(`Appointment cancelled. ${workNotice}`);
      void refreshBookingWorkspaces(qc);
    },
    onError: (mutationError) => {
      const kind = classifyBookingCancellationFailure(
        mutationError instanceof Error ? mutationError.message : undefined,
      );
      if (kind === "conflict") {
        setCancellationTarget(null);
        setCancellationReason("");
        cancellationOperationIdRef.current = null;
        void refetchBookings();
        toast.error(
          "That booking changed elsewhere. Review the refreshed queue before trying again.",
        );
      } else if (kind === "forbidden") {
        toast.error("Your role cannot cancel this booking.");
      } else if (kind === "invalid") {
        toast.error("Only pending or confirmed bookings can be cancelled here.");
      } else {
        toast.error(
          "Cancellation was unavailable. No customer message or provider action was sent.",
        );
      }
    },
  });

  const canCancelBooking = (booking: BookingRow) =>
    !permissionsLoading &&
    (isLocalVisualFixture || hasPermission("bookings.cancel")) &&
    canAuthorizedOperatorCancelBooking(booking.status as Status);

  const requestCancellation = (booking: BookingRow) => {
    setCancellationReason("");
    cancellationOperationIdRef.current = crypto.randomUUID();
    setCancellationTarget(booking);
  };

  const closeCancellationDialog = (open: boolean) => {
    if (!open && !cancel.isPending) {
      setCancellationTarget(null);
      setCancellationReason("");
      cancellationOperationIdRef.current = null;
    }
  };

  const submitCancellation = () => {
    // DEV-only fixture evidence must never invoke a server command against a
    // synthetic booking id. The confirmation remains visible but non-mutating.
    if (isLocalVisualFixture) return;
    if (!cancellationTarget) return;
    const reason = cancellationReason.trim();
    if (!reason || reason.length > 500) return;
    cancel.mutate({
      id: cancellationTarget.id,
      expectedVersion: cancellationTarget.operation_version,
      operationId: cancellationOperationIdRef.current ?? crypto.randomUUID(),
      reason,
    });
  };

  const activeFilters = Boolean(
    selectedDay ||
    statusFilter !== "all" ||
    serviceId ||
    professionalId ||
    locationId ||
    deferredSearchQuery,
  );
  const filteredRows = useMemo(() => {
    return (visibleRows as BookingRow[]).filter((booking) => {
      if (statusFilter !== "all" && booking.status !== statusFilter) return false;
      // DEV fixture only: the directory filters run client-side over the
      // specimen rows (production applies them in listMyBookings), so the
      // toolbar behaves identically in captures.
      if (isLocalVisualFixture) {
        if (professionalId && booking.staff_id !== professionalId) return false;
        if (locationId === "unassigned" && booking.location_id) return false;
        if (locationId && locationId !== "unassigned" && booking.location_id !== locationId)
          return false;
        if (serviceId) {
          const serviceName = LOCAL_VISUAL_SERVICES.find(
            (service) => service.id === serviceId,
          )?.name;
          if (booking.service?.name !== serviceName) return false;
        }
        if (
          selectedDay &&
          dayKeyOfIsoInTimezone(booking.scheduled_at, companyTimezone) !== selectedDay
        )
          return false;
      }
      if (!deferredSearchQuery) return true;
      const searchable = [
        booking.customer_name,
        booking.customer_email,
        booking.customer_phone,
        bookingReference(booking.id),
        booking.id.slice(0, 8),
        booking.service?.name,
        ...bookingStaffNames(booking),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return searchable.includes(deferredSearchQuery);
    });
  }, [
    visibleRows,
    statusFilter,
    deferredSearchQuery,
    isLocalVisualFixture,
    professionalId,
    locationId,
    serviceId,
    selectedDay,
    companyTimezone,
  ]);

  const byDay = useMemo(() => {
    const m = new Map<string, BookingRow[]>();
    for (const r of filteredRows) {
      const k = dayKeyOfIsoInTimezone(r.scheduled_at, companyTimezone);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredRows, companyTimezone]);

  const todayKey = companyLocalDateString(companyTimezone, new Date());
  const visibleDayGroups = showPastDays ? byDay : byDay.filter(([day]) => day >= todayKey);
  // The summary counts derive from the same visibleRows the list renders,
  // so they cannot disagree with the list in one render (see booking-queue.ts).
  const queueSummary = useMemo(
    () => summarizeBookingQueue(visibleRows as BookingRow[], todayKey, companyTimezone),
    [visibleRows, todayKey, companyTimezone],
  );

  const staffFilterOptions = isLocalVisualFixture
    ? LOCAL_VISUAL_STAFF.map((person) => ({ id: person.id, name: person.display_name }))
    : (professionals.data ?? []).map((person) => ({
        id: person.id,
        name: person.display_name,
      }));
  const serviceFilterOptions = isLocalVisualFixture
    ? LOCAL_VISUAL_SERVICES.map((service) => ({ id: service.id, name: service.name }))
    : (services.data ?? []);
  const locationFilterOptions = [
    ...(isLocalVisualFixture ? LOCAL_VISUAL_LOCATIONS : (locations.data ?? [])),
    { id: "unassigned", name: "Unassigned" },
  ];
  const locationNameFor = (locationIdValue: string | null | undefined) => {
    const name = (isLocalVisualFixture ? LOCAL_VISUAL_LOCATIONS : (locations.data ?? [])).find(
      (location) => location.id === locationIdValue,
    )?.name;
    // Non-owner surfaces never run the locations lookup; a neutral label is
    // honest there, while owners see pending vs genuinely unavailable.
    if (locationIdValue && !name && !isOwner && !isLocalVisualFixture) return "Location";
    return locationLabel({
      locationId: locationIdValue,
      name,
      lookupSettled: isLocalVisualFixture || locations.isSuccess || locations.isError,
    }).label;
  };

  if (!isLocalVisualFixture && error)
    return (
      <section
        className="workspace-booking-workbench space-y-4"
        aria-labelledby="booking-read-error"
      >
        <h1 className="workspace-display text-3xl font-bold" id="booking-read-error">
          Bookings
        </h1>
        <p role="alert">Bookings could not be loaded.</p>
        <button
          className="workspace-button workspace-button--secondary"
          type="button"
          onClick={() => void refetchBookings()}
        >
          Try again
        </button>
      </section>
    );
  if (!isLocalVisualFixture && timezoneQuery.isPending) return <BookingsSkeleton />;

  return (
    <div className="workspace-booking-workbench ws-bookings-page">
      {/* Stitch directory hierarchy (Task 4): title + summary subtitle,
          Export CSV / New booking end-aligned; the filter card and the
          booking directory follow immediately. Operations, workflow
          routes, and the waitlist live below the directory. */}
      <header className="ws-page-header ws-bookings-header">
        <div className="ws-bookings-header__title">
          <h1 className="workspace-page-title">Bookings</h1>
          <p className="workspace-booking-summary-line" aria-label="Booking summary">
            <span className="workspace-booking-summary-line__segment">
              <span className="workspace-booking-summary-line__count">{filteredRows.length}</span>{" "}
              bookings
            </span>
            <button
              type="button"
              className="workspace-booking-summary-line__segment workspace-booking-summary-line__link"
              onClick={() => setStatusFilter("pending")}
              aria-pressed={statusFilter === "pending"}
            >
              <span className="workspace-booking-summary-line__count">{queueSummary.pending}</span>{" "}
              awaiting confirmation
            </button>
            <button
              type="button"
              className="workspace-booking-summary-line__segment workspace-booking-summary-line__link"
              onClick={() => {
                setStatusFilter("confirmed");
                setView("calendar");
              }}
              aria-pressed={statusFilter === "confirmed" && view === "calendar"}
            >
              <span className="workspace-booking-summary-line__count">
                {queueSummary.confirmedToday}
              </span>{" "}
              confirmed today
            </button>
            <button
              type="button"
              className="workspace-booking-summary-line__segment workspace-booking-summary-line__link"
              onClick={() => setStatusFilter("no_show")}
              aria-pressed={statusFilter === "no_show"}
            >
              <span className="workspace-booking-summary-line__count">{queueSummary.noShow}</span>{" "}
              no-shows to review
            </button>
          </p>
        </div>
        <div className="ws-page-header__pills">
          {isOwner && (
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              disabled={isLoading || hasMoreBookings || filteredRows.length === 0}
              aria-describedby={hasMoreBookings ? "booking-export-limit" : undefined}
              onClick={() =>
                downloadCsv("que-bookings.csv", [
                  [
                    "Reference",
                    "Scheduled at",
                    "Customer",
                    "Service",
                    "Professional",
                    "Location",
                    "Status",
                  ],
                  ...filteredRows.map((row) => [
                    bookingReference(row.id),
                    row.scheduled_at,
                    row.customer_name ?? "",
                    row.service?.name ?? "",
                    bookingStaffNames(row).join(", "),
                    row.location_id ? locationNameFor(row.location_id) : "Unassigned",
                    row.status,
                  ]),
                ])
              }
            >
              Export CSV
            </button>
          )}
          {isOwner && (
            <Link
              to="/dashboard/bookings/new"
              className="workspace-button workspace-button--primary"
            >
              New booking
            </Link>
          )}
        </div>
      </header>

      {isOwner && hasMoreBookings && (
        <p id="booking-export-limit" className="text-xs text-muted-foreground">
          Load all matching records to export the complete result.
        </p>
      )}

      {timezoneBanner({
        isError: timezoneQuery.isError,
        hasLocalSentence: Boolean(timezoneSentence),
      }) === "utc-fallback" ? (
        <p role="status" className="text-sm text-muted-foreground">
          Company time zone could not be loaded. Dates and times are shown in UTC.
        </p>
      ) : timezoneSentence ? (
        <p className="text-xs text-muted-foreground">{timezoneSentence}</p>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {lastUpdate ? `Appointment status saved as ${lastUpdate.status.replace("_", " ")}` : ""}
      </p>
      <AlertDialog open={Boolean(cancellationTarget)} onOpenChange={closeCancellationDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this appointment?</AlertDialogTitle>
            <AlertDialogDescription>
              This changes the booking record and creates an auditable, version-checked operation.
              It does not notify the customer, change a calendar, or trigger a provider action.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label
            className="grid gap-2 text-sm font-medium text-foreground"
            htmlFor="cancellation-reason"
          >
            Reason for cancellation
            <textarea
              id="cancellation-reason"
              value={cancellationReason}
              onChange={(event) => setCancellationReason(event.target.value)}
              maxLength={500}
              disabled={cancel.isPending}
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60"
              aria-describedby="cancellation-reason-hint"
              required
            />
          </label>
          <p id="cancellation-reason-hint" className="text-xs text-muted-foreground">
            Required, up to 500 characters. Share operational context only; do not add unnecessary
            sensitive personal information.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancel.isPending}>Keep booking</AlertDialogCancel>
            <button
              type="button"
              onClick={submitCancellation}
              disabled={isLocalVisualFixture || cancel.isPending || !cancellationReason.trim()}
              className="workspace-cancel-button--solid inline-flex min-h-10 items-center justify-center rounded-md px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
            >
              {cancel.isPending ? "Cancelling…" : "Cancel appointment"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="pointer-events-none fixed right-4 bottom-4 z-50" aria-hidden="true">
        <ActionAck
          activeId={feedback.activeId}
          announced={feedback.announced}
          forActionId={feedback.activeId ?? ""}
          label="Handled"
        />
      </div>

      <section
        className="workspace-booking-controls workspace-control-bar ws-bookings-filters"
        aria-label="Filter bookings"
        data-prism-zone="action-stack"
      >
        <div className="ws-bookings-filters__row">
          <label className="workspace-booking-search ws-bookings-search">
            <Search size={16} strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">Search bookings</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Filter by reference, client, or email…"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear booking search"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </label>
          <label className="ws-bookings-filter">
            <span className="sr-only">Status filter</span>
            <select
              aria-label="Status filter"
              className="ws-bookings-filter-select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.currentTarget.value as Status | "all")}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No-show</option>
            </select>
          </label>
          {isOwner && (
            <BookingFilter
              label="Staff filter"
              value={professionalId}
              onChange={setProfessionalId}
              options={staffFilterOptions}
              error={!isLocalVisualFixture && professionals.isError}
              pending={!isLocalVisualFixture && professionals.isPending}
              allLabel="All staff"
              srOnlyLabel
            />
          )}
          <span className="ws-bookings-filters__showing" role="status">
            {!isLocalVisualFixture && queueTotal > 0 ? (
              <>
                Showing {rows.length} of {queueTotal} bookings
                {activeFilters ? " matching the filters" : ""}.
                {hasMoreBookings && " Search covers the records loaded so far."}
                {hasMoreBookings && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="workspace-panel__link"
                      onClick={() => void fetchNextPage()}
                      disabled={isFetchingNextPage}
                    >
                      {isFetchingNextPage ? "Loading more bookings…" : "Load more bookings"}
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                Showing {filteredRows.length} of {visibleRows.length} bookings
              </>
            )}
          </span>
          <div
            className="workspace-view-switcher"
            role="group"
            aria-label="Booking view"
            data-prism-zone="action-stack"
          >
            <button
              type="button"
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
              className={`workspace-view-switcher__button ${view === "list" ? "is-active" : ""}`}
            >
              <List className="h-4 w-4" aria-hidden="true" /> List
            </button>
            <button
              type="button"
              onClick={() => setView("calendar")}
              aria-pressed={view === "calendar"}
              className={`workspace-view-switcher__button ${view === "calendar" ? "is-active" : ""}`}
            >
              <Calendar className="h-4 w-4" aria-hidden="true" /> By day
            </button>
          </div>
          {/* Recovery left the primary rail with the 5.0.0 restraint, but the
              queue is still the home of released slots and waitlist backfill
              — this contextual link keeps it reachable from the work it
              belongs to instead of orphaning it behind a direct URL. */}
          {canOpenRecovery ? (
            <Link to="/dashboard/recovery" className="workspace-view-switcher__button">
              Recovery queue
            </Link>
          ) : null}
          {isOwner && (
            <details className="ws-bookings-more-filters">
              <summary>More filters</summary>
              <div className="ws-bookings-more-filters__body">
                <label className="grid gap-1 text-xs">
                  Date
                  <input
                    className="min-h-8 rounded-md border border-border bg-card px-2"
                    type="date"
                    value={selectedDay}
                    onChange={(event) => setSelectedDay(event.currentTarget.value)}
                  />
                </label>
                <BookingFilter
                  label="Service"
                  value={serviceId}
                  onChange={setServiceId}
                  options={serviceFilterOptions}
                  error={!isLocalVisualFixture && services.isError}
                  pending={!isLocalVisualFixture && services.isPending}
                />
                <BookingFilter
                  label="Location"
                  value={locationId}
                  onChange={setLocationId}
                  options={locationFilterOptions}
                  error={!isLocalVisualFixture && locations.isError}
                  pending={!isLocalVisualFixture && locations.isPending}
                />
              </div>
            </details>
          )}
        </div>
      </section>

      {!isLocalVisualFixture && isLoading && <p role="status">Loading bookings…</p>}

      <p id="booking-status-effect" className="sr-only">
        Only the permitted next lifecycle states are available. This workflow records an auditable,
        version-checked operation; it does not reschedule, send cancellation messaging, replay
        reminders, or trigger any provider action.
      </p>

      {!isLoading && visibleRows.length === 0 && !activeFilters && (
        <section className="workspace-bookings-empty" aria-labelledby="booking-empty-title">
          <Calendar className="h-[18px] w-[18px]" aria-hidden="true" />
          <div>
            <h2 id="booking-empty-title">No bookings yet</h2>
            <p>Your bookings will appear here as customers schedule with your business.</p>
          </div>
          <Link
            to="/dashboard/calendar"
            search={{ connected: undefined, tab: "calendar" }}
            preload="intent"
            className="workspace-button workspace-button--secondary"
          >
            Plan availability
          </Link>
        </section>
      )}

      {!isLoading && filteredRows.length === 0 && (visibleRows.length > 0 || activeFilters) && (
        <section className="workspace-bookings-empty" aria-labelledby="booking-filter-empty-title">
          <Search className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
          <div>
            <h2 id="booking-filter-empty-title">No bookings match these filters</h2>
            <p>Adjust the filters to see other appointments.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("all");
              setSelectedDay("");
              setServiceId("");
              setProfessionalId("");
              setLocationId("");
            }}
            className="workspace-button workspace-button--secondary"
          >
            Clear filters
          </button>
        </section>
      )}

      {view === "list" && filteredRows.length > 0 && (
        <>
          <div className="workspace-booking-mobile-list md:!hidden" aria-label="Booking list">
            {filteredRows.map((r) => (
              <article
                key={r.id}
                className={`workspace-booking-mobile-card${r.status === "cancelled" ? " workspace-booking-mobile-card--cancelled" : ""}`}
              >
                <div className="workspace-booking-mobile-card__time">
                  <span>When</span>
                  <time dateTime={r.scheduled_at}>
                    {new Date(r.scheduled_at).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                      timeZone: companyTimezone ?? "UTC",
                    })}
                  </time>
                </div>
                <div className="workspace-booking-mobile-card__identity">
                  <p className="workspace-booking-customer">
                    {r.customer_name || "Customer booking"}
                  </p>
                  <span>{r.customer_phone || "Contact unavailable"}</span>
                  <span>
                    {r.service?.name || "Booking"}
                    {bookingStaffNames(r)
                      .map((name) => ` · ${name}`)
                      .join("")}
                    {r.party_size != null && ` · Party of ${r.party_size}`}
                  </span>
                  <span className="workspace-booking-ref">
                    {bookingReference(r.id)} · Booked{" "}
                    {formatBookedAt(r.created_at, companyTimezone)}
                  </span>
                </div>
                <BookingStatusControl
                  booking={r}
                  onTransition={(status) =>
                    change.mutate({ id: r.id, status, expectedVersion: r.operation_version })
                  }
                  onCancel={() => requestCancellation(r)}
                  canCancel={canCancelBooking(r)}
                  isPending={change.isPending && change.variables?.id === r.id}
                  disabled={
                    isLocalVisualFixture ||
                    (change.isPending && change.variables?.id === r.id) ||
                    (cancel.isPending && cancel.variables?.id === r.id)
                  }
                  className="workspace-booking-mobile-card__status workspace-status-change"
                />
                <button
                  type="button"
                  className="workspace-button workspace-button--secondary"
                  onClick={() => openBookingDrawer(r)}
                  aria-label={`View details for ${r.customer_name || "booking"}`}
                >
                  Details
                </button>
              </article>
            ))}
          </div>
          <div
            className="workspace-table workspace-booking-table ws-bookings-directory hidden overflow-hidden rounded-xl border border-border bg-card md:block"
            data-prism-aura="true"
          >
            <table className="w-full text-sm">
              <colgroup>
                <col style={{ width: "10%" }} />
                <col style={{ width: "17%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "11%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th className="px-4 text-left">Reference</th>
                  <th className="px-4 text-left">Client</th>
                  <th className="px-4 text-left">Service</th>
                  <th className="px-4 text-left">Date &amp; Time</th>
                  <th className="px-4 text-left">Staff</th>
                  <th className="px-4 text-left">Fee</th>
                  <th className="px-4 text-left">Status</th>
                  <th className="px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => (
                  <tr
                    key={r.id}
                    className={
                      r.status === "cancelled" ? "workspace-booking-row--cancelled" : undefined
                    }
                  >
                    <td className="ws-bookings-ref px-4">{bookingReference(r.id)}</td>
                    <td className="px-4">
                      <div className="workspace-booking-customer">
                        {r.customer_name || "Customer booking"}
                      </div>
                      <div className="ws-bookings-client-contact">{r.customer_phone || ""}</div>
                    </td>
                    <td className="px-4">
                      {r.service?.name ?? "—"}
                      {isOwner && (
                        <span className="ws-bookings-service-location">
                          {locationNameFor(r.location_id)}
                        </span>
                      )}
                    </td>
                    <td className="ws-bookings-when px-4">
                      {formatBookingWhen(
                        r.scheduled_at,
                        r.service?.duration_minutes,
                        companyTimezone,
                      )}
                    </td>
                    <td className="ws-bookings-staff px-4">
                      {bookingStaffNames(r).join(", ") || "—"}
                      {r.party_size != null && r.party_size > 1 && (
                        <span className="ws-bookings-party">Party of {r.party_size}</span>
                      )}
                    </td>
                    <td className="ws-bookings-fee px-4">
                      {formatBookingFee(r.total_cents, companyCurrency)}
                    </td>
                    <td className="px-4">
                      <BookingStatusPill booking={r} />
                    </td>
                    <td className="px-4 text-right">
                      {r.status === "no_show" && canOpenRecovery ? (
                        <Link
                          to="/dashboard/recovery"
                          className="ws-bookings-manage"
                          aria-label={`Recover booking for ${r.customer_name || "booking"}`}
                        >
                          Recover
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className="ws-bookings-manage"
                          onClick={() => openBookingDrawer(r)}
                          aria-label={`View details for ${r.customer_name || "booking"}`}
                        >
                          Manage
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {view === "calendar" && filteredRows.length > 0 && (
        <section
          className="workspace-day-schedule workspace-data-grid"
          aria-labelledby="day-schedule-title"
          data-prism-aura="true"
        >
          <header className="workspace-day-schedule__header">
            <div>
              <p className="workspace-eyebrow">Schedule timeline</p>
              <h2 id="day-schedule-title">By day</h2>
              <p>
                {visibleDayGroups.reduce((count, [, items]) => count + items.length, 0)}{" "}
                appointments · {visibleDayGroups.length}{" "}
                {visibleDayGroups.length === 1 ? "day" : "days"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPastDays((current) => !current)}
              aria-pressed={showPastDays}
              className="workspace-button workspace-button--secondary"
            >
              <CalendarClock size={16} strokeWidth={1.9} aria-hidden="true" />{" "}
              {showPastDays ? "Hide past days" : "Show past days"}
            </button>
          </header>

          {visibleDayGroups.length ? (
            <div className="workspace-day-schedule__groups">
              {visibleDayGroups.map(([day, items]) => {
                const isToday = day === todayKey;
                return (
                  <section
                    key={day}
                    className="workspace-day-group"
                    aria-labelledby={`booking-day-${day}`}
                  >
                    <header className="workspace-day-group__header">
                      <div>
                        <p className="workspace-eyebrow">{isToday ? "Today" : "Schedule"}</p>
                        <h3 id={`booking-day-${day}`}>
                          {new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
                            weekday: "long",
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })}
                        </h3>
                      </div>
                      <span
                        className="workspace-counter"
                        aria-label={`${items.length} appointments`}
                      >
                        {items.length}
                      </span>
                    </header>
                    <ul className="workspace-day-group__list">
                      {items.map((r) => (
                        <li
                          key={r.id}
                          className={`workspace-day-booking${r.status === "cancelled" ? " workspace-day-booking--cancelled" : ""}`}
                        >
                          <time dateTime={r.scheduled_at} className="workspace-day-booking__time">
                            {new Date(r.scheduled_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                              hourCycle: "h23",
                              timeZone: companyTimezone ?? "UTC",
                            })}
                          </time>
                          <div className="min-w-0 flex-1">
                            <p className="workspace-booking-customer">
                              {r.customer_name || "Customer booking"}
                            </p>
                            <span>
                              {r.service?.name || "Booking"}
                              {bookingStaffNames(r)
                                .map((name) => ` · ${name}`)
                                .join("")}
                              {r.party_size != null && ` · Party of ${r.party_size}`}
                            </span>
                            <span className="workspace-booking-ref">
                              {bookingReference(r.id)} · Booked{" "}
                              {formatBookedAt(r.created_at, companyTimezone)}
                            </span>
                          </div>
                          <BookingStatusControl
                            booking={r}
                            onTransition={(status) =>
                              change.mutate({
                                id: r.id,
                                status,
                                expectedVersion: r.operation_version,
                              })
                            }
                            onCancel={() => requestCancellation(r)}
                            canCancel={canCancelBooking(r)}
                            isPending={change.isPending && change.variables?.id === r.id}
                            disabled={
                              isLocalVisualFixture ||
                              (change.isPending && change.variables?.id === r.id) ||
                              (cancel.isPending && cancel.variables?.id === r.id)
                            }
                            className="workspace-day-booking__status workspace-status-change"
                          />
                          <button
                            type="button"
                            className="workspace-button workspace-button--secondary"
                            onClick={() => openBookingDrawer(r)}
                            aria-label={`View details for ${r.customer_name || "booking"}`}
                          >
                            Details
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="workspace-bookings-empty">
              <CalendarClock size={18} strokeWidth={1.8} aria-hidden="true" />
              <div>
                <h3>No upcoming appointments</h3>
                <p>Show past days to review earlier booking activity.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPastDays(true)}
                className="workspace-button workspace-button--secondary"
              >
                Show past days
              </button>
            </div>
          )}
        </section>
      )}

      <nav className="workspace-booking-attention__routes" aria-label="Booking workflow context">
        <Link
          to="/dashboard/calendar"
          search={{ connected: undefined, tab: "calendar" }}
          preload="intent"
        >
          Calendar
        </Link>
        {isOwner && (
          <Link to="/dashboard/availability" preload="intent">
            Availability
          </Link>
        )}
      </nav>

      <BookingOperationsSummary
        snapshot={operationsSnapshot}
        error={operationsError instanceof Error ? operationsError : null}
        isLoading={!isLocalVisualFixture && isOperationsLoading}
        isRefreshing={!isLocalVisualFixture && isOperationsFetching}
        onRefresh={() => void refetchOperations()}
        companyTimezone={companyTimezone}
      />

      {isOwner &&
        !permissionsLoading &&
        hasPermission("bookings.view") &&
        !isLocalVisualFixture && <BookingWaitlist timezone={companyTimezone} />}
      <AppointmentDetailDrawer
        extraActions={
          drawerRow &&
          !permissionsLoading &&
          hasPermission("bookings.edit") &&
          !isLocalVisualFixture &&
          typeof drawerRow.operationVersion === "number" &&
          (drawerRow.status === "pending" || drawerRow.status === "confirmed") ? (
            <OperatorReschedule
              key={drawerRow.id}
              id={drawerRow.id}
              timezone={companyTimezone}
              expectedVersion={drawerRow.operationVersion}
              scheduledAt={drawerRow.scheduledAt}
              onStale={() => setDrawerRow(null)}
              onSaved={() => setDrawerRow(null)}
            />
          ) : undefined
        }
        row={drawerRow}
        canCancel={canCancelDrawerBooking}
        canTransition={hasPermission("bookings.edit")}
        permissionsLoaded={!permissionsLoading}
        isLocalVisualFixture={isLocalVisualFixture}
        companyTimezone={companyTimezone}
        onClose={() => setDrawerRow(null)}
        onMutated={() => {
          void refreshBookingWorkspaces(qc);
        }}
      />
    </div>
  );
}
