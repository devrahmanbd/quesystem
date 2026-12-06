import type {
  CheckoutArgs,
  CheckoutResult,
  PaymentAccount,
  PaymentProvider,
  PlatformCommission,
} from "./providers";
import { computeCommission } from "./providers";

interface PayPalResponse {
  access_token?: string;
  id?: string;
  links?: Array<{ rel?: string; href?: string }>;
}

const PAYPAL_BASE =
  process.env.PAYPAL_ENV === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";

async function paypalToken(): Promise<string> {
  const id = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PayPal not configured");
  const r = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const j: PayPalResponse = await r.json();
  if (!j.access_token) throw new Error("PayPal auth failed");
  return j.access_token;
}

export const paypalProvider: PaymentProvider = {
  id: "paypal",
  label: "PayPal",
  supportsSplit: true,

  async createOnboardingLink(account, { companyId, returnUrl, email }) {
    const token = await paypalToken();
    const partnerId = process.env.PAYPAL_PARTNER_ID!;
    const r = await fetch(`${PAYPAL_BASE}/v2/customer/partner-referrals`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tracking_id: companyId,
        partner_config_override: { return_url: returnUrl },
        operations: [
          {
            operation: "API_INTEGRATION",
            api_integration_preference: {
              rest_api_integration: {
                integration_method: "PAYPAL",
                integration_type: "THIRD_PARTY",
                third_party_details: { features: ["PAYMENT", "REFUND", "PARTNER_FEE"] },
              },
            },
          },
        ],
        products: ["EXPRESS_CHECKOUT"],
        legal_consents: [{ type: "SHARE_DATA_CONSENT", granted: true }],
        ...(email ? { email } : {}),
      }),
    });
    const j: PayPalResponse = await r.json();
    const link = (j.links || []).find((l) => l.rel === "action_url");
    return { url: link?.href ?? "", account_id: account?.account_id ?? partnerId };
  },

  async createCheckout(
    account: PaymentAccount,
    commission: PlatformCommission,
    args: CheckoutArgs,
  ): Promise<CheckoutResult> {
    const token = await paypalToken();
    const fee = account.mode === "platform" ? computeCommission(args.amountCents, commission) : 0;
    const amount = (args.amountCents / 100).toFixed(2);
    const feeAmount = (fee / 100).toFixed(2);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    if (account.mode === "platform" && account.account_id) {
      headers["PayPal-Auth-Assertion"] =
        Buffer.from(JSON.stringify({ alg: "none" })).toString("base64") +
        "." +
        Buffer.from(
          JSON.stringify({
            iss: process.env.PAYPAL_CLIENT_ID,
            payer_id: account.account_id,
          }),
        ).toString("base64") +
        ".";
    }

    const body: Record<string, unknown> = {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: args.bookingId,
          description: args.description,
          amount: { currency_code: args.currency.toUpperCase(), value: amount },
          ...(account.mode === "platform" && account.account_id
            ? {
                payee: { merchant_id: account.account_id },
                payment_instruction: {
                  disbursement_mode: "INSTANT",
                  platform_fees: [
                    {
                      amount: { currency_code: args.currency.toUpperCase(), value: feeAmount },
                    },
                  ],
                },
              }
            : {}),
        },
      ],
      application_context: {
        return_url: args.successUrl,
        cancel_url: args.cancelUrl,
        brand_name: args.companyName,
      },
    };

    const r = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const j: PayPalResponse = await r.json();
    const approve = (j.links || []).find((l) => l.rel === "approve");
    if (!approve?.href) throw new Error("PayPal order failed: " + JSON.stringify(j));
    return {
      url: approve.href,
      externalRef: j.id ?? "",
      splitAtGateway: account.mode === "platform" && !!account.account_id,
      appliedCommissionCents: account.mode === "platform" ? fee : 0,
    };
  },
};
