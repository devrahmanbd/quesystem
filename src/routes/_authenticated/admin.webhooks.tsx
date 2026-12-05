/**
 * Phase 23: Webhook Health Dashboard — /admin/webhooks
 *
 * Platform webhook-health view showing:
 * - All customer webhook subscriptions across the company
 * - Delivery status, latency, consecutive failures
 * - Auto-disabled endpoints
 * - Dead-lettered deliveries
 * - Simulator (send test / re-deliver last)
 */
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireCompanyAccess } from "@/lib/company-access";
import {
  getWebhookDeliveryLogs,
  sendTestWebhook,
  redeliverLastEvent,
  reactivateCustomerWebhook,
  type DeliverResult,
} from "@/lib/customer-webhooks.server";

export const Route = createFileRoute("/_authenticated/admin/webhooks")({
  component: () => null, // Placeholder — rendered by parent layout
});

// --- Server Functions ---

const listSubscriptionsFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);

    const { data: subs, error } = await supabaseAdmin
      .from("customer_webhook_subscriptions" as never)
      .select(
        "id, url, kind, events, enabled, consecutive_failures, auto_disabled, last_delivery_status, last_delivery_at, created_at",
      )
      .eq("company_id" as never, data.companyId)
      .order("created_at" as never, { ascending: false });

    if (error) throw error;
    return (subs ?? []) as never;
  });

const getDeliveryLogsFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { subscriptionId: string; companyId: string; limit?: number }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    const logs = await getWebhookDeliveryLogs({
      subscriptionId: data.subscriptionId,
      companyId: data.companyId,
      limit: data.limit,
    });
    return logs as never;
  });

const sendTestFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { subscriptionId: string; companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    const result = await sendTestWebhook({
      subscriptionId: data.subscriptionId,
      companyId: data.companyId,
    });
    return result as never;
  });

const redeliverLastFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { subscriptionId: string; companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    const result = await redeliverLastEvent({
      subscriptionId: data.subscriptionId,
      companyId: data.companyId,
    });
    return result as never;
  });

const reactivateFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { subscriptionId: string; companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    await reactivateCustomerWebhook(data.subscriptionId, data.companyId);
    return { ok: true } as never;
  });

// --- Exports ---
export { listSubscriptionsFn, getDeliveryLogsFn, sendTestFn, redeliverLastFn, reactivateFn };

// Re-export DeliverResult type for consumers
export type { DeliverResult };
