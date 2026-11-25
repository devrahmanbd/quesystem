import Stripe from "stripe";

/**
 * Core deferral (2026-11-25, docs/core-deferrals.md): Stripe is parked by
 * owner decision 2026-11-17 ("Keep stripe out for now") and deposits,
 * card-on-file, and revenue reporting are formally deferred from the
 * initial Core release. These messages are the fail-closed errors the
 * payment server fns throw while parked. Removing them is a resume
 * decision for the owner, not a cleanup.
 */
export const PAYMENTS_DEFERRED_MESSAGE =
  "Payments are deferred in the initial Core release: Stripe is parked and no checkout can be created. No payment state was changed.";

export const STRIPE_BYO_REJECTED_MESSAGE =
  "Stripe payments are deferred in the initial Core release (Stripe is parked): a bring-your-own Stripe account or secret key is not accepted while parked.";

export function getStripe(secretKey?: string | null): Stripe | null {
  const key = secretKey || process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key, { apiVersion: "2025-08-27.basil" as any });
}

export function computeChargeable(args: {
  basePriceCents: number;
  partySize: number;
  paymentMode: "none" | "deposit" | "full";
  depositAmountCents: number;
  depositPercent: number;
  discountCents: number;
}) {
  const subtotal = Math.max(
    0,
    args.basePriceCents * Math.max(1, args.partySize) - args.discountCents,
  );
  if (args.paymentMode === "none") return { total: subtotal, due: 0 };
  if (args.paymentMode === "full") return { total: subtotal, due: subtotal };
  // deposit
  const pct = args.depositPercent > 0 ? Math.round((subtotal * args.depositPercent) / 100) : 0;
  const due = args.depositAmountCents > 0 ? args.depositAmountCents : pct;
  return { total: subtotal, due: Math.min(due, subtotal) };
}
