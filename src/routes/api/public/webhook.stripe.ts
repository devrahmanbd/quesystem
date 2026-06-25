import { createFileRoute } from "@tanstack/react-router";
import type StripeNS from "stripe";

export const Route = createFileRoute("/api/public/webhook/stripe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { default: Stripe } = await import("stripe");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const sig = request.headers.get("stripe-signature");
        const body = await request.text();
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
        if (!webhookSecret) {
          return new Response("Webhook not configured", { status: 503 });
        }
        if (!sig) {
          return new Response("Missing stripe-signature", { status: 400 });
        }
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2025-08-27.basil" as any });

        let event: StripeNS.Event;
        try {
          event = await stripe.webhooks.constructEventAsync(body, sig, webhookSecret);
        } catch (err: any) {
          return new Response(`Bad signature: ${err.message}`, { status: 400 });
        }

        if (event.type === "checkout.session.completed") {
          const session = event.data.object as StripeNS.Checkout.Session;
          const bookingId = session.metadata?.booking_id;
          const companyId = session.metadata?.company_id;
          if (bookingId) {
            await (supabaseAdmin as any)
              .from("bookings")
              .update({
                payment_status: "paid",
                paid_at: new Date().toISOString(),
                stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : null,
              })
              .eq("id", bookingId);

            if (companyId && session.amount_total) {
              const fee = Number(session.metadata?.platform_fee ?? 0);
              const net = session.amount_total - fee;
              await (supabaseAdmin as any).from("wallet_ledger").insert({
                company_id: companyId,
                booking_id: bookingId,
                kind: "earning",
                amount_cents: session.amount_total,
                gross_cents: session.amount_total,
                platform_fee_cents: fee,
                net_to_tenant_cents: net,
                provider: session.metadata?.provider ?? "stripe",
                currency: session.currency || "usd",
                description: "Booking payment",
                external_ref: session.id,
              });
            }
          }
        }

        if (event.type === "charge.refunded") {
          const charge = event.data.object as StripeNS.Charge;
          const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
          if (pi) {
            const { data: b } = await (supabaseAdmin as any)
              .from("bookings").select("id, company_id").eq("stripe_payment_intent", pi).maybeSingle();
            if (b) {
              await (supabaseAdmin as any).from("wallet_ledger").insert({
                company_id: b.company_id,
                booking_id: b.id,
                kind: "refund",
                amount_cents: -(charge.amount_refunded ?? 0),
                currency: charge.currency || "usd",
                description: "Refund",
                external_ref: charge.id,
              });
              await (supabaseAdmin as any).from("bookings")
                .update({ payment_status: "refunded" }).eq("id", b.id);
            }
          }
        }

        return new Response("ok");
      },
    },
  },
});
