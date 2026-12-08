import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { TeamShell } from "@/components/team-shell";
import { getManagerOverview, getMyManagerScopes } from "@/lib/manager-workspace.functions";
import { formatBookingTime } from "@/lib/workspace-calendar";

export const Route = createFileRoute("/_authenticated/manager")({
  component: ManagerOverviewPage,
  head: () => ({ meta: [{ title: "Manager Dashboard | QUE" }] }),
});

function ManagerOverviewPage() {
  const read = useServerFn(getMyManagerScopes);
  const scopes = useQuery({ queryKey: ["manager-scopes"], queryFn: () => read() });
  const [workspace, setWorkspace] = useState("");
  const access = scopes.data?.find((scope) => scope.company_id === workspace) ?? scopes.data?.[0];

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h1 className="text-2xl font-light">
              {access?.scope === "company" ? "Company Overview" : "Branch Overview"}
            </h1>
            {access && (
              <p className="text-sm text-muted-foreground">
                {access.location_name ?? access.company_name}
              </p>
            )}
          </div>
          {!!scopes.data && scopes.data.length > 1 && (
            <label className="grid gap-1 text-sm">
              Workspace
              <select
                className="rounded-md border border-border bg-card px-2 py-1"
                value={access?.company_id}
                onChange={(event) => setWorkspace(event.currentTarget.value)}
              >
                {scopes.data.map((scope) => (
                  <option key={scope.company_id} value={scope.company_id}>
                    {scope.company_name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        {scopes.isPending && <p role="status">Loading manager access…</p>}
        {scopes.isError && (
          <div role="alert">
            <p>Manager access could not be loaded.</p>
            <button
              type="button"
              className="workspace-panel__link"
              onClick={() => void scopes.refetch()}
            >
              Try again
            </button>
          </div>
        )}
        {scopes.isSuccess && !access && (
          <p role="status">There is no active Manager assignment on this account.</p>
        )}
        {access && (
          <ManagerOverview companyId={access.company_id} timezone={access.timezone ?? "UTC"} />
        )}
      </section>
    </TeamShell>
  );
}

function ManagerOverview({ companyId, timezone }: { companyId: string; timezone: string }) {
  const read = useServerFn(getManagerOverview);
  const overview = useQuery({
    queryKey: ["manager-overview", companyId],
    queryFn: () => read({ data: { companyId } }),
  });
  if (overview.isPending) return <p role="status">Loading today’s appointments…</p>;
  if (overview.isError) {
    return (
      <div role="alert">
        <p>Today’s appointments could not be loaded.</p>
        <button
          type="button"
          className="workspace-panel__link"
          onClick={() => void overview.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }
  const { day, total, statuses, services, bookings } = overview.data;
  const attention = statuses.pending ?? 0;
  return (
    <>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <section className="space-y-2 rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">Today's bookings</h2>
          <p className="text-xl tabular-nums">{total}</p>
          <time className="text-xs text-muted-foreground" dateTime={day}>
            {day}
          </time>
        </section>
        <section className="space-y-2 rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">Booking activity</h2>
          {total === 0 ? (
            <p className="text-sm text-muted-foreground">No activity today.</p>
          ) : (
            <dl className="space-y-1 text-sm">
              {Object.entries(statuses).map(([status, count]) => (
                <div className="flex justify-between gap-2" key={status}>
                  <dt className="capitalize">{status.replaceAll("_", " ")}</dt>
                  <dd className="tabular-nums">{count}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
        <section className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-medium">Bookings by service</h2>
          {!services.length ? (
            <p className="text-sm text-muted-foreground">No services booked today.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {services.map(({ service, count }) => (
                <li key={service} className="flex justify-between gap-2">
                  <span className="[overflow-wrap:anywhere]">{service}</span>
                  <span className="tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-medium">Upcoming appointments today</h2>
        {!bookings.length ? (
          <p className="text-sm text-muted-foreground">No more appointments scheduled for today.</p>
        ) : (
          <ul className="divide-y divide-border">
            {bookings.map((booking) => (
              <li
                key={booking.id}
                className="flex min-w-0 flex-wrap justify-between gap-2 py-2 text-sm"
              >
                <span className="[overflow-wrap:anywhere]">
                  {booking.customer_name ?? "Customer booking"} · {booking.service}
                </span>
                <time dateTime={booking.scheduled_at}>
                  {formatBookingTime(booking.scheduled_at, timezone)}
                </time>
                <span className="capitalize">{booking.status.replaceAll("_", " ")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-medium">Items needing attention</h2>
        <p className="text-sm">
          {attention
            ? `${attention} awaiting confirmation`
            : "No bookings awaiting confirmation today."}
        </p>
      </section>
    </>
  );
}
