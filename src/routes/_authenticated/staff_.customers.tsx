import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { TeamShell } from "@/components/team-shell";
import { getMyCompanyTimezone } from "@/lib/bookings.functions";
import { listWorkspaceCustomers } from "@/lib/customers.functions";
import { formatCompanyWhen } from "@/lib/decision-deck";

export const Route = createFileRoute("/_authenticated/staff_/customers")({
  component: StaffCustomers,
  head: () => ({ meta: [{ title: "Customers | QUE" }] }),
});

function StaffCustomers() {
  const list = useServerFn(listWorkspaceCustomers);
  const readTimezone = useServerFn(getMyCompanyTimezone);
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string>();
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1);
  const query = useQuery({
    queryKey: ["workspace-customers", "staff", search.trim(), cursor],
    queryFn: () =>
      list({ data: { ownOnly: true, search: search.trim() || undefined, cursor, limit: 30 } }),
  });
  const zone = useQuery({ queryKey: ["my-company-timezone"], queryFn: () => readTimezone() });
  const timezone = zone.data?.timezone ?? "UTC";
  const envelope = query.data?.scope === "own" ? query.data : null;
  const selected = envelope?.customers.find(({ key }) => key === selectedKey);
  const when = (timestamp: string) => {
    const formatted = formatCompanyWhen(timestamp, timezone);
    return `${formatted.day} · ${formatted.time}`;
  };

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4" aria-labelledby="staff-customers-title">
        <h1 id="staff-customers-title" className="border-b border-border pb-3 text-2xl font-light">
          Customers
        </h1>
        <label className="grid max-w-sm gap-1 text-sm">
          Search customers
          <input
            type="search"
            maxLength={120}
            className="min-h-10 rounded-md border border-border bg-card px-3"
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setSelectedKey(undefined);
              setPages([]);
            }}
          />
        </label>
        {query.isPending || zone.isPending ? (
          <p role="status">Loading your customers…</p>
        ) : query.isError || zone.isError ? (
          <div role="alert">
            <p>Your customers could not be loaded.</p>
            <button
              type="button"
              className="workspace-panel__link"
              onClick={() => void Promise.all([query.refetch(), zone.refetch()])}
            >
              Try again
            </button>
          </div>
        ) : !envelope ? (
          <p>This page requires a linked staff profile.</p>
        ) : (
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-3">
              {envelope.truncated && (
                <p role="status">Older bookings may be missing from these results.</p>
              )}
              <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                {envelope.customers.map((customer) => (
                  <li key={customer.key}>
                    <button
                      type="button"
                      aria-pressed={selectedKey === customer.key}
                      className="grid w-full min-w-0 gap-2 px-4 py-3 text-left text-sm hover:bg-muted sm:grid-cols-[minmax(0,1fr)_auto]"
                      onClick={() => setSelectedKey(customer.key)}
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <strong className="block">{customer.displayName}</strong>
                        <span className="text-muted-foreground">
                          {customer.email || customer.phone || "Contact unavailable"}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {customer.bookingCount}{" "}
                        {customer.bookingCount === 1 ? "booking" : "bookings"} with you
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {envelope.customers.length === 0 && <p>No customers match this search.</p>}
              {(pages.length > 0 || envelope.nextCursor) && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="workspace-button workspace-button--secondary"
                    disabled={!pages.length}
                    onClick={() => {
                      setPages((current) => current.slice(0, -1));
                      setSelectedKey(undefined);
                    }}
                  >
                    Previous page
                  </button>
                  <button
                    type="button"
                    className="workspace-button workspace-button--secondary"
                    disabled={!envelope.nextCursor}
                    onClick={() => {
                      const next = envelope.nextCursor;
                      if (next) {
                        setPages((current) => [...current, next]);
                        setSelectedKey(undefined);
                      }
                    }}
                  >
                    Next page
                  </button>
                </div>
              )}
            </div>
            {selected && (
              <section
                aria-labelledby="staff-customer-detail"
                className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4 [overflow-wrap:anywhere]"
              >
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="staff-customer-detail" className="font-medium">
                    {selected.displayName}
                  </h2>
                  <button
                    type="button"
                    className="workspace-panel__link"
                    onClick={() => setSelectedKey(undefined)}
                  >
                    Close details
                  </button>
                </header>
                <dl className="space-y-1 text-sm">
                  <div>
                    <dt>Next appointment</dt>
                    <dd>
                      {selected.nextBookingAt ? when(selected.nextBookingAt) : "None scheduled"}
                    </dd>
                  </div>
                  <div>
                    <dt>Last visit</dt>
                    <dd>{selected.lastVisitAt ? when(selected.lastVisitAt) : "No past visit"}</dd>
                  </div>
                </dl>
                <h3 className="text-sm font-medium">Recent appointments with you</h3>
                <ul className="divide-y divide-border text-sm">
                  {selected.recentBookings.map((booking) => (
                    <li key={booking.id} className="grid gap-1 py-2">
                      <time dateTime={booking.scheduledAt}>{when(booking.scheduledAt)}</time>
                      <span>
                        {booking.serviceName || "Appointment"} ·{" "}
                        {booking.status.replaceAll("_", " ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </section>
    </TeamShell>
  );
}
