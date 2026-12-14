/**
 * Workspace Customers — list + detail over booking-derived customers.
 *
 * Contract 1.0.0 (2026-11-22 workspace redesign). The first Customers UI
 * the product has ever had (audit blocker #11). It is built ONLY on what the
 * backend genuinely returns: `listWorkspaceCustomers` aggregates `bookings`
 * rows the operator may already read. `customer_accounts` rows are NOT
 * operator-readable (RLS: "customer manages own"), so no account profile
 * field appears here — the page says so plainly instead of showing an empty
 * column. Grouping is by email when known, otherwise by name; two people
 * sharing a name can merge into one row, and the page says that too.
 *
 * Staff see only customers from their own appointments (server-enforced
 * scope "own"); an unlinked staff account gets the governed unlinked state,
 * never an empty list pretending to be complete.
 */
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useRoles } from "@/hooks/use-roles";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { listWorkspaceCustomers } from "@/lib/customers.functions";
import { getMyCompany } from "@/lib/companies.functions";
import { getMyCompanyTimezone } from "@/lib/bookings.functions";
import type { WorkspaceCustomer } from "@/lib/customers";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_COMPANY,
  LOCAL_VISUAL_CUSTOMERS,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/customers")({
  component: CustomersEntry,
  head: () => ({
    meta: [
      { title: "Customers — Que Workspace" },
      {
        name: "description",
        content: "Customers built from your booking records, with visit history.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

/** Company-local date when the timezone is known (D2); viewer-local
 *  while it loads, exactly as before. A date near midnight can land on
 *  a different day in the viewer's zone, so visit dates use the company
 *  clock whenever it is available. */
function formatDate(value: string | null, timezone?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeZone: timezone ?? undefined,
  }).format(parsed);
}

function formatDateTime(value: string | null, timezone?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone ?? undefined,
  }).format(parsed);
}

function CustomersEntry() {
  const { isStaff, isOwner, isSuperAdmin, loading } = useRoles();
  if (loading) return <p role="status">Loading customer access…</p>;
  if (isStaff && !isOwner && !isSuperAdmin) return <Navigate to="/staff/customers" replace />;
  return <CustomersPage />;
}

function CustomersPage() {
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const list = useServerFn(listWorkspaceCustomers);
  const getCompany = useServerFn(getMyCompany);
  const getTimezone = useServerFn(getMyCompanyTimezone);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [status, setStatus] = useState("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const customersQueryRaw = useQuery({
    queryKey: ["workspace-customers"],
    queryFn: () => list(),
    enabled: !isLocalVisualFixture,
  });
  const companyQueryRaw = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getCompany(),
    enabled: !isLocalVisualFixture,
  });
  // DEV-only fixture: populated directory specimen, no server read.
  const customersQuery = isLocalVisualFixture
    ? {
        data: LOCAL_VISUAL_CUSTOMERS,
        isPending: false,
        isError: false,
        refetch: customersQueryRaw.refetch,
      }
    : customersQueryRaw;
  const companyQuery = isLocalVisualFixture ? { data: LOCAL_VISUAL_COMPANY } : companyQueryRaw;
  // Member-safe company timezone (D2): the customers page serves staff
  // too, and getMyCompany is owner-only — this lookup works for both.
  const timezoneQuery = useQuery({
    queryKey: ["my-company-timezone"],
    queryFn: () => getTimezone(),
    enabled: !isLocalVisualFixture,
  });
  const companyTimezone = isLocalVisualFixture ? "UTC" : (timezoneQuery.data?.timezone ?? null);

  const envelope = customersQuery.data;
  const customers = useMemo(() => {
    if (!envelope?.linked) return [];
    const needle = query.trim().toLowerCase();
    const filtered = envelope.customers.filter((customer) => {
      const matchesSearch =
        !needle ||
        customer.displayName.toLowerCase().includes(needle) ||
        (customer.email ?? "").toLowerCase().includes(needle) ||
        (customer.phone ?? "").includes(needle);
      const matchesStatus =
        status === "all" || Boolean(customer.nextBookingAt) === (status === "upcoming");
      return matchesSearch && matchesStatus;
    });
    return sort === "name"
      ? filtered.sort((first, second) => first.displayName.localeCompare(second.displayName))
      : filtered.sort(
          (first, second) => Date.parse(second.lastBookingAt) - Date.parse(first.lastBookingAt),
        );
  }, [envelope, query, sort, status]);

  const selected = useMemo(
    () =>
      envelope?.linked ? (envelope.customers.find((c) => c.key === selectedKey) ?? null) : null,
    [envelope, selectedKey],
  );

  return (
    <section className="workspace-customers ws-customers-page" aria-label="Customers">
      {/* Stitch directory header: title, profile-count subtitle, and the
          end-aligned Add customer action. Adding is not a real capability
          yet — customers appear after their first booking — so the action
          stays honestly disabled with its reason attached, never a fake
          working button. */}
      <header className="ws-page-header ws-customers-header">
        <div className="ws-customers-header__title">
          <h1 className="workspace-page-title">Customers</h1>
          {envelope?.linked ? (
            <p className="ws-customers-subtitle">
              {envelope.customers.length} client profiles · Booking history, contact details, and
              reliability
            </p>
          ) : null}
        </div>
        {envelope?.linked && envelope.scope !== "own" ? (
          <div className="ws-customers-header__actions">
            <button
              type="button"
              className="workspace-button workspace-button--primary"
              disabled
              aria-describedby="customer-add-description"
            >
              Add customer
            </button>
            <span id="customer-add-description" className="ws-customers-add-note">
              Customers appear after their first booking.
            </span>
          </div>
        ) : null}
      </header>

      {customersQuery.isPending ? (
        <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading customers">
          <div className="workspace-skeleton h-11 w-full" />
          <div className="workspace-skeleton h-16 w-full" />
          <div className="workspace-skeleton h-16 w-full" />
          <div className="workspace-skeleton h-16 w-full" />
        </div>
      ) : customersQuery.isError ? (
        <div className="workspace-module-state" role="alert">
          <h2 className="workspace-module-state__title">Customers could not be loaded</h2>
          <p className="workspace-module-state__body">
            QUE could not read your booking records right now. No customer data has been shown.
          </p>
          <button
            type="button"
            className="workspace-module-state__action"
            onClick={() => void customersQuery.refetch()}
          >
            Try again
          </button>
        </div>
      ) : !envelope?.linked ? (
        <div className="workspace-module-state" role="status">
          <h2 className="workspace-module-state__title">
            Your account is not linked to a staff member
          </h2>
          <p className="workspace-module-state__body">
            This account carries a staff workspace role, but no staff member record exists for it
            yet. Until the company owner links this account to a staff member, the customer list
            cannot be scoped to your appointments.
          </p>
        </div>
      ) : envelope.customers.length === 0 ? (
        <div className="workspace-module-state" role="status">
          <h2 className="workspace-module-state__title">No customers yet</h2>
          <p className="workspace-module-state__body">
            Customers appear here after their first booking. Share your booking page and the list
            builds itself from real bookings — nothing here is seeded or invented.
          </p>
          {companyQuery.data?.slug ? (
            <Link
              to="/u/$slug/book"
              params={{ slug: companyQuery.data.slug }}
              search={{ embed: undefined, publication: undefined }}
              className="workspace-module-state__action"
            >
              Open your booking page
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          {envelope.scope === "own" ? (
            <div className="workspace-module-note" role="note">
              <p>Showing customers from your own appointments only.</p>
              <p>Staff see the customers they serve — the whole-company list is for the owner.</p>
            </div>
          ) : null}
          {/* One filter card: search, booking-status and sort selects, and
              the showing count end-aligned (Stitch directory geometry). */}
          <div className="ws-customers-filters">
            <div className="ws-customers-filters__row">
              <label className="ws-customers-search">
                <span className="sr-only">Search customers</span>
                <input
                  id="customers-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, email, or phone…"
                />
              </label>
              <select
                aria-label="Booking status"
                className="ws-customers-filter-select ws-customers-status"
                value={status}
                onChange={(event) => setStatus(event.currentTarget.value)}
              >
                <option value="all">All customers</option>
                <option value="upcoming">Has an upcoming booking</option>
                <option value="none">No upcoming bookings</option>
              </select>
              <select
                aria-label="Sort"
                className="ws-customers-filter-select ws-customers-sort"
                value={sort}
                onChange={(event) => setSort(event.currentTarget.value)}
              >
                <option value="recent">Recent booking</option>
                <option value="name">Customer name</option>
              </select>
              <span className="ws-customers-filters__showing">
                {customers.length === 0
                  ? `Showing 0 of ${envelope.customers.length}`
                  : `Showing 1–${customers.length} of ${envelope.customers.length}`}
              </span>
            </div>
          </div>

          {customers.length === 0 ? (
            <div className="workspace-module-state" role="status">
              <h2 className="workspace-module-state__title">No customers match these filters</h2>
              <p className="workspace-module-state__body">
                Change the booking status or search for a different name, email, or phone number.
              </p>
            </div>
          ) : (
            <>
              {/* Stitch directory ledger, full width. Two reference columns
                  are deliberately absent: there is no persisted customer ID
                  (customers are grouped from bookings by email/name, and
                  customer_accounts is not operator-readable), and there is
                  no genuine lifetime-spend source (no payment settlement
                  read; bookings.total_cents is unset on nearly every live
                  booking, so a spend column would mislead). Visits counts
                  past held appointments only; no-shows ride along as the
                  reliability signal. */}
              <div className="ws-customers-directory">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Customer</th>
                      <th scope="col">Phone</th>
                      <th scope="col">Visits</th>
                      <th scope="col">Last booking</th>
                      <th scope="col" className="ws-customers-profile-head">
                        Profile
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((customer) => {
                      const active = customer.key === selectedKey;
                      const noShows = customer.statusCounts.no_show ?? 0;
                      return (
                        <tr
                          key={customer.key}
                          className={active ? "is-active" : undefined}
                          aria-current={active ? "true" : undefined}
                          onClick={() => setSelectedKey(active ? null : customer.key)}
                        >
                          <td>
                            <span className="ws-customers-name">{customer.displayName}</span>
                            <span className="ws-customers-email">{customer.email ?? "—"}</span>
                          </td>
                          <td className="ws-customers-phone">{customer.phone ?? "—"}</td>
                          <td className="ws-customers-visits">
                            {customer.visitCount} {customer.visitCount === 1 ? "visit" : "visits"}
                            {noShows > 0
                              ? ` · ${noShows} ${noShows === 1 ? "no-show" : "no-shows"}`
                              : ""}
                          </td>
                          <td className="ws-customers-last">
                            {formatDate(customer.lastBookingAt, companyTimezone)}
                          </td>
                          <td className="ws-customers-profile">
                            <button
                              type="button"
                              className="ws-customers-open"
                              aria-expanded={active}
                              aria-label={`${active ? "Close" : "Open"} profile for ${customer.displayName}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelectedKey(active ? null : customer.key);
                              }}
                            >
                              {active ? "Close" : "Open"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selected ? (
                <CustomerDetail
                  customer={selected}
                  timezone={companyTimezone}
                  onClose={() => setSelectedKey(null)}
                />
              ) : null}
            </>
          )}
          <div className="workspace-module-note" role="note">
            <p>
              Grouped by email when a booking carries one, otherwise by name — two people sharing a
              name can appear as one row.
            </p>
            <p>
              Customer account profile fields are not visible to operators. Account linkage in
              booking records shows whether a customer account is linked.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function CustomerDetail({
  customer,
  timezone,
  onClose,
}: {
  customer: WorkspaceCustomer;
  /** Company timezone for visit dates and booking history (D2). */
  timezone: string | null;
  onClose: () => void;
}) {
  const statusEntries = Object.entries(customer.statusCounts).sort((a, b) => b[1] - a[1]);
  return (
    <section
      className="workspace-module-state workspace-customers__detail"
      aria-label={`Details for ${customer.displayName}`}
    >
      <div className="workspace-customers__detail-head">
        <div>
          <h2 className="workspace-module-state__title">{customer.displayName}</h2>
          <p className="workspace-module-state__body">
            {customer.email ?? "No email on bookings"}
            {customer.phone ? ` · ${customer.phone}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="workspace-module-state__action workspace-module-state__action--secondary"
        >
          Close
        </button>
      </div>

      <dl className="workspace-customers__facts">
        <div>
          <dt>Bookings</dt>
          <dd>{customer.bookingCount}</dd>
        </div>
        <div>
          <dt>Visits</dt>
          <dd>{customer.visitCount}</dd>
        </div>
        <div>
          <dt>First visit</dt>
          <dd>{formatDate(customer.firstVisitAt, timezone)}</dd>
        </div>
        <div>
          <dt>Last visit</dt>
          <dd>
            {customer.lastVisitAt ? formatDate(customer.lastVisitAt, timezone) : "No visits yet"}
          </dd>
        </div>
        <div>
          <dt>Next booking</dt>
          <dd>{formatDate(customer.nextBookingAt, timezone)}</dd>
        </div>
        <div>
          <dt>Last service</dt>
          <dd>{customer.lastServiceName ?? "—"}</dd>
        </div>
        <div>
          <dt>Last staff</dt>
          <dd>{customer.lastStaffName ?? "—"}</dd>
        </div>
        <div>
          <dt>Account linked</dt>
          <dd>{customer.hasAccount ? "Yes" : "No"}</dd>
        </div>
      </dl>

      <h3 className="workspace-customers__subhead">
        Booking history{timezone ? ` · Times in ${timezone}` : ""}
      </h3>
      {statusEntries.length > 0 ? (
        <p className="workspace-module-state__body">
          {statusEntries.map(([status, count]) => `${count} ${status}`).join(" · ")}
        </p>
      ) : null}
      <ul className="workspace-customers__history">
        {customer.recentBookings.map((booking) => (
          <li key={booking.id} className="workspace-customers__history-row">
            <span className="workspace-customers__history-time">
              {formatDateTime(booking.scheduledAt, timezone)}
            </span>
            <span className="workspace-customers__history-service">
              {booking.serviceName ?? "Service"}
              {booking.staffName ? ` with ${booking.staffName}` : ""}
            </span>
            <span className="workspace-customers__history-status">{booking.status}</span>
          </li>
        ))}
      </ul>
      {customer.bookingCount > customer.recentBookings.length ? (
        <p className="workspace-module-state__body">
          Showing the {customer.recentBookings.length} most recent of {customer.bookingCount}{" "}
          bookings. The full history lives in Bookings.
        </p>
      ) : null}
      <Link to="/dashboard/bookings" className="workspace-module-state__action">
        View in Bookings
      </Link>
    </section>
  );
}
