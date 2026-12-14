/**
 * Phase 01 disposable acceptance — post-run database verification.
 *
 * The browser specs assert what the UI shows; this module asserts what the
 * DATABASE persisted. Every check reads the disposable database through the
 * service-role admin client after Playwright has finished:
 *   - lifecycle transitions persisted with the expected end statuses;
 *   - each real transition advanced operation_version exactly once, and the
 *     booking_lifecycle_events sequence matches (statuses, versions and
 *     actor kinds) — no fabricated or duplicated history;
 *   - the customer token acted only on its own booking (a same-tenant
 *     control booking is untouched, with zero events);
 *   - the rescheduled booking occupies a slot the product's RPC offered
 *     for the chosen day;
 *   - the complete assignment model persisted (staff_id + assigned set);
 *   - recovery/waitlist rows stayed tenant-scoped;
 *   - team link/unlink left no residual access or profile;
 *   - time-off end state is clean (the specs' in-browser reload checks
 *     cover persistence during the run);
 *   - the foreign tenant (beam-co) is byte-for-byte as snapshotted before
 *     provisioning (counts + booking version sum).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, type QaEnv } from "./env";
import type { FixtureManifest } from "./provision";

export interface DbCheck {
  name: string;
  ok: boolean;
  detail: string;
}

interface EventRow {
  previous_status: string;
  next_status: string;
  previous_version: number;
  next_version: number;
  actor_kind: string;
}

async function eventsFor(sb: SupabaseClient, bookingId: string): Promise<EventRow[]> {
  const { data, error } = await sb
    .from("booking_lifecycle_events")
    .select("previous_status, next_status, previous_version, next_version, actor_kind")
    .eq("booking_id", bookingId)
    .order("previous_version", { ascending: true });
  if (error) throw new Error(`events for ${bookingId}: ${error.message}`);
  return (data ?? []) as EventRow[];
}

function expectEvents(
  actual: EventRow[],
  expected: Array<[string, string, number, number, string]>,
): string | null {
  const fmt = (e: EventRow) =>
    `${e.previous_status}->${e.next_status} v${e.previous_version}->v${e.next_version} by ${e.actor_kind}`;
  if (actual.length !== expected.length) {
    return `expected ${expected.length} event(s), found ${actual.length}: [${actual.map(fmt).join("; ")}]`;
  }
  for (let i = 0; i < expected.length; i++) {
    const [ps, ns, pv, nv, ak] = expected[i];
    const a = actual[i];
    if (
      a.previous_status !== ps ||
      a.next_status !== ns ||
      a.previous_version !== pv ||
      a.next_version !== nv ||
      a.actor_kind !== ak
    ) {
      return `event ${i}: got ${fmt(a)}, expected ${ps}->${ns} v${pv}->v${nv} by ${ak}`;
    }
  }
  return null;
}

async function bookingRow(sb: SupabaseClient, id: string) {
  const { data, error } = await sb
    .from("bookings")
    .select("status, operation_version, scheduled_at, staff_id, assigned_staff_ids, company_id")
    .eq("id", id)
    .single();
  if (error) throw new Error(`booking ${id}: ${error.message}`);
  return data;
}

export async function verifyRun(env: QaEnv, manifest: FixtureManifest): Promise<DbCheck[]> {
  const sb: SupabaseClient = adminClient(env);
  const checks: DbCheck[] = [];
  const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });

  const { data: company } = await sb
    .from("companies")
    .select("timezone")
    .eq("id", manifest.companyId)
    .single();
  const tz = (company?.timezone as string) || "UTC";

  // ── Operator lifecycle (ops0: confirm + complete; ops1: no-show) ──────
  {
    const b = await bookingRow(sb, manifest.bookings.ops0.id);
    const ev = await eventsFor(sb, manifest.bookings.ops0.id);
    const evErr = expectEvents(ev, [
      ["pending", "confirmed", 1, 2, "operator"],
      ["confirmed", "completed", 2, 3, "operator"],
    ]);
    add(
      "operator lifecycle: booking 0 confirm + complete persisted",
      b.status === "completed" && b.operation_version === 3 && !evErr,
      `status=${b.status} version=${b.operation_version}${evErr ? `; events: ${evErr}` : "; events exact (2 transitions, +1 version each, actor=operator)"}`,
    );
  }
  {
    const b = await bookingRow(sb, manifest.bookings.ops1.id);
    const ev = await eventsFor(sb, manifest.bookings.ops1.id);
    const evErr = expectEvents(ev, [["confirmed", "no_show", 1, 2, "operator"]]);
    add(
      "operator lifecycle: booking 1 no-show persisted",
      b.status === "no_show" && b.operation_version === 2 && !evErr,
      `status=${b.status} version=${b.operation_version}${evErr ? `; events: ${evErr}` : "; events exact (1 transition, actor=operator)"}`,
    );
  }

  // ── Staff confirm ──────────────────────────────────────────────────────
  {
    const b = await bookingRow(sb, manifest.bookings.staffPending.id);
    const ev = await eventsFor(sb, manifest.bookings.staffPending.id);
    const evErr = expectEvents(ev, [["pending", "confirmed", 1, 2, "operator"]]);
    add(
      "staff lifecycle: assigned pending booking confirmed by staff",
      b.status === "confirmed" && b.operation_version === 2 && !evErr,
      `status=${b.status} version=${b.operation_version}${evErr ? `; events: ${evErr}` : "; events exact (actor=operator)"}`,
    );
  }

  // ── Customer token lifecycle ───────────────────────────────────────────
  {
    const b = await bookingRow(sb, manifest.bookings.customer.id);
    const ev = await eventsFor(sb, manifest.bookings.customer.id);
    const evErr = expectEvents(ev, [
      ["pending", "confirmed", 1, 2, "customer_token"],
      ["confirmed", "pending", 2, 3, "customer_token"],
      ["pending", "cancelled", 3, 4, "customer_token"],
    ]);
    const localDay = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(b.scheduled_at as string));
    const occupiesOffered =
      manifest.rescheduleOfferedSlots.includes(b.scheduled_at as string) &&
      localDay === manifest.rescheduleDay;
    add(
      "customer lifecycle: confirm + reschedule + cancel persisted via token",
      b.status === "cancelled" && b.operation_version === 4 && !evErr && occupiesOffered,
      `status=${b.status} version=${b.operation_version}; final slot ${b.scheduled_at} on ${localDay} (chosen day ${manifest.rescheduleDay}, offered=${manifest.rescheduleOfferedSlots.includes(b.scheduled_at as string)})${evErr ? `; events: ${evErr}` : "; events exact (3 transitions, actor=customer_token)"}`,
    );
  }

  // ── Token isolation: the same-tenant control (donor) is untouched ─────
  {
    const b = await bookingRow(sb, manifest.bookings.donor.id);
    const ev = await eventsFor(sb, manifest.bookings.donor.id);
    add(
      "token isolation: control booking untouched by token actions",
      b.status === "cancelled" && b.operation_version === 1 && ev.length === 0,
      `donor status=${b.status} version=${b.operation_version} events=${ev.length} (expected cancelled / 1 / 0)`,
    );
  }

  // ── Complete assignment model persisted ────────────────────────────────
  {
    const ids = [
      manifest.bookings.ops0.id,
      manifest.bookings.ops1.id,
      manifest.bookings.staffPending.id,
    ];
    let ok = true;
    const details: string[] = [];
    for (const id of ids) {
      const b = await bookingRow(sb, id);
      const assigned = (b.assigned_staff_ids as string[]) ?? [];
      const good =
        b.staff_id === manifest.staffAId &&
        assigned.includes(manifest.staffAId) &&
        assigned.includes(manifest.staffBId);
      if (!good) ok = false;
      details.push(
        `${id.slice(0, 8)}: staff_id=${b.staff_id === manifest.staffAId ? "A" : "?"}, assigned={${assigned.length}}`,
      );
    }
    add("assignment model: staff_id + assigned_staff_ids persisted", ok, details.join("; "));
  }

  // ── Recovery / waitlist tenant scoping ─────────────────────────────────
  {
    const { data: wl } = await sb
      .from("waitlist")
      .select("company_id, status, notify_token")
      .eq("id", manifest.waitlistEntryId)
      .single();
    const { data: fu } = await sb
      .from("followup_tasks")
      .select("company_id")
      .eq("id", manifest.followupTaskId)
      .single();
    const { data: rs } = await sb
      .from("released_slots")
      .select("company_id")
      .eq("id", manifest.releasedSlotId)
      .single();
    const scoped =
      wl?.company_id === manifest.companyId &&
      fu?.company_id === manifest.companyId &&
      rs?.company_id === manifest.companyId;
    add(
      "recovery + waitlist: rows tenant-scoped, offer recorded in DB only",
      Boolean(scoped && wl?.notify_token),
      `waitlist/followup/released-slot company match=${scoped}; notify_token present in DB=${Boolean(wl?.notify_token)} (the spec asserts it never appears in the dashboard projection)`,
    );
  }

  // ── Team link/unlink end state ─────────────────────────────────────────
  {
    const { data: users } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
    const disposable = users.users.find((u) => u.email === manifest.disposableStaffEmail);
    let linkCount = -1;
    if (disposable) {
      const { count } = await sb
        .from("staff_members")
        .select("id", { count: "exact", head: true })
        .eq("user_id", disposable.id);
      linkCount = count ?? -1;
    }
    const { count: leftoverProfiles } = await sb
      .from("staff_members")
      .select("id", { count: "exact", head: true })
      .eq("company_id", manifest.companyId)
      .like("display_name", "QA team access %")
      .gte("created_at", manifest.createdAt);
    add(
      "team access: unlink persisted, no residual profile or link",
      linkCount === 0 && (leftoverProfiles ?? -1) === 0,
      `disposable account staff links=${linkCount} (expected 0); leftover QA team profiles=${leftoverProfiles} (expected 0; the spec removes its own profile)`,
    );
  }

  // ── Availability / time-off end state ──────────────────────────────────
  {
    const { count: availOff } = await sb
      .from("staff_time_off")
      .select("id", { count: "exact", head: true })
      .eq("staff_id", manifest.availabilityStaffId);
    const { count: selfOff } = await sb
      .from("staff_time_off")
      .select("id", { count: "exact", head: true })
      .like("reason", "QA self time off %")
      .gte("created_at", manifest.createdAt);
    add(
      "availability: time-off add/edit/remove cycles left no residue",
      (availOff ?? -1) === 0 && (selfOff ?? -1) === 0,
      `time-off rows for the disposable staff profile=${availOff}; staff self-service rows=${selfOff} (both expected 0 after the specs' own removals; persistence during the run is asserted by the specs' reload checks)`,
    );
  }

  // ── Foreign tenant unchanged ───────────────────────────────────────────
  {
    const before = manifest.tenantB;
    const count = async (table: string) => {
      const { count: c, error } = await sb
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("company_id", before.companyId);
      if (error) throw new Error(`tenant B recount ${table}: ${error.message}`);
      return c ?? 0;
    };
    const { data: versions } = await sb
      .from("bookings")
      .select("operation_version")
      .eq("company_id", before.companyId);
    const sum = (versions ?? []).reduce((s, r) => s + (r.operation_version as number), 0);
    const now = {
      bookings: await count("bookings"),
      waitlist: await count("waitlist"),
      staff: await count("staff_members"),
      followup: await count("followup_tasks"),
      bookingVersionSum: sum,
    };
    const same =
      now.bookings === before.bookings &&
      now.waitlist === before.waitlist &&
      now.staff === before.staff &&
      now.followup === before.followup &&
      now.bookingVersionSum === before.bookingVersionSum;
    add(
      "foreign tenant (beam-co) unchanged",
      same,
      `before bookings=${before.bookings} waitlist=${before.waitlist} staff=${before.staff} followup=${before.followup} versionSum=${before.bookingVersionSum}; after bookings=${now.bookings} waitlist=${now.waitlist} staff=${now.staff} followup=${now.followup} versionSum=${now.bookingVersionSum}`,
    );
  }

  return checks;
}
