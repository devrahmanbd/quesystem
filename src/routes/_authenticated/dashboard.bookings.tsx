import { createFileRoute } from "@tanstack/react-router";
/*
 * Signal Meridian bookings workbench: dense operations retain semantic controls,
 * readable status states, and safe mobile containment without changing updates.
 * One shared icon facade keeps schedule, search, status, and view-switcher
 * signals visually coherent across the workspace.
 */
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Bell,
  Calendar,
  CalendarClock,
  CalendarRange,
  List,
  ListTodo,
  RefreshCw,
  Search,
  Users,
  X,
} from "@/components/icons";
import {
  getBookingOperationsSnapshot,
  type BookingOperationsSnapshot,
} from "@/lib/booking-operations.functions";
import { listMyBookings, updateBookingStatus } from "@/lib/bookings.functions";
import { ActionAck, useTactileFeedback } from "@/components/workspace-feedback";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_BOOKINGS,
  LOCAL_VISUAL_BOOKING_OPERATIONS,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/bookings")({
  component: Bookings,
});

const STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;
type Status = (typeof STATUSES)[number];

const statusStyle: Record<Status, string> = {
  pending: "workspace-status-select workspace-status-select--pending",
  confirmed: "workspace-status-select workspace-status-select--confirmed",
  completed: "workspace-status-select workspace-status-select--completed",
  cancelled: "workspace-status-select workspace-status-select--cancelled",
  no_show: "workspace-status-select workspace-status-select--no-show",
};

type BookingRow =
  Awaited<ReturnType<typeof listMyBookings>> extends ReadonlyArray<infer R> ? R : never;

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
}: {
  snapshot: BookingOperationsSnapshot | undefined;
  error: Error | null;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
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
          <p className="workspace-eyebrow">Read-only operations visibility</p>
          <h2 id="booking-operations-title">Booking operations</h2>
          <p>
            The operations summary could not load. No replacement figures are shown while the source
            is unavailable.
          </p>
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
          <p className="workspace-eyebrow">Read-only operations visibility</p>
          <h2 id="booking-operations-title">Booking operations</h2>
          <p>
            A bounded, identity-free signal across lifecycle activity, reminder delivery, and
            follow-up work. This view cannot send, replay, or change anything.
          </p>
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
          Some operational sources are unavailable. Available figures are current; unavailable
          sections are not estimated.
        </p>
      )}

      <div className="workspace-booking-operations__grid">
        <article className="workspace-booking-operations__card">
          <header>
            <span className="workspace-booking-operations__glyph" aria-hidden="true">
              <Activity className="h-4 w-4" />
            </span>
            <div>
              <h3>Recent lifecycle activity</h3>
              <p>Latest {12} status changes, without booking or customer details.</p>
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
                  <span className={`workspace-booking-operations__status is-${event.status}`}>
                    {event.status.replace("_", " ")}
                  </span>
                  <time dateTime={event.occurredAt}>
                    {new Date(event.occurredAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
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
            <span className="workspace-booking-operations__glyph" aria-hidden="true">
              <Bell className="h-4 w-4" />
            </span>
            <div>
              <h3>Reminder delivery overview</h3>
              <p>Aggregate delivery states only; no recipient or provider information.</p>
            </div>
          </header>
          {reminders.status === "unavailable" ? (
            <OperationsUnavailable
              title="Reminder overview unavailable"
              message={reminders.unavailableReason}
            />
          ) : (
            <dl className="workspace-booking-operations__metrics">
              <div>
                <dt>Scheduled in {reminders.windowHours}h</dt>
                <dd>{reminders.scheduledSoon}</dd>
              </div>
              <div>
                <dt>Pending</dt>
                <dd>{reminders.pending}</dd>
              </div>
              <div>
                <dt>Failed</dt>
                <dd>{reminders.failed}</dd>
              </div>
              <div>
                <dt>Suppressed</dt>
                <dd>{reminders.suppressed}</dd>
              </div>
            </dl>
          )}
        </article>

        <article className="workspace-booking-operations__card">
          <header>
            <span className="workspace-booking-operations__glyph" aria-hidden="true">
              <ListTodo className="h-4 w-4" />
            </span>
            <div>
              <h3>Follow-up queue</h3>
              <p>Workload counts by governed task type, never task content or assignees.</p>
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
                {followUps.open === 0
                  ? "No follow-up work is open."
                  : "Counts include open and in-progress follow-up work."}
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

function Bookings() {
  const list = useServerFn(listMyBookings);
  const update = useServerFn(updateBookingStatus);
  const getOperations = useServerFn(getBookingOperationsSnapshot);
  const qc = useQueryClient();
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const {
    data: rows = [],
    error,
    isLoading,
  } = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => list(),
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    retry: 1,
  });
  const visibleRows = isLocalVisualFixture ? LOCAL_VISUAL_BOOKINGS : rows;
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
    retry: 0,
  });
  const operationsSnapshot = isLocalVisualFixture
    ? (LOCAL_VISUAL_BOOKING_OPERATIONS as BookingOperationsSnapshot)
    : queriedOperations;
  const [view, setView] = useState<"list" | "calendar">(() => {
    if (typeof window === "undefined") return "list";
    return window.sessionStorage.getItem("que.booking-view") === "calendar" ? "calendar" : "list";
  });
  const [lastUpdate, setLastUpdate] = useState<{ id: string; status: Status } | null>(null);
  const feedback = useTactileFeedback();
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showPastDays, setShowPastDays] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery.trim().toLowerCase());

  useEffect(() => {
    window.sessionStorage.setItem("que.booking-view", view);
  }, [view]);

  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) =>
      update({ data: { id, status } }),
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
      void Promise.all([
        qc.invalidateQueries({ queryKey: ["my-bookings"] }),
        qc.invalidateQueries({ queryKey: ["owner-workspace-pulse"] }),
        qc.invalidateQueries({ queryKey: ["workspace-workline"] }),
      ]);
    },
    onError: () => toast.error("We couldn’t update that appointment. Please try again."),
  });

  const filteredRows = useMemo(() => {
    return (visibleRows as BookingRow[]).filter((booking) => {
      if (statusFilter !== "all" && booking.status !== statusFilter) return false;
      if (!deferredSearchQuery) return true;
      const searchable = [
        booking.customer_name,
        booking.customer_email,
        booking.customer_phone,
        booking.service?.name,
        booking.staff?.display_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return searchable.includes(deferredSearchQuery);
    });
  }, [visibleRows, statusFilter, deferredSearchQuery]);

  const byDay = useMemo(() => {
    const m = new Map<string, BookingRow[]>();
    for (const r of filteredRows) {
      const k = new Date(r.scheduled_at).toISOString().slice(0, 10);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredRows]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const visibleDayGroups = showPastDays ? byDay : byDay.filter(([day]) => day >= todayKey);
  const queueSummary = useMemo(() => {
    const factualRows = visibleRows as BookingRow[];
    const pending = factualRows.filter((booking) => booking.status === "pending").length;
    const noShow = factualRows.filter((booking) => booking.status === "no_show").length;
    const confirmedToday = factualRows.filter(
      (booking) =>
        booking.status === "confirmed" &&
        new Date(booking.scheduled_at).toISOString().slice(0, 10) === todayKey,
    ).length;

    return { pending, noShow, confirmedToday };
  }, [visibleRows, todayKey]);

  if (!isLocalVisualFixture && error) throw error;
  if (!isLocalVisualFixture && isLoading) return <BookingsSkeleton />;

  return (
    <div className="workspace-booking-workbench space-y-6">
      <header className="workspace-bookings-header workspace-bookings-header--atlas">
        <div>
          <p className="workspace-eyebrow">Operations</p>
          <h1 className="workspace-display mt-1 text-3xl font-bold text-[var(--ws-ink)]">
            Bookings{" "}
            <span className="font-mono text-base font-semibold text-[var(--ws-muted)]">
              {filteredRows.length}
            </span>
          </h1>
          <p className="mt-2 text-sm text-[var(--ws-muted)]">
            Search, review, and update your upcoming booking workload.
          </p>
        </div>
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
      </header>

      <p className="sr-only" role="status" aria-live="polite">
        {lastUpdate ? `Appointment status saved as ${lastUpdate.status.replace("_", " ")}` : ""}
      </p>
      <div className="pointer-events-none fixed right-4 bottom-4 z-50" aria-hidden="true">
        <ActionAck
          activeId={feedback.activeId}
          announced={feedback.announced}
          forActionId={feedback.activeId ?? ""}
          label="Handled"
        />
      </div>

      <section className="workspace-booking-attention" aria-labelledby="booking-attention-title">
        <div className="workspace-booking-attention__lead">
          <div className="workspace-booking-attention__glyph" aria-hidden="true">
            <CalendarRange className="h-5 w-5" />
          </div>
          <div>
            <p className="workspace-eyebrow">Operator queue</p>
            <h2 id="booking-attention-title">Move the next appointment forward</h2>
            <p>
              These are live booking states from your current workspace queue. A status change is
              saved immediately and confirmed in this page.
            </p>
          </div>
        </div>

        <div
          className="workspace-booking-attention__signals"
          aria-label="Booking attention summary"
        >
          <button
            type="button"
            className="workspace-booking-signal workspace-booking-signal--pending"
            onClick={() => setStatusFilter("pending")}
            aria-pressed={statusFilter === "pending"}
          >
            <span className="workspace-booking-signal__icon" aria-hidden="true">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <span>
              <strong>{queueSummary.pending}</strong>
              <small>Awaiting confirmation</small>
            </span>
          </button>
          <button
            type="button"
            className="workspace-booking-signal workspace-booking-signal--today"
            onClick={() => {
              setStatusFilter("confirmed");
              setView("calendar");
            }}
            aria-pressed={statusFilter === "confirmed" && view === "calendar"}
          >
            <span className="workspace-booking-signal__icon" aria-hidden="true">
              <CalendarClock className="h-4 w-4" />
            </span>
            <span>
              <strong>{queueSummary.confirmedToday}</strong>
              <small>Confirmed today</small>
            </span>
          </button>
          <button
            type="button"
            className="workspace-booking-signal workspace-booking-signal--followup"
            onClick={() => setStatusFilter("no_show")}
            aria-pressed={statusFilter === "no_show"}
          >
            <span className="workspace-booking-signal__icon" aria-hidden="true">
              <Users className="h-4 w-4" />
            </span>
            <span>
              <strong>{queueSummary.noShow}</strong>
              <small>No-shows to review</small>
            </span>
          </button>
        </div>

        <nav className="workspace-booking-attention__routes" aria-label="Booking workflow context">
          <span>Schedule context</span>
          <Link to="/dashboard/calendar" preload="intent">
            Calendar
          </Link>
          <Link to="/dashboard/staff-overrides" preload="intent">
            Staff exceptions
          </Link>
        </nav>
      </section>

      <BookingOperationsSummary
        snapshot={operationsSnapshot}
        error={operationsError instanceof Error ? operationsError : null}
        isLoading={!isLocalVisualFixture && isOperationsLoading}
        isRefreshing={!isLocalVisualFixture && isOperationsFetching}
        onRefresh={() => void refetchOperations()}
      />

      <section
        className="workspace-booking-controls workspace-control-bar"
        aria-label="Filter bookings"
        data-prism-zone="action-stack"
      >
        <label className="workspace-booking-search">
          <Search size={17} strokeWidth={1.9} aria-hidden="true" />
          <span className="sr-only">Search bookings</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search customer, service, or staff"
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
        <div className="workspace-filter-chips" role="group" aria-label="Booking status filter">
          {(["all", "pending", "confirmed", "completed", "cancelled", "no_show"] as const).map(
            (status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                aria-pressed={statusFilter === status}
                className={`workspace-filter-chip ${statusFilter === status ? "is-active" : ""}`}
              >
                {status === "all" ? "All" : status.replace("_", " ")}
              </button>
            ),
          )}
        </div>
      </section>

      <p id="booking-status-effect" className="workspace-booking-status-guidance">
        Choose an existing status to update the appointment now. Rescheduling, cancellation
        messaging, reminder replay, and bulk changes are managed through separate governed workflows
        and are not changed here.
      </p>

      {visibleRows.length === 0 && (
        <section className="workspace-bookings-empty" aria-labelledby="booking-empty-title">
          <Calendar className="h-5 w-5" aria-hidden="true" />
          <div>
            <h2 id="booking-empty-title">No bookings yet</h2>
            <p>Your bookings will appear here as customers schedule with your business.</p>
          </div>
        </section>
      )}

      {visibleRows.length > 0 && filteredRows.length === 0 && (
        <section className="workspace-bookings-empty" aria-labelledby="booking-filter-empty-title">
          <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <div>
            <h2 id="booking-filter-empty-title">No bookings match these filters</h2>
            <p>Adjust the search or status filter to see other appointments.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("all");
            }}
            className="workspace-button workspace-button--secondary"
          >
            Clear filters
          </button>
        </section>
      )}

      {view === "list" && filteredRows.length > 0 && (
        <>
          <div className="workspace-booking-mobile-list md:hidden" aria-label="Booking list">
            {filteredRows.map((r) => (
              <article key={r.id} className="workspace-booking-mobile-card">
                <div className="workspace-booking-mobile-card__time">
                  <span>When</span>
                  <time dateTime={r.scheduled_at}>{new Date(r.scheduled_at).toLocaleString()}</time>
                </div>
                <div className="workspace-booking-mobile-card__identity">
                  <p>{r.customer_name || "Customer booking"}</p>
                  <span>{r.customer_email || r.customer_phone || "Contact unavailable"}</span>
                  <span>
                    {r.service?.name || "Booking"}
                    {r.staff ? ` · ${r.staff.display_name}` : ""}
                  </span>
                </div>
                <select
                  value={r.status}
                  onChange={(e) => change.mutate({ id: r.id, status: e.target.value as Status })}
                  disabled={
                    isLocalVisualFixture || (change.isPending && change.variables?.id === r.id)
                  }
                  aria-busy={(change.isPending && change.variables?.id === r.id) || undefined}
                  aria-describedby="booking-status-effect"
                  aria-label={`${isLocalVisualFixture ? "Preview status for" : "Update status for"} ${r.customer_name || "booking"}`}
                  className={`workspace-booking-mobile-card__status ${statusStyle[r.status as Status]}`}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </article>
            ))}
          </div>
          <div
            className="workspace-table workspace-booking-table hidden overflow-hidden rounded-xl border border-border bg-card md:block"
            data-prism-aura="true"
          >
            <table className="min-w-[48rem] w-full text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-left">When</th>
                  <th className="px-4 py-3 text-left">Customer</th>
                  <th className="px-4 py-3 text-left">Service</th>
                  <th className="px-4 py-3 text-left">Staff</th>
                  <th className="px-4 py-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {new Date(r.scheduled_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div>{r.customer_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.customer_email || r.customer_phone || ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">{r.service?.name ?? "—"}</td>
                    <td className="px-4 py-3">{r.staff?.display_name ?? "—"}</td>
                    <td className="px-4 py-3">
                      <select
                        value={r.status}
                        onChange={(e) =>
                          change.mutate({ id: r.id, status: e.target.value as Status })
                        }
                        disabled={
                          isLocalVisualFixture ||
                          (change.isPending && change.variables?.id === r.id)
                        }
                        aria-busy={(change.isPending && change.variables?.id === r.id) || undefined}
                        aria-describedby="booking-status-effect"
                        aria-label={`${isLocalVisualFixture ? "Preview status for" : "Update status for"} ${r.customer_name || "booking"}`}
                        className={`min-h-9 rounded-md border-0 px-2 py-1 text-xs font-medium disabled:cursor-wait disabled:opacity-60 ${statusStyle[r.status as Status]}`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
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
                appointments across {visibleDayGroups.length}{" "}
                {visibleDayGroups.length === 1 ? "day" : "days"}.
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
                        <li key={r.id} className="workspace-day-booking">
                          <time dateTime={r.scheduled_at} className="workspace-day-booking__time">
                            {new Date(r.scheduled_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </time>
                          <div className="min-w-0 flex-1">
                            <p>{r.customer_name || "Customer booking"}</p>
                            <span>
                              {r.service?.name || "Booking"}
                              {r.staff ? ` · ${r.staff.display_name}` : ""}
                            </span>
                          </div>
                          <select
                            value={r.status}
                            onChange={(event) =>
                              change.mutate({ id: r.id, status: event.target.value as Status })
                            }
                            disabled={change.isPending && change.variables?.id === r.id}
                            aria-busy={
                              (change.isPending && change.variables?.id === r.id) || undefined
                            }
                            aria-describedby="booking-status-effect"
                            aria-label={`Update status for ${r.customer_name || "booking"}`}
                            className={`workspace-day-booking__status ${statusStyle[r.status as Status]}`}
                          >
                            {STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status.replace("_", " ")}
                              </option>
                            ))}
                          </select>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="workspace-bookings-empty">
              <CalendarClock size={20} strokeWidth={1.8} aria-hidden="true" />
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
    </div>
  );
}
