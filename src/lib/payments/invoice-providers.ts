/**
 * 2Checkout and Authorize.net adapters.
 *
 * These gateways don't support true marketplace split payments the way
 * Stripe Connect / PayPal Partner do. Funds settle to the tenant; we record
 * the owed commission in `wallet_ledger` and settle via invoice/ACH through
 * the payouts workflow (super admin marks invoice paid).
 */
import type {
  CheckoutArgs,
  CheckoutResult,
  PaymentAccount,
  PaymentProvider,
  PlatformCommission,
} from "./providers";
import { computeCommission } from "./providers";

function buildHostedRedirect(base: string, params: Record<string, string>): string {
  const u = new URL(base);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.toString();
}

export const twocheckoutProvider: PaymentProvider = {
  id: "twocheckout",
  label: "2Checkout (Verifone)",
  supportsSplit: false,

  async createCheckout(
    account: PaymentAccount,
    commission: PlatformCommission,
    args: CheckoutArgs,
  ): Promise<CheckoutResult> {
    const merchant =
      (account.credentials?.merchant_code as string | undefined) || account.account_id;
    if (!merchant) throw new Error("2Checkout merchant code missing");
    const fee = computeCommission(args.amountCents, commission);
    const url = buildHostedRedirect("https://secure.2checkout.com/checkout/buy", {
      merchant,
      prod: args.description,
      price: (args.amountCents / 100).toFixed(2),
      qty: "1",
      tangible: "N",
      "return-url": args.successUrl,
      "return-type": "redirect",
      "merchant-order-id": args.bookingId,
      currency: args.currency.toUpperCase(),
    });
    return {
      url,
      externalRef: args.bookingId,
      splitAtGateway: false,
      appliedCommissionCents: fee,
    };
  },
};

export const authorizeNetProvider: PaymentProvider = {
  id: "authorizenet",
  label: "Authorize.net",
  supportsSplit: false,

  async createCheckout(
    account: PaymentAccount,
    commission: PlatformCommission,
    args: CheckoutArgs,
  ): Promise<CheckoutResult> {
    const loginId = account.credentials?.api_login_id;
    const transactionKey = account.credentials?.transaction_key;
    if (!loginId || !transactionKey) throw new Error("Authorize.net credentials missing");
    const fee = computeCommission(args.amountCents, commission);

    const base =
      account.credentials?.env === "live"
        ? "https://api.authorize.net/xml/v1/request.api"
        : "https://apitest.authorize.net/xml/v1/request.api";

    const payload = {
      getHostedPaymentPageRequest: {
        merchantAuthentication: { name: loginId, transactionKey },
        transactionRequest: {
          transactionType: "authCaptureTransaction",
          amount: (args.amountCents / 100).toFixed(2),
          currencyCode: args.currency.toUpperCase(),
          order: { invoiceNumber: args.bookingId.slice(0, 20) },
        },
        hostedPaymentSettings: {
          setting: [
            {
              settingName: "hostedPaymentReturnOptions",
              settingValue: JSON.stringify({
                showReceipt: true,
                url: args.successUrl,
                urlText: "Continue",
                cancelUrl: args.cancelUrl,
              }),
            },
          ],
        },
      },
    };

    const r = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j: { token?: string } = await r.json();
    if (!j.token) throw new Error("Authorize.net token failed");
    const url = `https://accept.authorize.net/payment/payment?token=${encodeURIComponent(j.token)}`;
    return {
      url,
      externalRef: args.bookingId,
      splitAtGateway: false,
      appliedCommissionCents: fee,
    };
  },
};
