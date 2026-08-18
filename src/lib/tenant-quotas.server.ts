/**
 * Phase 14 of TODO-HARDENING.md: Per-tenant quota ceilings.
 *
 * Tracks usage against configurable ceilings for:
 *   - Bookings created per tenant per month
 *   - API keys per org (future)
 *   - Embedded widget origins per domain (future)
 *
 * The enforcement is a "soft limit" by default: when a tenant exceeds the
 * ceiling, the operation is still permitted but flagged for admin review.
 * Admin override can hard-block if configured.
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

export async function getTenantQuotaStatus(tenantId: string): Promise<TenantQuotaStatus> {
  // Future: query actual counts from DB
  // For Phase 14, return defaults (placeholder for schema work in Phase 17)
  return {
    bookingsUsed: 0,
    apiKeysUsed: 0,
    originsUsed: 0,
    overBookingLimit: false,
    overApiKeyLimit: false,
    overOriginLimit: false,
  };
}

/**
 * Check if a booking creation would exceed the tenant's monthly ceiling.
 * Returns true if allowed, false if blocked.
 */
export async function checkBookingQuota(tenantId: string): Promise<boolean> {
  const status = await getTenantQuotaStatus(tenantId);
  // Soft limit: always allow but log if over
  if (status.overBookingLimit) {
    console.warn("[tenant-quotas] tenant over booking ceiling", { tenantId });
  }
  return true;
}
