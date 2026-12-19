/**
 * Home reporting — owner-only booking buckets + daily net settled revenue.
 *
 * Contract version 1.0.0. Full endpoint contract:
 * `~/workspace/que-core-first/home-reporting-contract.md`.
 *
 * Scope (this round): booking buckets (current + previous 7/30-day windows,
 * 5-status breakdown) and daily net settled revenue by currency. NOT built:
 * cancellation rate, no-show rate, booked value, occupancy, new/returning
 * clients — those are follow-ups; see the contract doc.
 *
 * Authorization — delegated-manager resolution (b): the whole feed is
 * owner-only in this round. There is no `reporting.*` permission key (69
 * keys live, none is a reporting grant), `has_permission` has no
 * location/team scope dimension, and custom roles are plan-gated and unused
 * on staging — so no grant can be minted, assigned, or checked today. Any
 * non-owner identity (staff, or any future delegated-manager identity,
 * including a staff member holding a custom role) receives an explicit
 * server-side denial (HTTP 403), not empty data and not a zero. The company
 * is resolved via the owner resolver, never a client-supplied companyId and
 * never the member resolver alone.
 *
 * Status semantics — STATUS-NOW CAVEAT: booking status is the current row
 * state at `fetchedAt`. There is no as-of history: `booking_lifecycle_events`
 * is written only by the two operator RPCs (19 events vs 31 bookings live),
 * so status at an arbitrary past instant cannot be reconstructed. Prior
 * windows are therefore exact for `scheduled_at` membership, but their
 * status breakdown is the status-NOW of bookings scheduled then, NOT the
 * status-then. The payload states this explicitly; do not read prior-window
 * comparisons as history.
 *
 * Time semantics: every window is built as N x one-day company-local bounds
 * via `companyDayBoundsForDate` (DST-aware; invalid zone falls back to
 * UTC), never as `now - N x 24h`. The cohort key is `bookings.scheduled_at`
 * within `[startIso, endIso)`; terminal statuses (completed, cancelled,
 * no_show) STAY in the cohort. Recurring occurrences are separate booking
 * rows and each occurrence counts as an appointment. Do NOT reuse the
 * Decision Deck's active-only set (pending + confirmed) as the cohort.
 *
 * Revenue semantics: the settled-payment source DOES NOT EXIST in usable
 * form (see the contract doc). `wallet_ledger` has 0 rows on staging, all
 * bookings are `payment_status='unpaid'`, `payment_accounts` is empty,
 * `payments_enabled=false` everywhere, and the Stripe webhook 503s with no
 * secret configured. There is also no settlement-date column:
 * `wallet_ledger.created_at` / `bookings.paid_at` are receipt times, not
 * settlement. The live feed therefore reports the revenue section as
 * `status: "unavailable"` with an explicit reason — NEVER a fabricated zero
 * or an empty series. The aggregation logic below is implemented against
 * the real `wallet_ledger` shape anyway (kind IN ('earning','refund') AND
 * booking_id IS NOT NULL, so domain_addon rows can never pollute booking
 * revenue; net = earnings + refunds, refunds stored negative by the
 * webhook), gated on source availability, so it works when settlement data
 * lands. Until then `partial: true` is the expected steady state.
 *
 * Currency: `bookings` has NO currency column; currency comes from
 * `companies.default_currency` (the feed's currency) or `services.currency`.
 * `total_cents` is 0 on 30/31 live bookings and is never summed as booked
 * value here.
 */

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { staffAssignmentOrFilter } from "@/lib/booking-assignment";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { WorkspaceError } from "@/lib/workspace-error.server";
import {
  addCompanyDays,
  companyDayBoundsForDate,
  companyLocalDateString,
  isValidDayString,
} from "@/lib/decision-deck";
import { minutesInTimezone, timeOfDayToMinutes, weekdayOfDayString } from "@/lib/today-schedule";
import { BOOKING_LIFECYCLE_STATUSES } from "@/lib/booking-lifecycle";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const REPORTING_CONTRACT_VERSION = "1.0.0";
export const HOME_REPORTING_ENDPOINT = "getHomeReporting";
export const REPORTING_RATE_BUCKET = "workspace.reporting";
export const REPORTING_BOOKING_READ_LIMIT = 5000;
export const REPORTING_LEDGER_READ_LIMIT = 5000;

/** The revenue section is unavailable until a settled-payment source exists. */
export const REVENUE_UNAVAILABLE_REASON =
  "No settled-payment source: wallet_ledger has no settled booking rows, " +
  "no payment account is connected, payments are not enabled for this " +
  "business, and the Stripe webhook is unconfigured (Stripe is parked). " +
  "A zero would assert that no money moved, which is unprovable — the " +
  "ledger is empty because no writer can run, not because nothing was paid.";

export const REPORTING_DENIAL_MESSAGE =
  "Home reporting is owner-only in this round. Staff and delegated-manager " +
  "identities receive no booking or financial aggregates without a reporting " +
  "grant, and no reporting.* permission key exists yet to grant one.";

export const STATUS_NOW_NOTE =
  "Status is the current row state at fetchedAt. Prior-window breakdowns " +
  "are the status-now of bookings scheduled then, not the status-then: " +
  "there is no as-of history (booking_lifecycle_events covers operator " +
  "transitions only), so prior-window comparisons must not be read as history.";

export const REVENUE_RECEIPT_DATE_NOTE =
  "Daily buckets use the ledger receipt date (wallet_ledger.created_at in " +
  "the company timezone), NOT a settlement date: no settlement-date column " +
  "exists. Net is earnings plus refunds (the webhook stores refunds as " +
  "negative amounts); the reported figure is the gross ledger net, not " +
  "net-of-platform-fee (net_to_tenant_cents) — that choice is still open.";

export type ReportingLifecycleStatus = (typeof BOOKING_LIFECYCLE_STATUSES)[number];
export type ReportingSectionStatus = "ok" | "unavailable";

export type StatusBreakdown = Record<ReportingLifecycleStatus, number>;

export interface ReportingWindow {
  /** "current7" | "previous7" | "current30" | "previous30". */
  label: string;
  /** Company-local start date (YYYY-MM-DD), inclusive. */
  startDate: string;
  /** Company-local end date (YYYY-MM-DD), inclusive. */
  endDate: string;
  /** Absolute [startIso, endIso) bounds of the window. */
  startIso: string;
  endIso: string;
}

export interface BookingWindowBucket extends ReportingWindow {
  /** Distinct appointments scheduled to start in the window. */
  total: number;
  byStatus: StatusBreakdown;
  /** Complete company-local daily series when bookings.status is ok. */
  daily: { date: string; total: number }[];
}

export interface SettledRevenueDay {
  /** Company-local date (YYYY-MM-DD) of the ledger receipt instant. */
  date: string;
  netSettledCents: number;
  earningsCents: number;
  /** Refund amounts as stored (negative); net = earnings + refunds. */
  refundsCents: number;
  rowCount: number;
}

export interface SettledRevenueCurrency {
  currency: string;
  totalNetSettledCents: number;
  totalEarningsCents: number;
  totalRefundsCents: number;
  days: SettledRevenueDay[];
}

export interface BookingDemand {
  startDate: string;
  endDate: string;
  windows: { start: number; end: number }[];
  weekdays: { weekday: number; sampleDays: number; totals: number[]; bookingDays?: number[] }[];
  outsideHours: number;
}

export function buildBookingDemand(
  bookings: readonly BookingBucketRow[],
  hours: readonly { start_time: string; end_time: string }[],
  timezone: string,
  today: string,
): BookingDemand | null {
  const shifts = hours.flatMap((row) => {
    const start = timeOfDayToMinutes(row.start_time);
    const end = timeOfDayToMinutes(row.end_time);
    return start !== null && end !== null && end > start ? [{ start, end }] : [];
  });
  if (!shifts.length) return null;
  const opening = Math.min(...shifts.map((shift) => shift.start));
  const closing = Math.max(...shifts.map((shift) => shift.end));
  if (closing - opening < 4) return null;
  const boundaries = Array.from(
    { length: 5 },
    (_, i) => opening + Math.round(((closing - opening) * i) / 4),
  );
  const windows = boundaries.slice(0, 4).map((start, i) => ({ start, end: boundaries[i + 1] }));
  const weekdays = Array.from({ length: 7 }, (_, i) => ({
    weekday: (i + 1) % 7,
    sampleDays: 0,
    totals: [0, 0, 0, 0],
  }));
  const days = Array.from({ length: 28 }, (_, i) => {
    const date = addCompanyDays(today, i - 28);
    const weekday = weekdays.find((row) => row.weekday === weekdayOfDayString(date))!;
    weekday.sampleDays += 1;
    const { startIso, endIso } = companyDayBoundsForDate(timezone, date);
    return { date, weekday, start: Date.parse(startIso), end: Date.parse(endIso) };
  });
  const occupiedDays = new Set<string>();
  let outsideHours = 0;
  for (const booking of bookings) {
    if (typeof booking.scheduled_at !== "string" || !isReportingLifecycleStatus(booking.status))
      continue;
    const instant = Date.parse(booking.scheduled_at);
    const day = days.find((candidate) => instant >= candidate.start && instant < candidate.end);
    if (!day) continue;
    const minutes = minutesInTimezone(booking.scheduled_at, timezone);
    const index =
      minutes === null
        ? -1
        : windows.findIndex((window) => minutes >= window.start && minutes < window.end);
    if (index < 0) outsideHours += 1;
    else {
      day.weekday.totals[index] += 1;
      occupiedDays.add(`${day.date}:${index}`);
    }
  }
  return {
    startDate: days[0].date,
    endDate: days[27].date,
    windows,
    weekdays: weekdays.map((row) => ({
      ...row,
      bookingDays: windows.map(
        (_, index) =>
          days.filter((day) => day.weekday === row && occupiedDays.has(`${day.date}:${index}`))
            .length,
      ),
    })),
    outsideHours,
  };
}

export interface HomeReportingSnapshot {
  contractVersion: string;
  company: { id: string; timezone: string; currency: string };
  /** The authorized scope of this feed in this round: owner only. */
  scope: "owner";
  authorization: { allowed: true; denialReason: null };
  bookings: {
    status: ReportingSectionStatus;
    unavailableReason: string | null;
    timezone: string;
    referenceDate: string;
    statusAsOfNote: string;
    capped: boolean;
    windows: {
      current7: BookingWindowBucket;
      previous7: BookingWindowBucket;
      current30: BookingWindowBucket;
      previous30: BookingWindowBucket;
    };
  };
  bookingDemand: BookingDemand | null;
  revenue: {
    status: ReportingSectionStatus;
    unavailableReason: string | null;
    sourceAvailable: boolean;
    sourceReason: string | null;
    receiptDateNote: string;
    byCurrency: SettledRevenueCurrency[];
  };
  partial: boolean;
  fetchedAt: string;
}

export function emptyStatusBreakdown(): StatusBreakdown {
  return {
    pending: 0,
    confirmed: 0,
    completed: 0,
    cancelled: 0,
    no_show: 0,
  };
}

function isReportingLifecycleStatus(value: unknown): value is ReportingLifecycleStatus {
  return (
    typeof value === "string" && (BOOKING_LIFECYCLE_STATUSES as readonly string[]).includes(value)
  );
}

function buildWindow(
  timezone: string,
  label: string,
  startDate: string,
  endDate: string,
): ReportingWindow {
  const start = companyDayBoundsForDate(timezone, startDate);
  const end = companyDayBoundsForDate(timezone, endDate);
  return { label, startDate, endDate, startIso: start.startIso, endIso: end.endIso };
}

/**
 * The four reporting windows anchored on the company-local reference date
 * (default: the company's today). Each window is N x one-day bounds, never
 * `now - N x 24h`, so a DST transition can never shift an edge by an hour.
 * The current window ends at the end of the reference date; the previous
 * window is the N local days immediately before it.
 */
export function buildReportingWindows(
  timezone: string,
  referenceDate: string,
): {
  current7: ReportingWindow;
  previous7: ReportingWindow;
  current30: ReportingWindow;
  previous30: ReportingWindow;
} {
  const tz = timezone;
  return {
    current7: buildWindow(tz, "current7", addCompanyDays(referenceDate, -6), referenceDate),
    previous7: buildWindow(
      tz,
      "previous7",
      addCompanyDays(referenceDate, -13),
      addCompanyDays(referenceDate, -7),
    ),
    current30: buildWindow(tz, "current30", addCompanyDays(referenceDate, -29), referenceDate),
    previous30: buildWindow(
      tz,
      "previous30",
      addCompanyDays(referenceDate, -59),
      addCompanyDays(referenceDate, -30),
    ),
  };
}

export interface BookingBucketRow {
  status: unknown;
  scheduled_at: unknown;
}

/**
 * Counts distinct appointments scheduled to start in `window`
 * (`scheduled_at` in [startIso, endIso)), broken down across all five
 * lifecycle statuses as of query time. Terminal statuses stay in the
 * cohort. Each row is one appointment; recurring occurrences are separate
 * rows and each counts. Rows with a status outside the closed 5-status
 * set (impossible via the DB enum, but guarded anyway) are excluded from
 * both `total` and `byStatus` so the two can never disagree.
 *
 * Membership is compared as instants (Date.parse), never as strings:
 * window bounds are `.000Z` (Date.toISOString) but live rows arrive from
 * PostgREST in offset format (e.g. `2027-03-14T05:00:00+00:00`), and
 * string order disagrees with instant order across formats ('+' < '.'),
 * so a string comparison excluded a booking exactly on a window start
 * from its own window. Rows with an unparseable timestamp are skipped,
 * never coerced into a window.
 */
export function bucketBookings(
  rows: readonly BookingBucketRow[],
  window: ReportingWindow,
  timezone = "UTC",
): BookingWindowBucket {
  const byStatus = emptyStatusBreakdown();
  const daily: BookingWindowBucket["daily"] = [];
  const dayStarts: number[] = [];
  for (let date = window.startDate; date <= window.endDate; date = addCompanyDays(date, 1)) {
    daily.push({ date, total: 0 });
    dayStarts.push(Date.parse(companyDayBoundsForDate(timezone, date).startIso));
  }
  let total = 0;
  const startMs = Date.parse(window.startIso);
  const endMs = Date.parse(window.endIso);
  for (const row of rows) {
    if (typeof row.scheduled_at !== "string") continue;
    const atMs = Date.parse(row.scheduled_at);
    if (!Number.isFinite(atMs) || atMs < startMs || atMs >= endMs) continue;
    if (!isReportingLifecycleStatus(row.status)) continue;
    byStatus[row.status] += 1;
    total += 1;
    const nextDay = dayStarts.findIndex((start) => start > atMs);
    const dayIndex = (nextDay === -1 ? dayStarts.length : nextDay) - 1;
    if (dayIndex >= 0) daily[dayIndex].total += 1;
  }
  return { ...window, total, byStatus, daily };
}

export interface LedgerBucketRow {
  kind: unknown;
  amount_cents: unknown;
  currency: unknown;
  booking_id: unknown;
  created_at: unknown;
}

/**
 * Aggregates settled booking revenue from `wallet_ledger` rows. Only
 * booking-settled rows count: `kind` IN ('earning','refund') AND
 * `booking_id` IS NOT NULL — domain_addon / domain_addon_credit rows and
 * any booking-less row are excluded, or domain charges would pollute
 * booking revenue. Net = earnings + refunds (the Stripe webhook stores a
 * refund as a negative `amount_cents`). Days are company-local dates of
 * the ledger receipt instant — NOT settlement dates (no settlement-date
 * column exists). Rows with an unparseable amount, currency, or timestamp
 * are skipped, never coerced to zero.
 */
export function aggregateSettledRevenue(
  rows: readonly LedgerBucketRow[],
  timezone: string,
): SettledRevenueCurrency[] {
  const byKey = new Map<string, SettledRevenueDay & { currency: string }>();
  for (const row of rows) {
    if (row.kind !== "earning" && row.kind !== "refund") continue;
    if (typeof row.booking_id !== "string" || row.booking_id.length === 0) continue;
    if (typeof row.amount_cents !== "number" || !Number.isFinite(row.amount_cents)) continue;
    if (typeof row.currency !== "string" || row.currency.length === 0) continue;
    if (typeof row.created_at !== "string") continue;
    const instant = new Date(row.created_at);
    if (Number.isNaN(instant.getTime())) continue;
    const date = companyLocalDateString(timezone, instant);
    const key = `${row.currency}|${date}`;
    let day = byKey.get(key);
    if (!day) {
      day = {
        currency: row.currency,
        date,
        netSettledCents: 0,
        earningsCents: 0,
        refundsCents: 0,
        rowCount: 0,
      };
      byKey.set(key, day);
    }
    day.netSettledCents += row.amount_cents;
    if (row.kind === "earning") day.earningsCents += row.amount_cents;
    else day.refundsCents += row.amount_cents;
    day.rowCount += 1;
  }
  const byCurrency = new Map<string, SettledRevenueCurrency>();
  for (const day of [...byKey.values()].sort(
    (a, b) => a.currency.localeCompare(b.currency) || a.date.localeCompare(b.date),
  )) {
    let entry = byCurrency.get(day.currency);
    if (!entry) {
      entry = {
        currency: day.currency,
        totalNetSettledCents: 0,
        totalEarningsCents: 0,
        totalRefundsCents: 0,
        days: [],
      };
      byCurrency.set(day.currency, entry);
    }
    entry.totalNetSettledCents += day.netSettledCents;
    entry.totalEarningsCents += day.earningsCents;
    entry.totalRefundsCents += day.refundsCents;
    entry.days.push({
      date: day.date,
      netSettledCents: day.netSettledCents,
      earningsCents: day.earningsCents,
      refundsCents: day.refundsCents,
      rowCount: day.rowCount,
    });
  }
  return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

/**
 * Is there a settled-payment source that could make revenue real? The
 * source is available only when the business has payments enabled AND at
 * least one payment account connected. This is a source-availability gate,
 * not a row-existence gate: a live source with no settlements in the
 * window is a genuine zero, while an empty ledger with no writer is
 * unavailable, never zero. (Even when this gate passes, true settlement
 * semantics still need a live webhook secret and a settlement-date column;
 * see the contract doc.)
 */
export function assessRevenueSourceAvailability(input: {
  paymentsEnabled: boolean;
  paymentAccountCount: number;
}): { available: boolean; reason: string | null } {
  if (!input.paymentsEnabled) {
    return {
      available: false,
      reason:
        "Payments are not enabled for this business (companies.payments_enabled=false), " +
        "so no checkout can run and no settlement event can arrive.",
    };
  }
  if (input.paymentAccountCount <= 0) {
    return {
      available: false,
      reason:
        "No payment account is connected for this business (payment_accounts is empty), " +
        "so no provider can report a settlement.",
    };
  }
  return { available: true, reason: null };
}

export interface ReportingCaller {
  /** Owns the company (companies.owner_id, or an owner company_members row). */
  isOwner: boolean;
  /** Holds any custom role — grants nothing for reporting in this round. */
  holdsCustomRole: boolean;
  /** Reporting permission keys held (e.g. wallet.view) — none is a reporting grant. */
  reportingKeys: readonly string[];
}

/**
 * Authorization decision for the Home reporting feed — delegated-manager
 * resolution (b): owner-only financials with explicit server-side denial.
 *
 * In this round ONLY `isOwner` authorizes. A staff member holding a custom
 * role is still denied: no `reporting.*` key exists to mint or check,
 * `has_permission` has no location/team scope dimension, and custom roles
 * are plan-gated and unused — so a custom-role holder is, for reporting,
 * exactly a staff member. Existing financial keys (`wallet.view`,
 * `analytics.view`) are route-only gates, never checked server-side, and
 * are NOT reporting grants; holding one changes nothing here. When the
 * user approves minting `reporting.bookings.view` /
 * `reporting.financial.view`, this function is where the grant check lands
 * (and the denial below becomes per-section instead of whole-feed).
 */
export function authorizeReportingCaller(caller: ReportingCaller): {
  allowed: boolean;
  denialReason: string | null;
} {
  if (caller.isOwner) return { allowed: true, denialReason: null };
  return { allowed: false, denialReason: REPORTING_DENIAL_MESSAGE };
}

/**
 * Resolves the company the caller OWNS — the owner resolver, never a
 * client-supplied companyId and never the member resolver alone. Mirrors
 * `resolveBookingOperationsCompanyId`: `companies.owner_id`, else a
 * `company_members` row with role `owner`. Returns null (denied) for every
 * other identity, including staff and custom-role holders. `app_role` has
 * no manager value in use today, so no manager path exists here.
 */
export async function resolveReportingCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  const { data: owned, error: ownedError } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .limit(1)
    .maybeSingle();
  if (ownedError) throw ownedError;
  if (owned?.id) return String(owned.id);

  const { data: ownerMembership, error: membershipError } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", userId)
    .in("role", ["owner"])
    .limit(1)
    .maybeSingle();
  if (membershipError) throw membershipError;
  return ownerMembership?.company_id ? String(ownerMembership.company_id) : null;
}

const homeReportingInput = z
  .object({
    /** Company-local reference date (YYYY-MM-DD). Defaults to the company's today. */
    referenceDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "referenceDate must be a YYYY-MM-DD date.")
      .optional(),
  })
  .optional();

export const getHomeReporting = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => homeReportingInput.parse(data ?? undefined))
  .handler(async ({ data, context }) => {
    const request = getRequest();
    const rate = await checkWorkspaceBucket(request, REPORTING_RATE_BUCKET, context.userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      throw new WorkspaceError({
        klass: "quota",
        endpoint: HOME_REPORTING_ENDPOINT,
        retryable: true,
        message: "Home reporting is limited. Please wait a moment.",
      });
    }

    const supabase = context.supabase;

    // Authorization first, before any aggregation: owner-only in this
    // round. resolveReportingCompanyId is the owner determination — it
    // returns a company id for an owner and null for every other identity
    // (staff, custom-role holder, stranger). That determination is fed
    // through authorizeReportingCaller, the single decision function, so
    // the tested decision and the live enforcement cannot drift: a denial
    // must surface as an explicit 403, not as empty data or a zero. Only
    // isOwner is fed in — custom roles and existing financial keys grant
    // nothing for reporting in this round, so they cannot change the
    // decision. A DB error throws and surfaces as a transient failure.
    let companyId: string | null;
    try {
      companyId = await resolveReportingCompanyId(supabase, context.userId);
    } catch {
      throw new WorkspaceError({
        klass: "transient",
        endpoint: HOME_REPORTING_ENDPOINT,
        retryable: true,
        message: "Home reporting is temporarily unavailable.",
      });
    }
    const authorization = authorizeReportingCaller({
      isOwner: companyId !== null,
      holdsCustomRole: false,
      reportingKeys: [],
    });
    // The `!companyId` disjunct is the same condition as
    // `!authorization.allowed` (the decision allows exactly when the
    // resolver found an owned company); it is written out so TypeScript
    // narrows `companyId` to `string` below.
    if (!authorization.allowed || !companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: HOME_REPORTING_ENDPOINT,
        retryable: false,
        message: authorization.denialReason ?? REPORTING_DENIAL_MESSAGE,
        internal: { httpStatus: 403 },
      });
    }

    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("id, timezone, default_currency, payments_enabled")
      .eq("id", companyId)
      .maybeSingle();
    if (companyError) throw companyError;
    if (!company) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: HOME_REPORTING_ENDPOINT,
        retryable: false,
        message: REPORTING_DENIAL_MESSAGE,
        internal: { httpStatus: 403 },
      });
    }
    const timezone =
      typeof company.timezone === "string" && company.timezone.length > 0
        ? company.timezone
        : "UTC";
    const currency =
      typeof company.default_currency === "string" && company.default_currency.length > 0
        ? company.default_currency
        : "usd";

    const now = new Date();
    const referenceDate =
      data?.referenceDate && isValidDayString(data.referenceDate)
        ? data.referenceDate
        : companyLocalDateString(timezone, now);
    const windows = buildReportingWindows(timezone, referenceDate);

    const snapshot: HomeReportingSnapshot = {
      contractVersion: REPORTING_CONTRACT_VERSION,
      company: { id: companyId, timezone, currency },
      scope: "owner",
      authorization: { allowed: true, denialReason: null },
      bookings: {
        status: "ok",
        unavailableReason: null,
        timezone,
        referenceDate,
        statusAsOfNote: STATUS_NOW_NOTE,
        capped: false,
        windows: {
          current7: { ...windows.current7, total: 0, byStatus: emptyStatusBreakdown(), daily: [] },
          previous7: {
            ...windows.previous7,
            total: 0,
            byStatus: emptyStatusBreakdown(),
            daily: [],
          },
          current30: {
            ...windows.current30,
            total: 0,
            byStatus: emptyStatusBreakdown(),
            daily: [],
          },
          previous30: {
            ...windows.previous30,
            total: 0,
            byStatus: emptyStatusBreakdown(),
            daily: [],
          },
        },
      },
      bookingDemand: null,
      revenue: {
        status: "unavailable",
        unavailableReason: REVENUE_UNAVAILABLE_REASON,
        sourceAvailable: false,
        sourceReason: null,
        receiptDateNote: REVENUE_RECEIPT_DATE_NOTE,
        byCurrency: [],
      },
      partial: false,
      fetchedAt: now.toISOString(),
    };

    // Booking buckets: one bounded read covering all four windows, bucketed
    // in code so the four windows can never disagree about membership.
    try {
      const {
        data: rows,
        error,
        count,
      } = await supabase
        .from("bookings")
        .select("status, scheduled_at", { count: "exact" })
        .eq("company_id", companyId)
        .gte("scheduled_at", windows.previous30.startIso)
        .lt("scheduled_at", windows.current30.endIso)
        .order("scheduled_at", { ascending: true })
        .limit(REPORTING_BOOKING_READ_LIMIT + 1);
      if (error) throw error;
      const list = Array.isArray(rows) ? rows : [];
      if (count !== list.length || list.length > REPORTING_BOOKING_READ_LIMIT) {
        snapshot.bookings.status = "unavailable";
        snapshot.bookings.unavailableReason =
          "Too many appointments in the 60-day span to count exactly; narrow the window and retry.";
        snapshot.bookings.capped = true;
        snapshot.partial = true;
      } else {
        snapshot.bookings.windows.current7 = bucketBookings(list, windows.current7, timezone);
        snapshot.bookings.windows.previous7 = bucketBookings(list, windows.previous7, timezone);
        snapshot.bookings.windows.current30 = bucketBookings(list, windows.current30, timezone);
        snapshot.bookings.windows.previous30 = bucketBookings(list, windows.previous30, timezone);
        if (referenceDate === companyLocalDateString(timezone, now)) {
          try {
            const {
              data: staff,
              count: staffCount,
              error: staffError,
            } = await supabase
              .from("staff_members")
              .select("id", { count: "exact" })
              .eq("company_id", companyId)
              .limit(200);
            if (!staffError && staff?.length && staffCount === staff.length) {
              const {
                data: hours,
                count: hoursCount,
                error: hoursError,
              } = await supabase
                .from("staff_availability")
                .select("start_time, end_time", { count: "exact" })
                .in(
                  "staff_id",
                  staff.map((member: { id: string }) => member.id),
                )
                .limit(500);
              if (!hoursError && Array.isArray(hours) && hoursCount === hours.length) {
                snapshot.bookingDemand = buildBookingDemand(list, hours, timezone, referenceDate);
              }
            }
          } catch {
            // Missing hours leave demand unavailable independently of booking totals.
          }
        }
      }
    } catch {
      snapshot.bookings.status = "unavailable";
      snapshot.bookings.unavailableReason = "The booking source is temporarily unavailable.";
      snapshot.partial = true;
    }

    // Independent availability configuration failure must not hide complete booking comparisons.
    // Daily net settled revenue: gated on source availability FIRST. When
    // the source is unavailable the section reports unavailable with the
    // explicit reason — never a fabricated zero or an empty series.
    try {
      const { data: accounts, error: accountsError } = await supabase
        .from("payment_accounts")
        .select("id")
        .eq("company_id", companyId)
        .limit(1);
      if (accountsError) throw accountsError;
      const availability = assessRevenueSourceAvailability({
        paymentsEnabled: company.payments_enabled === true,
        paymentAccountCount: Array.isArray(accounts) ? accounts.length : 0,
      });
      snapshot.revenue.sourceAvailable = availability.available;
      snapshot.revenue.sourceReason = availability.reason;
      if (!availability.available) {
        snapshot.revenue.status = "unavailable";
        snapshot.revenue.unavailableReason =
          `${REVENUE_UNAVAILABLE_REASON} Source check: ${availability.reason ?? ""}`.trim();
        snapshot.partial = true;
      } else {
        const { data: ledgerRows, error: ledgerError } = await supabase
          .from("wallet_ledger")
          .select("kind, amount_cents, currency, booking_id, created_at")
          .eq("company_id", companyId)
          .gte("created_at", windows.current30.startIso)
          .lt("created_at", windows.current30.endIso)
          .order("created_at", { ascending: true })
          .limit(REPORTING_LEDGER_READ_LIMIT + 1);
        if (ledgerError) throw ledgerError;
        const list = Array.isArray(ledgerRows) ? ledgerRows : [];
        if (list.length > REPORTING_LEDGER_READ_LIMIT) {
          snapshot.revenue.status = "unavailable";
          snapshot.revenue.unavailableReason =
            "Too many settled rows in the 30-day span to aggregate exactly; narrow the window and retry.";
          snapshot.partial = true;
        } else {
          snapshot.revenue.status = "ok";
          snapshot.revenue.unavailableReason = null;
          snapshot.revenue.byCurrency = aggregateSettledRevenue(list, timezone);
        }
      }
    } catch {
      snapshot.revenue.status = "unavailable";
      snapshot.revenue.unavailableReason = "The settled-payment source is temporarily unavailable.";
      snapshot.partial = true;
    }

    return snapshot;
  });

export const getOwnerBookingReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        days: z.union([z.literal(7), z.literal(30)]),
        locationId: z.string().uuid().optional(),
        staffId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { resolveOwnedCompanyId } = await import("./company-access");
    const companyId = await resolveOwnedCompanyId(supabase, userId);
    const rate = await checkWorkspaceBucket(getRequest(), REPORTING_RATE_BUCKET, userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      throw new Error("Reporting is limited. Try again in a moment.");
    }
    const [company, services, professionals, locations] = await Promise.all([
      supabase.from("companies").select("timezone").eq("id", companyId).single(),
      supabase.from("services").select("id, name").eq("company_id", companyId),
      supabase.from("staff_members").select("id, display_name").eq("company_id", companyId),
      supabase.from("locations").select("id, name").eq("company_id", companyId).order("name"),
    ]);
    if (company.error || services.error || professionals.error || locations.error) {
      throw new Error("Report details could not be loaded.");
    }
    if (data.locationId && !locations.data.some((location) => location.id === data.locationId)) {
      throw new Error("Choose a location from your workspace.");
    }

    if (data.staffId && !professionals.data.some((member) => member.id === data.staffId)) {
      throw new Error("Choose a staff member from your workspace.");
    }

    const timezone = company.data.timezone || "UTC";
    const endDate = companyLocalDateString(timezone, new Date());
    const startDate = addCompanyDays(endDate, 1 - data.days);
    const startIso = companyDayBoundsForDate(timezone, startDate).startIso;
    const endIso = companyDayBoundsForDate(timezone, endDate).endIso;
    const query = supabase
      .from("bookings")
      .select("status, scheduled_at, service_id, staff_id, location_id", { count: "exact" })
      .eq("company_id", companyId)
      .gte("scheduled_at", startIso)
      .lt("scheduled_at", endIso)
      .limit(REPORTING_BOOKING_READ_LIMIT);
    if (data.locationId) query.eq("location_id", data.locationId);
    if (data.staffId) query.or(staffAssignmentOrFilter(data.staffId));
    const { data: rows, count, error } = await query;
    if (error) throw new Error("Bookings could not be loaded for this report.");
    if (count !== rows.length)
      throw new Error("Choose a shorter date range to count bookings exactly.");

    const todayStartIso = companyDayBoundsForDate(timezone, endDate).startIso;
    const todayRows = rows.filter(
      (row) =>
        isReportingLifecycleStatus(row.status) &&
        Date.parse(row.scheduled_at) >= Date.parse(todayStartIso),
    );
    type ReportRow = (typeof rows)[number];
    const group = (
      field: "service_id" | "staff_id" | "location_id",
      labels: Map<string, string>,
      unassigned: string,
      source = rows,
    ) => {
      const totals = new Map<ReportRow[typeof field], number>();
      for (const row of source) {
        const id = row[field];
        totals.set(id, (totals.get(id) ?? 0) + 1);
      }
      return Array.from(totals, ([id, total]) => ({
        id,
        name: id ? (labels.get(id) ?? "Archived") : unassigned,
        total,
      })).sort(
        (first, second) => second.total - first.total || first.name.localeCompare(second.name),
      );
    };

    const yesterdayDate = addCompanyDays(endDate, -1);
    const yesterdayStartIso = companyDayBoundsForDate(timezone, yesterdayDate).startIso;
    return {
      timezone,
      fetchedAt: new Date().toISOString(),
      locations: locations.data,
      staff: professionals.data.map(({ id, display_name }) => ({ id, name: display_name })),
      yesterday: bucketBookings(
        rows,
        {
          label: "selected",
          startDate: yesterdayDate,
          endDate: yesterdayDate,
          startIso: yesterdayStartIso,
          endIso: todayStartIso,
        },
        timezone,
      ),
      today: bucketBookings(
        rows,
        {
          label: "selected",
          startDate: endDate,
          endDate,
          startIso: todayStartIso,
          endIso,
        },
        timezone,
      ),
      bookings: bucketBookings(
        rows,
        { label: "selected", startDate, endDate, startIso, endIso },
        timezone,
      ),
      todayServices: group(
        "service_id",
        new Map(services.data.map(({ id, name }) => [id, name])),
        "No service",
        todayRows,
      ),
      services: group(
        "service_id",
        new Map(services.data.map(({ id, name }) => [id, name])),
        "No service",
      ),
      professionals: group(
        "staff_id",
        new Map(professionals.data.map(({ id, display_name }) => [id, display_name])),
        "Unassigned",
      ),
      locationTotals: group(
        "location_id",
        new Map(locations.data.map(({ id, name }) => [id, name])),
        "No location recorded",
      ),
    };
  });
