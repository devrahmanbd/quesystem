import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { queryAuthoritativeSlots } from "@/lib/availability-authority.server";

const root = resolve(__dirname, "../..");
const migrationDir = resolve(root, "supabase/migrations");
const migrationFiles = readdirSync(migrationDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const migration = readFileSync(
  resolve(migrationDir, "20260825190000_p3_authoritative_availability.sql"),
  "utf8",
);
const bookingFunctions = readFileSync(resolve(root, "src/lib/booking.functions.ts"), "utf8");
const apiRoute = readFileSync(resolve(root, "src/routes/api/v1/availability.ts"), "utf8");
const bookingRoute = readFileSync(resolve(root, "src/routes/u.$slug.book.tsx"), "utf8");
const types = readFileSync(resolve(root, "src/integrations/supabase/types.ts"), "utf8");
const authorityModule = readFileSync(
  resolve(root, "src/lib/availability-authority.server.ts"),
  "utf8",
);
const actionTools = readFileSync(resolve(root, "src/lib/ai/action-tools.server.ts"), "utf8");

/**
 * Migration-order-aware definition lookup: the LIVE definition of a function
 * is the body in the LAST migration file (in filename order) that
 * (re)creates it — not any one old file. String-matching the P3 file alone
 * is what let Phase 22 silently drop the evaluator call from admission:
 * the P3 file still contained the call while the live function did not.
 */
function lastFunctionDefinition(fnName: string): { file: string; body: string } {
  const defining = migrationFiles.filter((f) =>
    readFileSync(resolve(migrationDir, f), "utf8").includes(
      `CREATE OR REPLACE FUNCTION public.${fnName}(`,
    ),
  );
  expect(defining.length).toBeGreaterThan(0);
  const file = defining[defining.length - 1];
  return { file, body: readFileSync(resolve(migrationDir, file), "utf8") };
}

function lastMigrationCreating(table: string): string {
  const defining = migrationFiles.filter((f) =>
    readFileSync(resolve(migrationDir, f), "utf8").includes(
      `CREATE TABLE IF NOT EXISTS public.${table}`,
    ),
  );
  expect(defining.length).toBeGreaterThan(0);
  return defining[defining.length - 1];
}

describe("P3 authoritative availability contracts", () => {
  it("retains one bounded evaluator for the booking product while public API-v1 availability is retired", () => {
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.is_booking_slot_available_authoritative",
    );
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.availability_slots_authoritative",
    );
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(authorityModule).toContain('supabase.rpc("availability_slots_authoritative"');
    expect(authorityModule).toContain("_location_id: query.locationId ?? null");
    expect(authorityModule).not.toContain('"availability_slots_authoritative" as never');
    expect(bookingFunctions).toContain("queryAuthoritativeSlots");
    expect(bookingFunctions).not.toContain('rpc("availability_slots_authoritative"');
    expect(actionTools).toContain("queryAuthoritativeSlots");
    expect(actionTools).not.toContain("10:00 AM");
    expect(apiRoute).toContain("retiredDeveloperPlatformResponse");
  });

  it("uses one authoritative RPC and forwards the exact requested location and party size", async () => {
    const start = "2027-01-15T10:00:00Z";
    const rpc = vi.fn().mockResolvedValue({
      data: [{ start_at: start, end_at: "2027-01-15T10:30:00Z", schedule_version: 3 }],
      error: null,
    });
    const client = { rpc } as unknown as Parameters<typeof queryAuthoritativeSlots>[0];
    await expect(
      queryAuthoritativeSlots(client, {
        companyId: "company",
        serviceId: "service",
        staffId: null,
        date: "2027-01-15",
        partySize: 2,
        locationId: "branch",
      }),
    ).resolves.toEqual({ slots: [start], scheduleVersion: 3 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("availability_slots_authoritative", {
      _company_id: "company",
      _service_id: "service",
      _staff_id: null,
      _local_date: "2027-01-15",
      _party_size: 2,
      _location_id: "branch",
    });
  });

  it("keeps the evaluator as the admission boundary in the LIVE admission definition (G1)", () => {
    // The evaluator boundary lives in the internal admission function;
    // the public wrapper may be redefined alone (20261219130000 did, to
    // server-derive the confirm deadline) and must route through the
    // internal function rather than bypass it.
    const admission = lastFunctionDefinition("create_public_booking_serialized_internal");
    // The live definition must come after the Phase 22 migration that
    // dropped the call — a definition from 20261120010000 or earlier fails.
    expect(admission.file > "20261120010000").toBe(true);
    expect(admission.body).toContain("IF NOT public.is_booking_slot_available_authoritative(");
    const wrapper = lastFunctionDefinition("create_public_booking_serialized");
    expect(wrapper.body).toContain("create_public_booking_serialized_internal(");
    const reschedule = lastFunctionDefinition("reschedule_booking_by_management_token");
    expect(reschedule.body).toContain("IF NOT public.is_booking_slot_available_authoritative(");
    // Self-exclusion: the reschedule passes its own booking id as the
    // evaluator's exclusion argument. This is asserted on the call
    // itself — the previous form (`_exclude_booking_id` anywhere in
    // the defining file) matched header comments in 20261125052000,
    // not the reschedule body, and broke when 20261127120000 became
    // the defining file while passing the exclusion positionally,
    // unchanged. The behavior is also proven at DB level
    // (tests/security/booking-lifecycle-authority.local.sql and
    // strict-offered-slot.local.sql SO-3).
    expect(reschedule.body).toContain("new_start, b.party_size, b.id");
  });

  it("enforces single-mode, business hours, and provider busy blocks in the LIVE evaluator (G5/G2/G4)", () => {
    const evaluator = lastFunctionDefinition("is_booking_slot_available_authoritative");
    expect(evaluator.body).toContain("assigned_staff_ids");
    expect(evaluator.body).toContain("target_staff <@ s.assigned_staff_ids");
    expect(evaluator.body).toContain("company_business_hours");
    expect(evaluator.body).toContain("staff_calendar_busy_overlap");
    expect(evaluator.body).toContain("_exclude_booking_id");
    const slots = lastFunctionDefinition("availability_slots_authoritative");
    expect(slots.body).toContain("assigned_staff_ids");
    expect(slots.body).toContain("NOT (_staff_id = ANY(s.assigned_staff_ids))");
    // Overlapping base-hours rows must not emit duplicate start_at values.
    expect(slots.body).toContain("emitted");
    expect(lastMigrationCreating("company_business_hours")).toContain("20261125");
    expect(lastMigrationCreating("staff_calendar_busy_blocks")).toContain("20261125");
  });

  it("evaluates governed schedule inputs without leaking calendar content", () => {
    for (const source of [
      "staff_availability",
      "staff_hour_overrides",
      "staff_time_off",
      "company_holidays",
      "external_calendar_feeds",
      "buffer_before_min",
      "buffer_after_min",
      "daily_booking_cap",
      "weekly_booking_cap",
      "assignment_mode",
    ]) {
      expect(migration).toContain(source);
    }
    expect(migration).toContain("Event titles and feed metadata are never selected or returned");
    expect(apiRoute).not.toContain("busy_periods");
    expect(apiRoute).not.toContain("workingStart");
  });

  it("keeps the availability evaluator tenant-bound while the public API route performs no work", () => {
    expect(migration).toContain("WHERE id = _service_id AND company_id = _company_id");
    expect(migration).toContain("sm.id = _staff_id AND sm.company_id = _company_id");
    expect(apiRoute).toContain("retiredDeveloperPlatformResponse");
    expect(apiRoute).not.toContain("calendar_feed");
  });

  it("retains typed schedule version and date validation for booking flows while API-v1 remains retired", () => {
    expect(migration).toContain("schedule_version integer");
    expect(bookingFunctions).toContain("CompanyLocalDateSchema");
    expect(authorityModule).toContain("scheduleVersion");
    expect(apiRoute).toContain("retiredDeveloperPlatformResponse");
    expect(types).toContain("availability_slots_authoritative");
    expect(types).toContain("is_booking_slot_available_authoritative");
    expect(types).toContain("company_business_hours");
    expect(types).toContain("staff_calendar_busy_blocks");
    expect(types).toContain("_exclude_booking_id");
  });

  it("clears a stale customer slot and offers recovery after schedule or admission changes", () => {
    expect(bookingRoute).toContain("priorScheduleVersionRef");
    expect(bookingRoute).toContain("Availability changed. Please choose a time again.");
    expect(bookingRoute).toContain('setStepState("slot")');
    expect(bookingRoute).toContain("slotsQuery.refetch()");
    expect(bookingRoute).toContain("Availability is temporarily unavailable.");
  });
});
