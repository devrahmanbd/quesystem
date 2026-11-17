import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20260825190000_p3_authoritative_availability.sql"),
  "utf8",
);
const bookingFunctions = readFileSync(resolve(root, "src/lib/booking.functions.ts"), "utf8");
const apiRoute = readFileSync(resolve(root, "src/routes/api/v1/availability.ts"), "utf8");
const bookingRoute = readFileSync(resolve(root, "src/routes/u.$slug.book.tsx"), "utf8");
const types = readFileSync(resolve(root, "src/integrations/supabase/types.ts"), "utf8");
const authorityModule = readFileSync(resolve(root, "src/lib/availability-authority.server.ts"), "utf8");
const actionTools = readFileSync(resolve(root, "src/lib/ai/action-tools.server.ts"), "utf8");

describe("P3 authoritative availability contracts", () => {
  it("retains one bounded evaluator for the booking product while public API-v1 availability is retired", () => {
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.is_booking_slot_available_authoritative",
    );
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.availability_slots_authoritative",
    );
    expect(migration).toContain("IF NOT public.is_booking_slot_available_authoritative(");
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(authorityModule).toContain('rpc("availability_slots_authoritative"');
    expect(bookingFunctions).toContain("queryAuthoritativeSlots");
    expect(bookingFunctions).not.toContain('rpc("availability_slots_authoritative"');
    expect(actionTools).toContain("queryAuthoritativeSlots");
    expect(actionTools).not.toContain("10:00 AM");
    expect(apiRoute).toContain("retiredDeveloperPlatformResponse");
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
  });

  it("clears a stale customer slot and offers recovery after schedule or admission changes", () => {
    expect(bookingRoute).toContain("priorScheduleVersionRef");
    expect(bookingRoute).toContain("Availability changed. Please choose a time again.");
    expect(bookingRoute).toContain('setStepState("slot")');
    expect(bookingRoute).toContain("slotsQuery.refetch()");
    expect(bookingRoute).toContain("Availability is temporarily unavailable.");
  });
});
