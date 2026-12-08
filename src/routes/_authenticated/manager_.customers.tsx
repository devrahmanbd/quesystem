import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ManagerScopePage } from "@/components/manager-scope-page";
import { listManagerCustomers } from "@/lib/manager-workspace.functions";
import { formatCompanyWhen } from "@/lib/decision-deck";

export const Route = createFileRoute("/_authenticated/manager_/customers")({
  component: () => (
    <ManagerScopePage title="Customers">
      {(scope) => (
        <Customers
          key={scope.company_id}
          companyId={scope.company_id}
          timezone={scope.timezone ?? "UTC"}
        />
      )}
    </ManagerScopePage>
  ),
});

function Customers({ companyId, timezone }: { companyId: string; timezone: string }) {
  const lookup = useServerFn(listManagerCustomers);
  const result = useQuery({
    queryKey: ["manager-customers", companyId],
    queryFn: () => lookup({ data: { companyId } }),
  });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("");
  if (result.isPending) return <p role="status">Loading customers…</p>;
  if (result.isError)
    return (
      <div role="alert">
        <p>Customers could not be loaded.</p>
        <button
          className="workspace-panel__link"
          type="button"
          onClick={() => void result.refetch()}
        >
          Try again
        </button>
      </div>
    );

  const term = search.trim().toLowerCase();
  const matches = result.data.customers.filter((customer) =>
    [customer.displayName, customer.email, customer.phone].some((value) =>
      value?.toLowerCase().includes(term),
    ),
  );
  const current = matches.find((customer) => customer.key === selected);
  const currentPage = matches.slice(page * 20, (page + 1) * 20);
  return (
    <>
      <label className="grid max-w-sm gap-1 text-sm">
        Search customers
        <input
          type="search"
          className="rounded-md border border-border bg-card px-3 py-2"
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setPage(0);
          }}
        />
      </label>
      {result.data.truncated && (
        <p role="status" className="text-sm">
          This directory covers the latest 5,000 scoped bookings.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-lg border border-border bg-card">
          {!currentPage.length && (
            <p className="p-4 text-sm text-muted-foreground">No customers match.</p>
          )}
          <ul className="divide-y divide-border">
            {currentPage.map((customer) => (
              <li key={customer.key}>
                <button
                  type="button"
                  aria-pressed={current?.key === customer.key}
                  onClick={() => setSelected(customer.key)}
                  className="grid w-full min-w-0 gap-1 px-4 py-3 text-left text-sm [overflow-wrap:anywhere] hover:bg-muted aria-pressed:bg-muted sm:grid-cols-4"
                >
                  <span className="font-medium">{customer.displayName || customer.email}</span>
                  <span>{customer.email ?? customer.phone ?? "No contact recorded"}</span>
                  <span>{customer.bookingCount} bookings</span>
                  <span>
                    {customer.lastVisitAt
                      ? formatCompanyWhen(customer.lastVisitAt, timezone).day
                      : "No visits yet"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <footer className="flex flex-wrap justify-between gap-2 border-t border-border p-3 text-sm">
            <p>{matches.length} matching customers</p>
            <div className="flex gap-2">
              <button
                type="button"
                className="workspace-button workspace-button--secondary"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="workspace-button workspace-button--secondary"
                disabled={(page + 1) * 20 >= matches.length}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </footer>
        </section>
        <aside className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4">
          <h2 className="font-medium [overflow-wrap:anywhere]">
            {current?.displayName || "Customer details"}
          </h2>
          {current ? (
            <>
              <p className="text-sm [overflow-wrap:anywhere]">
                {[current.email, current.phone].filter(Boolean).join(" · ")}
              </p>
              <h3 className="text-sm font-medium">Recent booking history</h3>
              <ul className="divide-y divide-border">
                {current.recentBookings.map((booking) => {
                  const when = formatCompanyWhen(booking.scheduledAt, timezone);
                  return (
                    <li className="py-2 text-sm" key={booking.id}>
                      {when.day} · {when.time} · {booking.serviceName ?? "Appointment"} ·{" "}
                      {booking.status.replaceAll("_", " ")}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Select a customer to view their recorded visits.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
