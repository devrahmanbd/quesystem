import type { PaymentProvider, ProviderId } from "./providers";
import { stripeProvider } from "./stripe-provider";
import { paypalProvider } from "./paypal-provider";
import { twocheckoutProvider, authorizeNetProvider } from "./invoice-providers";

export const providers: Record<ProviderId, PaymentProvider> = {
  stripe: stripeProvider,
  paypal: paypalProvider,
  twocheckout: twocheckoutProvider,
  authorizenet: authorizeNetProvider,
};

export function getProvider(id: ProviderId): PaymentProvider {
  const p = providers[id];
  if (!p) throw new Error(`Unknown provider: ${id}`);
  return p;
}
