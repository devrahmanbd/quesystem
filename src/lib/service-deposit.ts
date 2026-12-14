/**
 * Service deposit display derivation.
 *
 * The persisted source is `services.deposit_amount_cents` /
 * `services.deposit_percent` (migration 20260621200511, defaults 0).
 * No editor writes these columns yet — deposits/card-on-file are
 * formally deferred and Stripe is parked — so real services read
 * "None" until that capability lands. The label only ever restates
 * persisted values; it never invents a deposit rule.
 */
export type ServiceDepositFields = {
  deposit_amount_cents?: number | null;
  deposit_percent?: number | null;
};

export function formatServiceMoney(cents: number, currency?: string): string {
  return currency && /^[A-Z]{3}$/.test(currency)
    ? new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100)
    : `${cents.toLocaleString()} cents`;
}

export function serviceDepositLabel(service: ServiceDepositFields, currency?: string): string {
  const percent = service.deposit_percent ?? 0;
  if (Number.isFinite(percent) && percent > 0) return `${percent}% upfront`;
  const amount = service.deposit_amount_cents ?? 0;
  if (Number.isFinite(amount) && amount > 0)
    return `${formatServiceMoney(amount, currency)} required`;
  return "None";
}
