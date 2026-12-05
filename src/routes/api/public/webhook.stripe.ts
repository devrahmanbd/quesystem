import { createFileRoute } from "@tanstack/react-router";
import { createHash } from "node:crypto";
import type StripeNS from "stripe";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);
const ALLOWED_PROVIDERS = new Set(["stripe", "paypal", "manual"]);

export const Route = createFileRoute("/api/public/webhook/stripe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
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
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
          apiVersion: "2025-08-27.basil" as any,
        });

        let event: StripeNS.Event;
        try {
          event = await stripe.webhooks.constructEventAsync(body, sig, webhookSecret);
        } catch (err: any) {
          return new Response(`Bad signature: ${err.message}`, { status: 400 });
        }

        const payloadHash = createHash("sha256").update(body).digest("hex");
        const { data: claimed, error: claimError } = await (supabaseAdmin as any).rpc(
          "claim_inbound_webhook_event",
          {
            _provider: "stripe",
            _event_id: event.id,
            _event_type: event.type,
            _payload_sha256: payloadHash,
          },
        );
        if (claimError) return new Response("Webhook event store unavailable", { status: 503 });
        if (!claimed) return new Response("ok");

        try {
          if (event.type === "checkout.session.completed") {
            const session = event.data.object as StripeNS.Checkout.Session;
            const bookingId = isUuid(session.metadata?.booking_id)
              ? session.metadata!.booking_id
              : null;
            if (bookingId) {
              // Never trust metadata for ownership: read the booking's real company.
              const { data: booking } = await (supabaseAdmin as any)
                .from("bookings")
                .select("id, company_id")
                .eq("id", bookingId)
                .maybeSingle();
              if (!booking) {
                await (supabaseAdmin as any).rpc("complete_inbound_webhook_event", {
                  _provider: "stripe",
                  _event_id: event.id,
                });
                return new Response("ok");
              }

              const companyId = booking.company_id as string | null;
              await (supabaseAdmin as any)
                .from("bookings")
                .update({
                  payment_status: "paid",
                  paid_at: new Date().toISOString(),
                  stripe_payment_intent:
                    typeof session.payment_intent === "string" ? session.payment_intent : null,
                })
                .eq("id", bookingId);

              if (companyId && session.amount_total) {
                const rawFee = Number(session.metadata?.platform_fee ?? 0);
                const fee = Number.isFinite(rawFee)
                  ? Math.min(Math.max(Math.round(rawFee), 0), session.amount_total)
                  : 0;
                const net = session.amount_total - fee;
                const provider = ALLOWED_PROVIDERS.has(session.metadata?.provider ?? "")
                  ? session.metadata!.provider
                  : "stripe";
                const { error: ledgerError } = await (supabaseAdmin as any)
                  .from("wallet_ledger")
                  .upsert(
                    {
                      company_id: companyId,
                      booking_id: bookingId,
                      kind: "earning",
                      amount_cents: session.amount_total,
                      gross_cents: session.amount_total,
                      platform_fee_cents: fee,
                      net_to_tenant_cents: net,
                      provider,
                      currency: session.currency || "usd",
                      description: "Booking payment",
                      external_ref: session.id,
                    },
                    { onConflict: "provider,kind,external_ref", ignoreDuplicates: true },
                  );
                if (ledgerError) throw ledgerError;
              }
            }
          }

          // Phase 16: Dispute lifecycle webhooks
          if (event.type === "charge.dispute.created") {
            const dispute = event.data.object as StripeNS.Dispute;
            const chargeId = typeof dispute.charge === "string" ? dispute.charge : null;
            const piId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : null;

            // Find company by payment_intent → booking → company
            let companyId: string | null = null;
            if (piId) {
              const { data: b } = await (supabaseAdmin as any)
                .from("bookings")
                .select("company_id")
                .eq("stripe_payment_intent", piId)
                .maybeSingle();
              companyId = b?.company_id ?? null;
            }

            if (companyId) {
              const { handleDisputeCreated } = await import("@/lib/carding-velocity.server");
              const billingEmail =
                ((dispute as any).payment_intent_details?.charge?.billing_details?.email as
                  string | undefined) ??
                ((dispute as any).charge_details?.billing_details?.email as string | undefined) ??
                null;
              await handleDisputeCreated(supabaseAdmin as any, {
                companyId,
                stripeDisputeId: dispute.id,
                stripeChargeId: chargeId,
                paymentIntentId: piId,
                reason: dispute.reason ?? null,
                status: dispute.status ?? null,
                amountCents: dispute.amount ?? 0,
                currency: dispute.currency ?? "usd",
                customerEmail: billingEmail,
                evidenceDueBy: (dispute as any).evidence_due_by ?? null,
              });
            }
          }

          if (event.type === "charge.dispute.updated" || event.type === "charge.dispute.closed") {
            const dispute = event.data.object as StripeNS.Dispute;
            const { handleDisputeUpdated } = await import("@/lib/carding-velocity.server");
            await handleDisputeUpdated(supabaseAdmin as any, {
              stripeDisputeId: dispute.id,
              status: dispute.status ?? null,
            });
          }

          if (event.type === "charge.refunded") {
            const charge = event.data.object as StripeNS.Charge;
            const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
            if (pi) {
              const { data: b } = await (supabaseAdmin as any)
                .from("bookings")
                .select("id, company_id")
                .eq("stripe_payment_intent", pi)
                .maybeSingle();
              if (b) {
                const { error: refundLedgerError } = await (supabaseAdmin as any)
                  .from("wallet_ledger")
                  .upsert(
                    {
                      company_id: b.company_id,
                      booking_id: b.id,
                      kind: "refund",
                      amount_cents: -(charge.amount_refunded ?? 0),
                      provider: "stripe",
                      currency: charge.currency || "usd",
                      description: "Refund",
                      external_ref: charge.id,
                    },
                    { onConflict: "provider,kind,external_ref", ignoreDuplicates: true },
                  );
                if (refundLedgerError) throw refundLedgerError;
                await (supabaseAdmin as any)
                  .from("bookings")
                  .update({ payment_status: "refunded" })
                  .eq("id", b.id);
              }
            }
          }

          if (
            event.type === "customer.subscription.updated" ||
            event.type === "customer.subscription.created" ||
            event.type === "customer.subscription.deleted"
          ) {
            const sub = event.data.object as StripeNS.Subscription;
            const priceId = sub.items.data[0]?.price?.id ?? null;
            // Map Stripe price → plan row (plans table has stripe_price_id).
            const { data: plan } = priceId
              ? await (supabaseAdmin as any)
                  .from("plans")
                  .select("id")
                  .eq("stripe_price_id", priceId)
                  .maybeSingle()
              : { data: null };
            const planId =
              event.type === "customer.subscription.deleted" ? null : (plan?.id ?? null);
            // Find company by stripe_customer_id
            const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
            const { data: existing } = await (supabaseAdmin as any)
              .from("subscriptions")
              .select("company_id, plan_id")
              .eq("stripe_customer_id", customerId)
              .maybeSingle();
            if (existing?.company_id) {
              await (supabaseAdmin as any)
                .from("subscriptions")
                .update({
                  plan_id: planId,
                  status: sub.status,
                  stripe_subscription_id: sub.id,
                  current_period_end: (sub as any).current_period_end
                    ? new Date((sub as any).current_period_end * 1000).toISOString()
                    : null,
                })
                .eq("company_id", existing.company_id);

              // Soft-lock: if downgrade, mark over-quota assets as needing attention.
              // We don't delete data — set companies.quota_locked = true so the UI
              // can warn and disable creating new ones until the user clears it.
              const downgrade = existing.plan_id && existing.plan_id !== planId;
              if (downgrade) {
                await (supabaseAdmin as any)
                  .from("companies")
                  .update({ quota_locked_at: new Date().toISOString() })
                  .eq("id", existing.company_id);
                await (supabaseAdmin as any).from("audit_log").insert({
                  actor_id: null,
                  action: "billing.plan.changed",
                  target_type: "company",
                  target_id: existing.company_id,
                  metadata: { from: existing.plan_id, to: planId, stripe_subscription: sub.id },
                });
              }
            }
          }

          await (supabaseAdmin as any).rpc("complete_inbound_webhook_event", {
            _provider: "stripe",
            _event_id: event.id,
          });
          return new Response("ok");
        } catch (error) {
          await (supabaseAdmin as any).rpc("fail_inbound_webhook_event", {
            _provider: "stripe",
            _event_id: event.id,
            _error: error instanceof Error ? error.message : "webhook processing failed",
          });
          return new Response("Webhook processing failed", { status: 500 });
        }
      },
    },
  },
});
