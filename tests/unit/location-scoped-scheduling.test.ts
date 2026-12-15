/**
 * Location-scoped scheduling contracts (20261215120000, audit #25).
 * Behavioural proof is the disposable-DB suite
 * tests/security/location-scoped-scheduling.local.sql (LS-1..LS-11);
 * these pins keep the wiring from drifting: one resolver, location
 * reaching evaluator/generator/admission, internal helpers off the
 * client surface, and the TS locationId plumbing.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isSameBookingFingerprint } from "@/lib/booking.functions";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const migration = read("supabase/migrations/20261215120000_location_scoped_scheduling.sql");
const bookingFunctions = read("src/lib/booking.functions.ts");
const authority = read("src/lib/availability-authority.server.ts");
const operatorForm = read("src/components/operator-booking-form.tsx");
const businessHours = read("src/lib/business-hours.functions.ts");
const staffAvailability = read("src/lib/staff-availability.functions.ts");

describe("location-scoped scheduling", () => {
  it("resolves the effective location in one internal helper", () => {
    expect(migration).toContain("CREATE FUNCTION public.resolve_scheduling_location(");
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.resolve_scheduling_location(uuid, uuid, uuid[], uuid, uuid)",
    );
    expect(migration).toContain("FROM PUBLIC, anon, authenticated, service_role");
    // Evaluator, generator and admission all resolve through it.
    expect(
      migration.match(/public\.resolve_scheduling_location\(/g)?.length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("adds per-location business hours and scoped staff hours additively", () => {
    expect(migration).toContain("CREATE TABLE public.location_business_hours");
    expect(migration).toContain("UNIQUE (location_id, weekday)");
    expect(migration).toContain("is_closed");
    expect(migration).toContain(
      "ADD COLUMN location_id uuid REFERENCES public.locations(id) ON DELETE CASCADE",
    );
    expect(businessHours).toContain("upsertLocationBusinessHours");
    expect(businessHours).toContain("deleteLocationBusinessHours");
    expect(staffAvailability).toContain("locationId");
  });

  it("binds strict offered-set admission to the effective location", () => {
    expect(migration).toContain(
      "_company_id, _service_id, _staff_id, _scheduled_at, _party_size, NULL, effective_location",
    );
    expect(migration).toContain("location_id\n  ) VALUES (");
    // Operator resolved location reaches the admission core.
    expect(migration).toContain("NULL, admission_key, NULL, NULL, 0, resolved_location");
    // Reschedule 6-arg offered helper kept for untouched bodies.
    expect(migration).toContain("_party_size, _exclude_booking_id, NULL");
  });

  it("carries locationId through public slots, admission and operator slots", () => {
    expect(authority).toContain("_location_id: query.locationId ?? null");
    expect(bookingFunctions).toContain("locationId: z.string().uuid().optional()");
    expect(bookingFunctions).toContain("_location_id: data.locationId ?? null");
    expect(bookingFunctions).toContain("locations: locations ?? []");
    expect(operatorForm).toContain("locationId: locationId || undefined");
  });

  it("treats a chosen location as part of the idempotency fingerprint", () => {
    const replay = {
      service_id: "svc",
      scheduled_at: "2027-01-01T10:00:00.000Z",
      party_size: 1,
      customer_name: "A",
      customer_email: "a@example.invalid",
      customer_phone: null,
      location_id: "loc-a",
    };
    const request = {
      serviceId: "svc",
      scheduledAt: "2027-01-01T10:00:00.000Z",
      partySize: 1,
      customerName: "A",
      customerEmail: "a@example.invalid",
      customerPhone: null,
    };
    expect(isSameBookingFingerprint(replay, { ...request, locationId: "loc-a" })).toBe(true);
    expect(isSameBookingFingerprint(replay, { ...request, locationId: "loc-b" })).toBe(false);
    // Unscoped retry still replays a server-derived location.
    expect(isSameBookingFingerprint(replay, request)).toBe(true);
  });
});
