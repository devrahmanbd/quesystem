/**
 * Workspace Customers — pure aggregation over booking rows.
 *
 * Contract 1.0.0 (2026-11-22 workspace redesign).
 *
 * There is no Customers backend table an operator may read: `customer_accounts`
 * rows are RLS-restricted to the owning customer ("customer manages own"), so
 * no operator query can list them. The customer list is therefore built ONLY
 * from `bookings` rows the operator is already authorized to read
 * (`bookings.view` + company membership) — inline customer name / email /
 * phone, plus the `customer_account_id` FK presence (whether a booking is
 * linked to an account, never the account's own fields). This module is the
 * pure half: grouping, counting, and shaping. The server function
 * (`customers.functions.ts`) owns company resolution, the permission check,
 * and staff scoping.
 *
 * Identity: a customer is grouped by lower-cased email when the booking
 * carries one; otherwise by lower-cased name. Name-only grouping can merge
 * two different people who share a name — the UI says so plainly instead of
 * pretending the grouping is an identity system.
 */

export const CUSTOMERS_CONTRACT_VERSION = "1.0.0";

/** One booking row as the server function selects it (no contact beyond the booking itself). */
export type CustomerSourceRow = {
  id: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  customer_account_id: string | null;
  scheduled_at: string;
  status: string;
  serviceName: string | null;
  staffName: string | null;
};

export type CustomerRecentBooking = {
  id: string;
  scheduledAt: string;
  status: string;
  serviceName: string | null;
  staffName: string | null;
};

export type WorkspaceCustomer = {
  /** `email:<lower email>` or `name:<lower name>`. */
  key: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  bookingCount: number;
  /** Past held visits only (completed, or confirmed at/before now) — the
   *  directory's "Visits" figure. Future, pending, cancelled, and no-show
   *  bookings never count (D9); no-shows surface via statusCounts. */
  visitCount: number;
  firstBookingAt: string;
  lastBookingAt: string;
  /** Earliest past visit — a completed/confirmed booking at or before
   *  `now`. Null when the customer has no past visit yet (D9: a future
   *  booking is not a visit, so it must never fill this field). */
  firstVisitAt: string | null;
  /** Latest past visit, same rule as firstVisitAt. */
  lastVisitAt: string | null;
  /** Next pending/confirmed booking at or after `now`, if any. */
  nextBookingAt: string | null;
  upcomingCount: number;
  statusCounts: Record<string, number>;
  lastServiceName: string | null;
  lastStaffName: string | null;
  /** True when at least one booking carries a customer_account_id. */
  hasAccount: boolean;
  /** Most recent bookings first, capped at 5. */
  recentBookings: CustomerRecentBooking[];
};

const ACTIVE_STATUSES = new Set(["pending", "confirmed"]);
/** A past booking counts as a visit only when it was held: completed, or
 *  confirmed in the past. Pending past bookings never confirmed, cancelled
 *  bookings never happened, and no-shows did not attend (D9). */
const VISIT_STATUSES = new Set(["completed", "confirmed"]);
const MAX_RECENT = 5;

function normalizeEmail(email: string | null | undefined): string | null {
  if (typeof email !== "string") return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeName(name: string | null | undefined): string {
  return typeof name === "string" ? name.trim() : "";
}

/** Grouping key for one row. Email wins; name-only rows group by name. */
export function customerKeyForRow(
  row: Pick<CustomerSourceRow, "customer_email" | "customer_name">,
): string {
  const email = normalizeEmail(row.customer_email);
  if (email) return `email:${email}`;
  return `name:${normalizeName(row.customer_name).toLowerCase()}`;
}

function toMs(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Aggregate booking rows into customers, most recently active first.
 * Rows with an unparseable `scheduled_at` are skipped — a customer list must
 * never invent a visit date. Rows with neither email nor name are skipped:
 * a customer without any identity cannot be listed.
 */
export function aggregateWorkspaceCustomers(
  rows: readonly CustomerSourceRow[],
  now: Date | string,
): WorkspaceCustomer[] {
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const byKey = new Map<string, WorkspaceCustomer & { lastMs: number }>();

  const sorted = [...rows].sort((a, b) => toMs(b.scheduled_at) - toMs(a.scheduled_at));
  for (const row of sorted) {
    const scheduledMs = toMs(row.scheduled_at);
    if (scheduledMs === 0) continue;
    const name = normalizeName(row.customer_name);
    const email = normalizeEmail(row.customer_email);
    if (!email && !name) continue;

    const key = customerKeyForRow(row);
    const existing = byKey.get(key);
    const recent: CustomerRecentBooking = {
      id: row.id,
      scheduledAt: row.scheduled_at,
      status: row.status,
      serviceName: row.serviceName ?? null,
      staffName: row.staffName ?? null,
    };
    // A visit is a held appointment in the past — never a future booking.
    const isVisit = VISIT_STATUSES.has(row.status) && scheduledMs <= nowMs;
    if (!existing) {
      byKey.set(key, {
        key,
        displayName: name || email || "Customer",
        email,
        phone:
          typeof row.customer_phone === "string" && row.customer_phone.trim()
            ? row.customer_phone.trim()
            : null,
        bookingCount: 1,
        visitCount: isVisit ? 1 : 0,
        firstBookingAt: row.scheduled_at,
        lastBookingAt: row.scheduled_at,
        firstVisitAt: isVisit ? row.scheduled_at : null,
        lastVisitAt: isVisit ? row.scheduled_at : null,
        nextBookingAt:
          ACTIVE_STATUSES.has(row.status) && scheduledMs >= nowMs ? row.scheduled_at : null,
        upcomingCount: ACTIVE_STATUSES.has(row.status) && scheduledMs >= nowMs ? 1 : 0,
        statusCounts: { [row.status]: 1 },
        lastServiceName: row.serviceName ?? null,
        lastStaffName: row.staffName ?? null,
        hasAccount: row.customer_account_id !== null,
        recentBookings: [recent],
        lastMs: scheduledMs,
      });
      continue;
    }

    existing.bookingCount += 1;
    if (isVisit) existing.visitCount += 1;
    existing.statusCounts[row.status] = (existing.statusCounts[row.status] ?? 0) + 1;
    if (scheduledMs < toMs(existing.firstBookingAt)) existing.firstBookingAt = row.scheduled_at;
    if (isVisit) {
      if (!existing.firstVisitAt || scheduledMs < toMs(existing.firstVisitAt)) {
        existing.firstVisitAt = row.scheduled_at;
      }
      if (!existing.lastVisitAt || scheduledMs > toMs(existing.lastVisitAt)) {
        existing.lastVisitAt = row.scheduled_at;
      }
    }
    // Rows arrive newest-first, so the first row seen already holds the
    // latest name/email/phone/service/staff; only fill gaps, never overwrite.
    if (!existing.displayName || existing.displayName === "Customer")
      existing.displayName = name || email || "Customer";
    if (!existing.email && email) existing.email = email;
    if (!existing.phone && typeof row.customer_phone === "string" && row.customer_phone.trim()) {
      existing.phone = row.customer_phone.trim();
    }
    if (!existing.lastServiceName && row.serviceName) existing.lastServiceName = row.serviceName;
    if (!existing.lastStaffName && row.staffName) existing.lastStaffName = row.staffName;
    if (row.customer_account_id !== null) existing.hasAccount = true;
    if (ACTIVE_STATUSES.has(row.status) && scheduledMs >= nowMs) {
      existing.upcomingCount += 1;
      if (!existing.nextBookingAt || scheduledMs < toMs(existing.nextBookingAt)) {
        existing.nextBookingAt = row.scheduled_at;
      }
    }
    if (existing.recentBookings.length < MAX_RECENT) existing.recentBookings.push(recent);
  }

  return [...byKey.values()]
    .sort((a, b) => b.lastMs - a.lastMs)
    .map(({ lastMs: _lastMs, ...customer }) => customer);
}
