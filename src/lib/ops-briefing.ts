/**
 * QUE Phase 15 — Ops briefing contract.
 *
 * OPS_BRIEFING_CONTRACT_VERSION 1.1.0 — single source of truth for the
 * daily-operations briefing vocabulary. The briefing is the productivity
 * layer's answer to "what should I do right now?": a single deterministic
 * view composed from live fleet data, split into Now / Next / At risk.
 *
 *   NOW     — today's incoming work: confirmed bookings for the rest of
 *             today, open urgent/high follow-up tasks, open high-priority
 *             follow-ups due today.
 *   NEXT    — tomorrow's load: confirmed bookings on tomorrow's company
 *             day (the 48h horizon from the start of today, in the company
 *             timezone), pending follow-ups beyond today, open low-priority
 *             queue.
 *   AT RISK — the no-show forecast: today's at-risk bookings (medium/high
 *             risk bucket per noshow-risk.ts) plus overdue follow-ups.
 *
 * Design decisions, stated honestly:
 *
 *   1. The briefing is PURE COMPOSITION, not prediction beyond the
 *      deterministic no-show score. It joins what already exists (bookings,
 *      reminders, follow-up tasks, risk scores) — no model, no guesswork,
 *      and an operator can reproduce every row by querying the same tables.
 *
 *   2. The briefing is per-company, company-scoped on input, and never
 *      touches other companies' rows even before RLS (service_role only).
 *
 *   3. It never throws at the dashboard: each section has its own
 *      try/catch and degrades to "unavailable" with the honest reason,
 *      because a broken briefing must never mask the booking data itself.
 */
import { createServiceClient, resolveServiceRoleConfig, type SupabaseDatabaseClient } from "@/integrations/supabase/shared-client";

import {
  computeNoShowRisk,
  type NoShowRiskResult,
  type BookingHistoryForRisk,
} from "./noshow-risk";
import type { FollowUpTaskRow } from "./followup-tasks";
import { listFollowUpTasks } from "./followup-tasks";
import {
  companyDayBounds,
  companyLocalDateString,
  companyTomorrowBounds,
} from "./decision-deck";

export const OPS_BRIEFING_CONTRACT_VERSION = "1.1.0" as const;

export interface BriefingBooking {
  id: string;
  customer_name: string | null;
  customer_email: string | null;
  service_name: string | null;
  staff_name: string | null;
  scheduled_at: string;
  status: string;
  party_size: number | null;
  created_at: string;
  risk: NoShowRiskResult | null;
}

export interface BriefingSection<T> {
  items: T[];
  /** Honest per-section availability: "ok" or the reason it could not load. */
  status: "ok" | "unavailable";
  unavailableReason?: string;
}

export interface OpsBriefing {
  company_id: string;
  /** ISO date string (company timezone) the briefing covers. */
  for_date: string;
  now: {
    today_bookings: BriefingSection<BriefingBooking>;
    urgent_followups: BriefingSection<FollowUpTaskRow>;
  };
  next: {
    upcoming_bookings: BriefingSection<BriefingBooking>;
    open_queue: BriefingSection<FollowUpTaskRow>;
  };
  at_risk: {
    risky_today: BriefingSection<BriefingBooking>;
    overdue_followups: BriefingSection<FollowUpTaskRow>;
    /** Aggregate forecast share: share of today's bookings at medium+ risk. */
    today_risk_share: number | null;
  };
  generated_at: string;
}

export class OpsBriefingError extends Error {
  readonly section: string;
  constructor(section: string, message: string, opts?: { cause?: unknown }) {
    super(message, opts);
    this.name = "OpsBriefingError";
    this.section = section;
  }
}

function db(): SupabaseDatabaseClient {
  const config = resolveServiceRoleConfig();
  if (!config) {
    throw new OpsBriefingError("db", "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  return createServiceClient(config);
}

interface BookingWithJoins {
  id: string;
  customer_name: string | null;
  scheduled_at: string;
  status: string;
  party_size: number | null;
  created_at: string;
  service: { name: string | null } | null;
  staff: { display_name: string | null } | null;
  customer_email: string | null;
}

/**
 * Fetch bookings in a time window with joined service/staff names.
 * Capped at 200 rows per section — the briefing informs the next shift,
 * it is not a full report generator.
 */
async function fetchBookings(params: {
  companyId: string;
  from: string;
  to: string;
  statuses?: string[];
}): Promise<BriefingBooking[]> {
  const s = db();
  const statuses = params.statuses ?? ["confirmed", "pending"];
  const { data, error } = await s
    .from("bookings")
    .select(
      "id, customer_name, scheduled_at, status, party_size, created_at, customer_email, service:services(name), staff:staff_members(display_name)",
    )
    .eq("company_id", params.companyId)
    .in(
      "status",
      statuses as Array<"pending" | "confirmed" | "completed" | "cancelled" | "no_show">,
    )
    .gte("scheduled_at", params.from)
    .lt("scheduled_at", params.to)
    .order("scheduled_at", { ascending: true })
    .limit(200);
  if (error) throw new OpsBriefingError("bookings", error.message);
  return ((data ?? []) as unknown as BookingWithJoins[]).map((b) => ({
    id: b.id,
    customer_name: b.customer_name,
    customer_email: b.customer_email,
    service_name: b.service?.name ?? null,
    staff_name: b.staff?.display_name ?? null,
    scheduled_at: b.scheduled_at,
    status: b.status,
    party_size: b.party_size,
    created_at: b.created_at,
    risk: null, // risk filled downstream by scoreBookings
  }));
}

/**
 * Score a booking's no-show risk from its customer's own history. One
 * round-trip per customer is acceptable at briefing volume; the pure
 * scorer is cached per-customer within a single briefing run.
 */
async function scoreBookings(
  companyId: string,
  bookings: BriefingBooking[],
): Promise<BriefingBooking[]> {
  const s = db();
  const historyCache = new Map<string, BookingHistoryForRisk>();

  const customerEmails = Array.from(
    new Set(bookings.map((b) => b.customer_email).filter(Boolean)),
  ) as string[];

  if (customerEmails.length > 0) {
    const { data: past, error } = await s
      .from("bookings")
      .select("id, status, scheduled_at, created_at, party_size, customer_email")
      .eq("company_id", companyId)
      .in("customer_email", customerEmails)
      .neq("status", "cancelled");

    if (!error && past) {
      const rows = past as unknown as Array<{
        id: string;
        status: string;
        scheduled_at: string;
        created_at: string;
        party_size: number | null;
        customer_email: string;
      }>;

      // Group by customer_email
      const byEmail = new Map<string, typeof rows>();
      for (const row of rows) {
        if (!byEmail.has(row.customer_email)) {
          byEmail.set(row.customer_email, []);
        }
        byEmail.get(row.customer_email)!.push(row);
      }

      // Populate historyCache
      for (const email of customerEmails) {
        const customerRows = (byEmail.get(email) ?? []).slice(0, 50);
        const total = customerRows.length;
        const noShows = customerRows.filter((r) => r.status === "no_show").length;
        historyCache.set(email, {
          totalBookings: total,
          noShowCount: noShows,
          partySize: null, // per-booking party size merged below
          leadTimeMinutes: null,
          confirmationOutcome: null,
          appointmentHour: null,
        });
      }
    }
  }

  async function historyFor(customerEmail: string | null): Promise<BookingHistoryForRisk | null> {
    if (!customerEmail) return null;
    if (historyCache.has(customerEmail)) return historyCache.get(customerEmail)!;
    // Fallback if somehow not in cache (e.g. error in batch query)
    const { data: past, error } = await s
      .from("bookings")
      .select("id, status, scheduled_at, created_at, party_size")
      .eq("company_id", companyId)
      .eq("customer_email", customerEmail)
      .neq("status", "cancelled")
      .limit(50);
    if (error) return null;
    const rows = (past ?? []) as unknown as Array<{
      id: string;
      status: string;
      scheduled_at: string;
      created_at: string;
      party_size: number | null;
    }>;
    const total = rows.length;
    const noShows = rows.filter((r) => r.status === "no_show").length;
    historyCache.set(customerEmail, {
      totalBookings: total,
      noShowCount: noShows,
      partySize: null,
      leadTimeMinutes: null,
      confirmationOutcome: null,
      appointmentHour: null,
    });
    return historyCache.get(customerEmail)!;
  }

  const scored: BriefingBooking[] = [];
  for (const b of bookings) {
    // For each booking, copy the cached history base to avoid mutating the shared base
    // when setting per-booking attributes (partySize, leadTimeMinutes, etc.)
    const baseHist = await historyFor(b.customer_email ?? null);
    if (!baseHist) {
      scored.push({ ...b, risk: null });
      continue;
    }
    const hist = { ...baseHist };
    // Merge per-booking evidence into the customer history for this booking.
    const appt = new Date(b.scheduled_at);
    hist.partySize = b.party_size;
    hist.leadTimeMinutes = Math.max(
      0,
      Math.round((appt.getTime() - new Date(b.created_at).getTime()) / 60_000),
    );
    hist.appointmentHour = !Number.isNaN(appt.getTime()) ? appt.getHours() : null;
    const result = computeNoShowRisk(hist);
    scored.push({ ...b, risk: result });
  }
  return scored;
}

/**
 * The briefing's anchor: today and tomorrow as company-day bounds.
 * `todayStart`/`todayEnd` are the company day's [start, end) instants and
 * `nextEnd` is the end of the NEXT company day, so NEXT covers exactly
 * tomorrow's company day (the 48h horizon from the start of today, in the
 * company timezone — for a 24-hour day the two are the same span). A null
 * or invalid timezone falls back to UTC (the companyDayBounds rule); the
 * no-argument form keeps that UTC fallback. The old form anchored on the
 * UTC calendar date, so a company west of UTC briefed on the wrong "today"
 * for hours every day, and NEXT was a rolling 48h window rather than
 * tomorrow's day.
 */
export function briefingWindow(
  timezone: string | null = null,
  now: Date = new Date(),
): {
  todayStart: string;
  todayEnd: string;
  nextEnd: string;
  todayDate: string;
} {
  const today = companyDayBounds(timezone, now);
  const tomorrow = companyTomorrowBounds(timezone, now);
  return {
    todayStart: today.startIso,
    todayEnd: today.endIso,
    nextEnd: tomorrow.endIso,
    todayDate: companyLocalDateString(timezone, now),
  };
}

/**
 * Build the full ops briefing for one company. Each section degrades
 * honestly — one dead join never blanks the whole briefing.
 */
export async function buildOpsBriefing(companyId: string): Promise<OpsBriefing> {
  // The company timezone anchors the briefing's today/tomorrow. A missing
  // row or an unreadable value degrades to the UTC fallback (the
  // companyDayBounds rule) rather than failing the briefing.
  let companyTimezone: string | null = null;
  try {
    const { data } = await db()
      .from("companies")
      .select("timezone")
      .eq("id", companyId)
      .maybeSingle();
    const tz = (data as { timezone?: unknown } | null)?.timezone;
    if (typeof tz === "string") companyTimezone = tz;
  } catch {
    companyTimezone = null;
  }
  const window = briefingWindow(companyTimezone);

  const [todayBookings, upcoming, openQueue, riskyCandidates] = await Promise.all([
    fetchBookings({
      companyId,
      from: window.todayStart,
      to: window.todayEnd,
      statuses: ["confirmed", "pending"],
    }).catch((e) => null),
    fetchBookings({
      companyId,
      from: window.todayEnd,
      to: window.nextEnd,
      statuses: ["confirmed"],
    }).catch((e) => null),
    listFollowUpTasks({ companyId, status: "open" }).catch((e) => null),
    fetchBookings({ companyId, from: window.todayStart, to: window.todayEnd }).catch((e) => null),
  ]);

  // Score today's bookings for the risk view; upcoming list stays unscored
  // (the briefing forecasts today, not tomorrow's detail).
  const todayScored = todayBookings ? await scoreBookings(companyId, todayBookings) : null;
  const risky = todayScored
    ? todayScored.filter(
        (b) => b.risk !== null && (b.risk.bucket === "medium" || b.risk.bucket === "high"),
      )
    : null;
  const todayRiskShare =
    todayScored && todayScored.length > 0 && risky && risky.length > 0
      ? risky.length / todayScored.length
      : null;

  const nowMs = Date.now();
  const overdue = (openQueue ?? []).filter((t) => t.due_at && new Date(t.due_at).getTime() < nowMs);
  const dueToday = (openQueue ?? []).filter(
    (t) =>
      t.due_at &&
      new Date(t.due_at).getTime() >= nowMs &&
      new Date(t.due_at).getTime() < nowMs + 24 * 3_600_000,
  );
  const urgent = (openQueue ?? []).filter((t) => t.priority <= 1);

  return {
    company_id: companyId,
    for_date: window.todayDate,
    now: {
      today_bookings: {
        items: (todayScored ?? []).filter((b) => new Date(b.scheduled_at).getTime() >= nowMs),
        status: todayScored ? "ok" : "unavailable",
        ...(todayBookings === null ? { unavailableReason: "could not load today's bookings" } : {}),
      },
      urgent_followups: {
        items: urgent,
        status: openQueue ? "ok" : "unavailable",
        ...(openQueue === null ? { unavailableReason: "could not load follow-up tasks" } : {}),
      },
    },
    next: {
      upcoming_bookings: {
        items: upcoming ?? [],
        status: upcoming ? "ok" : "unavailable",
        ...(upcoming === null ? { unavailableReason: "could not load upcoming bookings" } : {}),
      },
      open_queue: {
        items: dueToday,
        status: openQueue ? "ok" : "unavailable",
        ...(openQueue === null ? { unavailableReason: "could not load follow-up tasks" } : {}),
      },
    },
    at_risk: {
      risky_today: {
        items: risky !== null ? risky : [],
        status: todayScored ? "ok" : "unavailable",
        ...(todayBookings === null ? { unavailableReason: "could not load today's bookings" } : {}),
      },
      overdue_followups: {
        items: overdue,
        status: openQueue ? "ok" : "unavailable",
        ...(openQueue === null ? { unavailableReason: "could not load follow-up tasks" } : {}),
      },
      today_risk_share: todayRiskShare,
    },
    generated_at: new Date().toISOString(),
  };
}
