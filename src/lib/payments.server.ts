import Stripe from "stripe";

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
