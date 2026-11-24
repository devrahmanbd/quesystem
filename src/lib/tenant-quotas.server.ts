/**
 * Phase 14 of TODO-HARDENING.md: Per-tenant quota ceilings.
 *
 * CORRECTION (admission hardening, 2026-11-25 — A5): the monthly
 * BOOKING ceiling is NOT enforced here. The old getTenantQuotaStatus
 * returned hardcoded zeros and checkBookingQuota always returned true,
 * so the "Phase 14 check" in createPublicBooking was a no-op that
 * looked like enforcement. It is deleted. The single monthly booking
 * enforcement is the plan check inside create_public_booking_serialized
 * (under the quota advisory lock, counting created-month bookings
 * excluding cancelled/no_show). DECIDED default: a company with no
 * subscription row — or a plan with no limit — is UNLIMITED.
 * enforceQuota(..., "bookings_per_month") is deliberately not wired
 * into admission either: it counts without a lock (racy) and without a
 * status filter. What remains in this module is the quota config shape
 * for the ceilings that ARE enforced elsewhere (services, staff, ...).
 */

export interface TenantQuotaConfig {
  maxBookingsPerMonth: number;
  /** 0 = unlimited */
  maxApiKeys: number;
  /** 0 = unlimited */
  maxEmbeddedOrigins: number;
}

export const DEFAULT_QUOTA: TenantQuotaConfig = {
  maxBookingsPerMonth: 10000,
  maxApiKeys: 10,
  maxEmbeddedOrigins: 50,
};

export interface TenantQuotaStatus {
  bookingsUsed: number;
  apiKeysUsed: number;
  originsUsed: number;
  overBookingLimit: boolean;
  overApiKeyLimit: boolean;
  overOriginLimit: boolean;
}
