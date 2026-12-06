/**
 * Payment provider abstraction.
 * Each provider implements a small strategy so payments.functions.ts can
 * route Stripe Connect, PayPal Partner, 2Checkout, Authorize.net per tenant.
 */
export type ProviderId = "stripe" | "paypal" | "twocheckout" | "authorizenet";

export type AccountMode = "platform" | "byo";

export interface PaymentAccount {
  id: string;
  company_id: string;
  provider: ProviderId;
  mode: AccountMode;
  account_id: string | null;
  credentials: Record<string, unknown>;
  commission_bps: number | null;
  commission_flat_cents: number | null;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  details_submitted: boolean;
  is_default: boolean;
}

export interface PlatformCommission {
  provider: ProviderId;
  commission_bps: number;
  commission_flat_cents: number;
  min_fee_cents: number;
  enabled: boolean;
}

export interface CheckoutArgs {
  bookingId: string;
  companyId: string;
  companySlug: string;
  companyName: string;
  amountCents: number;
  currency: string;
  customerEmail?: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutResult {
  url: string;
  externalRef: string;
  /** true if split happens at gateway level (Stripe/PayPal). false → settle commission via payout. */
  splitAtGateway: boolean;
  /** commission cents charged via application_fee_amount (when splitAtGateway). */
  appliedCommissionCents: number;
}

export interface PaymentProvider {
  id: ProviderId;
  label: string;
  supportsSplit: boolean;
  /** Create a hosted checkout URL for this tenant. */
  createCheckout(
    account: PaymentAccount,
    commission: PlatformCommission,
    args: CheckoutArgs,
  ): Promise<CheckoutResult>;
  /** Optionally produce onboarding link (Stripe/PayPal). */
  createOnboardingLink?(
    account: PaymentAccount | null,
    args: { companyId: string; returnUrl: string; refreshUrl: string; email?: string },
  ): Promise<{ url: string; account_id: string }>;
}

/** Compute commission cents from settings and amount. */
export function computeCommission(amountCents: number, c: PlatformCommission): number {
  if (!c.enabled) return 0;
  const bps = Math.round((amountCents * c.commission_bps) / 10_000);
  const total = bps + c.commission_flat_cents;
  return Math.max(c.min_fee_cents, total);
}
