import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  aggregateWorkspaceCustomers,
  customerKeyForRow,
  CUSTOMERS_CONTRACT_VERSION,
  type CustomerSourceRow,
} from "../../src/lib/customers";
import {
  capabilityRequirementForPath,
  isKnownDashboardRoute,
  routePolicyForPath,
} from "../../src/lib/capability-registry";

/**
 * Customers 1.0.0 (2026-11-22 workspace redesign) — audit blocker #11.
 *
 * The list is built ONLY from bookings rows: `customer_accounts` is
 * RLS-restricted to the owning customer, so no operator list over it can
 * return anything. These tests pin the aggregation rules and the honesty
 * boundaries (grouping key, account-field absence, staff scoping) so a
 * later "improvement" cannot silently invent identity or leak accounts.
 */

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

function row(partial: Partial<CustomerSourceRow> & { scheduled_at: string }): CustomerSourceRow {
  return {
    id: `booking-${partial.scheduled_at}-${partial.customer_email ?? partial.customer_name ?? "x"}`,
    customer_name: null,
    customer_email: null,
    customer_phone: null,
    customer_account_id: null,
    status: "confirmed",
    serviceName: "Consultation",
    staffName: "Staff A",
    ...partial,
  };
}

const NOW = new Date("2026-11-22T12:00:00.000Z");

describe("aggregateWorkspaceCustomers", () => {
  it("groups by lower-cased email across bookings", () => {
    const customers = aggregateWorkspaceCustomers(
      [
        row({
          customer_name: "Mara Haddad",
          customer_email: "Mara@Example.com",
          scheduled_at: "2026-11-20T14:00:00.000Z",
        }),
        row({
          customer_name: "Mara Haddad",
          customer_email: "mara@example.com",
          scheduled_at: "2026-11-28T14:00:00.000Z",
          status: "pending",
        }),
      ],
      NOW,
    );
    expect(customers).toHaveLength(1);
    expect(customers[0].key).toBe("email:mara@example.com");
    expect(customers[0].bookingCount).toBe(2);
    expect(customers[0].email).toBe("mara@example.com");
    expect(customers[0].lastBookingAt).toBe("2026-11-28T14:00:00.000Z");
    expect(customers[0].firstBookingAt).toBe("2026-11-20T14:00:00.000Z");
    expect(customers[0].nextBookingAt).toBe("2026-11-28T14:00:00.000Z");
    expect(customers[0].upcomingCount).toBe(1);
    expect(customers[0].statusCounts).toEqual({ confirmed: 1, pending: 1 });
  });

  it("groups name-only rows by name and says nothing about identity", () => {
    const customers = aggregateWorkspaceCustomers(
      [
        row({ customer_name: "Felix Andrade", scheduled_at: "2026-11-21T15:00:00.000Z" }),
        row({
          customer_name: "Felix Andrade",
          scheduled_at: "2026-11-22T15:00:00.000Z",
          status: "cancelled",
        }),
      ],
      NOW,
    );
    expect(customers).toHaveLength(1);
    expect(customers[0].key).toBe("name:felix andrade");
    expect(customers[0].email).toBeNull();
    expect(customers[0].bookingCount).toBe(2);
  });

  it("keeps email and name-only rows for the same name apart", () => {
    const customers = aggregateWorkspaceCustomers(
      [
        row({
          customer_name: "Sam Lee",
          customer_email: "sam@example.com",
          scheduled_at: "2026-11-21T10:00:00.000Z",
        }),
        row({ customer_name: "Sam Lee", scheduled_at: "2026-11-21T11:00:00.000Z" }),
      ],
      NOW,
    );
    expect(customers).toHaveLength(2);
  });

  it("marks account linkage from the FK only, and caps recent history at 5", () => {
    const rows = Array.from({ length: 7 }, (_, i) =>
      row({
        customer_name: "Dana Cole",
        customer_email: "dana@example.com",
        customer_account_id: i === 0 ? "account-1" : null,
        scheduled_at: `2026-11-${String(10 + i).padStart(2, "0")}T10:00:00.000Z`,
        status: i % 2 === 0 ? "completed" : "confirmed",
      }),
    );
    const [customer] = aggregateWorkspaceCustomers(rows, NOW);
    expect(customer.hasAccount).toBe(true);
    expect(customer.bookingCount).toBe(7);
    expect(customer.recentBookings).toHaveLength(5);
    expect(customer.recentBookings[0].scheduledAt).toBe("2026-11-16T10:00:00.000Z");
  });

  it("counts visits as past held appointments only (D9)", () => {
    const [customer] = aggregateWorkspaceCustomers(
      [
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-10T10:00:00.000Z",
          status: "completed",
        }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-12T10:00:00.000Z",
          status: "confirmed",
        }),
        row({ customer_name: "Pat", scheduled_at: "2026-11-14T10:00:00.000Z", status: "no_show" }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-15T10:00:00.000Z",
          status: "cancelled",
        }),
        row({ customer_name: "Pat", scheduled_at: "2026-11-16T10:00:00.000Z", status: "pending" }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-12-01T10:00:00.000Z",
          status: "confirmed",
        }),
      ],
      NOW,
    );
    expect(customer.bookingCount).toBe(6);
    expect(customer.visitCount).toBe(2);
    expect(customer.statusCounts.no_show).toBe(1);
  });

  it("skips rows with no identity and rows with unparseable dates", () => {
    const customers = aggregateWorkspaceCustomers(
      [
        row({
          customer_name: null,
          customer_email: null,
          scheduled_at: "2026-11-21T10:00:00.000Z",
        }),
        row({ customer_name: "Ghost", scheduled_at: "not-a-date" }),
        row({ customer_name: "Real Person", scheduled_at: "2026-11-21T10:00:00.000Z" }),
      ],
      NOW,
    );
    expect(customers).toHaveLength(1);
    expect(customers[0].displayName).toBe("Real Person");
  });

  it("orders customers by most recent booking first", () => {
    const customers = aggregateWorkspaceCustomers(
      [
        row({ customer_name: "Old", scheduled_at: "2026-11-01T10:00:00.000Z" }),
        row({ customer_name: "New", scheduled_at: "2026-11-21T10:00:00.000Z" }),
      ],
      NOW,
    );
    expect(customers.map((c) => c.displayName)).toEqual(["New", "Old"]);
  });

  it("counts only future pending/confirmed bookings as upcoming", () => {
    const [customer] = aggregateWorkspaceCustomers(
      [
        row({ customer_name: "Pat", scheduled_at: "2026-11-20T10:00:00.000Z", status: "pending" }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-25T10:00:00.000Z",
          status: "cancelled",
        }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-26T10:00:00.000Z",
          status: "confirmed",
        }),
      ],
      NOW,
    );
    expect(customer.upcomingCount).toBe(1);
    expect(customer.nextBookingAt).toBe("2026-11-26T10:00:00.000Z");
  });

  it("labels only past held appointments as visits (D9)", () => {
    // Mara's only booking is in the future: it is a next booking, never
    // a "last visit" — the old label read "Last visit Nov 28, 2026".
    const [mara] = aggregateWorkspaceCustomers(
      [
        row({
          customer_name: "Mara Haddad",
          customer_email: "mara@example.com",
          scheduled_at: "2026-11-28T14:00:00.000Z",
          status: "pending",
        }),
      ],
      NOW,
    );
    expect(mara.lastBookingAt).toBe("2026-11-28T14:00:00.000Z");
    expect(mara.firstVisitAt).toBeNull();
    expect(mara.lastVisitAt).toBeNull();
    expect(mara.nextBookingAt).toBe("2026-11-28T14:00:00.000Z");

    // Pat: a completed visit, a confirmed past visit, then a cancelled
    // booking, an unconfirmed past pending, and a future no-show. Only
    // the two held past appointments are visits.
    const [pat] = aggregateWorkspaceCustomers(
      [
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-20T10:00:00.000Z",
          status: "completed",
        }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-21T10:00:00.000Z",
          status: "confirmed",
        }),
        row({
          customer_name: "Pat",
          scheduled_at: "2026-11-21T11:00:00.000Z",
          status: "cancelled",
        }),
        row({ customer_name: "Pat", scheduled_at: "2026-11-22T11:00:00.000Z", status: "pending" }),
        row({ customer_name: "Pat", scheduled_at: "2026-11-22T13:00:00.000Z", status: "no_show" }),
      ],
      NOW,
    );
    expect(pat.firstVisitAt).toBe("2026-11-20T10:00:00.000Z");
    expect(pat.lastVisitAt).toBe("2026-11-21T10:00:00.000Z");
  });

  it("derives the grouping key by email first, name otherwise", () => {
    expect(customerKeyForRow({ customer_email: "  Ada@Example.com ", customer_name: "Ada" })).toBe(
      "email:ada@example.com",
    );
    expect(customerKeyForRow({ customer_email: null, customer_name: "  Bo  " })).toBe("name:bo");
  });
});

describe("customers contract + registry", () => {
  it("declares contract 1.0.0", () => {
    expect(CUSTOMERS_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("governs the route by bookings.view — the permission the list is built on", () => {
    expect(capabilityRequirementForPath("/dashboard/customers")).toBe("bookings.view");
    expect(isKnownDashboardRoute("/dashboard/customers")).toBe(true);
    expect(routePolicyForPath("/dashboard/customers")?.kind).toBe("capability");
  });

  it("never reads customer_accounts — the table is customer-private", () => {
    const fn = read("src/lib/customers.functions.ts");
    expect(fn).not.toContain('.from("customer_accounts")');
    expect(fn).toContain("can_view_booking_queue");
    expect(fn).toContain("customer_account_id");
  });

  it("scopes staff to their own appointments and keeps the unlinked state", () => {
    const fn = read("src/lib/customers.functions.ts");
    // muse-frontend Slice B (2026-12-02): staff scoping uses the
    // complete assignment model via staffAssignmentOrFilter (primary
    // staff_id OR assigned_staff_ids); the primary-only eq is superseded.
    expect(fn).toContain(".or(staffAssignmentOrFilter(staffId))");
    expect(fn).toContain('scope: "unlinked"');
    expect(fn).toContain('scope = "own"');
  });

  it("the page states the account-field limit in plain words", () => {
    const page = read("src/routes/_authenticated/dashboard.customers.tsx");
    expect(page).toContain("Customer account profile fields are not visible to operators");
    expect(page).toContain("Grouped by email when a booking carries one, otherwise by name");
  });

  it("the page labels visits from past appointments only (D9)", () => {
    const page = read("src/routes/_authenticated/dashboard.customers.tsx");
    expect(page).toContain("customer.lastVisitAt");
    expect(page).toContain("customer.firstVisitAt");
    expect(page).toContain("No visits yet");
  });
});
