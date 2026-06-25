import Stripe from "stripe";
import type {
  CheckoutArgs,
  CheckoutResult,
  PaymentAccount,
  PaymentProvider,
  PlatformCommission,
} from "./providers";
import { computeCommission } from "./providers";

function stripeClient(account: PaymentAccount): Stripe {
  // BYO mode: tenant supplies their own secret key. Platform mode: Connect on platform key.
  const key =
    account.mode === "byo"
      ? (account.credentials?.secret_key as string)
      : process.env.STRIPE_SECRET_KEY!;
  if (!key) throw new Error("Stripe not configured");
  return new Stripe(key, { apiVersion: "2025-08-27.basil" as any });
}

export const stripeProvider: PaymentProvider = {
  id: "stripe",
  label: "Stripe",
  supportsSplit: true,

  async createOnboardingLink(account, { companyId, returnUrl, refreshUrl, email }) {
    if (!process.env.STRIPE_SECRET_KEY) throw new Error("Platform Stripe key missing");
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2025-08-27.basil" as any,
    });
    let accountId = account?.account_id ?? null;
    if (!accountId) {
      const acct = await stripe.accounts.create({
        type: "express",
        email,
        metadata: { company_id: companyId },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
      });
      accountId = acct.id;
    }
    const link = await stripe.accountLinks.create({
      account: accountId,
      return_url: returnUrl,
      refresh_url: refreshUrl,
      type: "account_onboarding",
    });
    return { url: link.url, account_id: accountId };
  },

  async createCheckout(
    account: PaymentAccount,
    commission: PlatformCommission,
    args: CheckoutArgs,
  ): Promise<CheckoutResult> {
    const stripe = stripeClient(account);
    const fee = account.mode === "platform" ? computeCommission(args.amountCents, commission) : 0;

    const params: Stripe.Checkout.SessionCreateParams = {
      mode: "payment",
      customer_email: args.customerEmail,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: args.currency,
            unit_amount: args.amountCents,
            product_data: { name: args.description },
          },
        },
      ],
      metadata: {
        booking_id: args.bookingId,
        company_id: args.companyId,
        platform_fee: String(fee),
        provider: "stripe",
      },
      success_url: args.successUrl,
      cancel_url: args.cancelUrl,
    };

    // Stripe Connect (Standard/Express): platform takes fee, tenant receives funds.
    if (account.mode === "platform" && account.account_id) {
      params.payment_intent_data = {
        application_fee_amount: fee,
        transfer_data: { destination: account.account_id },
      };
    }

    const session = await stripe.checkout.sessions.create(params);
    return {
      url: session.url!,
      externalRef: session.id,
      splitAtGateway: account.mode === "platform" && !!account.account_id,
      appliedCommissionCents: account.mode === "platform" ? fee : 0,
    };
  },
};
