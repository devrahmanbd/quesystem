import { createFileRoute } from "@tanstack/react-router";
/*
 * Signal Meridian bookings workbench: dense operations retain semantic controls,
 * readable status states, and safe mobile containment without changing updates.
 * One shared icon facade keeps schedule, search, status, and view-switcher
 * signals visually coherent across the workspace.
 */
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Calendar, CalendarClock, List, Search, X } from "@/components/icons";
import { listMyBookings, updateBookingStatus } from "@/lib/bookings.functions";
import { ActionAck, useTactileFeedback } from "@/components/workspace-feedback";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_BOOKINGS,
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

function Bookings() {
  const list = useServerFn(listMyBookings);
  const update = useServerFn(updateBookingStatus);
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

  type BookingRow =
    Awaited<ReturnType<typeof listMyBookings>> extends ReadonlyArray<infer R> ? R : never;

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

  if (!isLocalVisualFixture && error) throw error;
  if (!isLocalVisualFixture && isLoading) return <BookingsSkeleton />;

  return (
    <div className="space-y-6">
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
          {(["all", "pending", "confirmed", "completed", "cancelled"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              aria-pressed={statusFilter === status}
              className={`workspace-filter-chip ${statusFilter === status ? "is-active" : ""}`}
            >
              {status === "all" ? "All" : status.replace("_", " ")}
            </button>
          ))}
        </div>
      </section>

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
