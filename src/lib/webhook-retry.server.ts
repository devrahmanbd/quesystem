/**
 * Phase 21: Outbound Webhook Retry with Exponential Backoff and Dead Letter.
 *
 * When `deliverWebhook()` fails, the delivery is queued for retry via the
 * job queue (`webhook.retry`). The drain loop processes each job:
 *   - Attempt the delivery
 *   - On failure: reschedule with exponential backoff (5min → 10min → 20min → ...)
 *   - After MAX_ATTEMPTS: mark as dead-lettered, emit security event
 *   - On success: record delivered_at, clear next_retry_at
 *
 * Dead-letter visibility: dead-lettered rows remain queryable for admin
 * review and manual re-trigger.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueue, claimJobs, completeJob, rescheduleJob } from "@/lib/adapters/queue";
import { deliverWebhook } from "./webhooks.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";

const QUEUE = "webhook.retry";
const MAX_ATTEMPTS = 8;
const BASE_BACKOFF_MS = 5 * 60_000; // 5 minutes

export type WebhookRetryJob = {
  webhookId: string;
  companyId: string;
  deliveryId: string;
  event: string;
  payload: Record<string, unknown>;
};

/**
 * Enqueue a failed delivery for retry with exponential backoff.
 */
export async function enqueueWebhookRetry(job: WebhookRetryJob, attempt: number): Promise<void> {
  const backoff = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
  const runAt = new Date(Date.now() + backoff);
  await enqueue({ queue: QUEUE, payload: job }, { runAt });
}

export type WebhookRetryOutcome = {
  processed: number;
  delivered: number;
  requeued: number;
  deadLettered: number;
  failed: number;
};

/**
 * Drain the webhook retry queue. Each job is attempted once; failures are
 * requeued with backoff or dead-lettered after MAX_ATTEMPTS.
 */
export async function drainWebhookRetryQueue(limit = 25): Promise<WebhookRetryOutcome> {
  const jobs = await claimJobs(QUEUE, limit);
  const out: WebhookRetryOutcome = {
    processed: 0,
    delivered: 0,
    requeued: 0,
    deadLettered: 0,
    failed: 0,
  };

  for (const job of jobs) {
    out.processed += 1;

    const payload = (job.payload ?? {}) as Partial<WebhookRetryJob>;
    const { webhookId, companyId, deliveryId, event, payload: eventPayload } = payload;

    if (!webhookId || !companyId || !deliveryId || !event) {
      await completeJob(job.id, "malformed payload");
      out.failed += 1;
      continue;
    }

    // Load webhook config
    const { data: webhookData } = await supabaseAdmin
      .from("outbound_webhooks" as never)
      .select("id, company_id, url, secret, headers, kind, events")
      .eq("id" as never, webhookId)
      .maybeSingle();

    if (!webhookData) {
      await completeJob(job.id, "webhook not found");
      out.failed += 1;
      // Mark delivery as permanently failed
      await supabaseAdmin
        .from("webhook_deliveries" as never)
        .update({ dead_lettered_at: new Date().toISOString() } as never)
        .eq("id" as never, deliveryId);
      continue;
    }

    const webhookRow = webhookData as unknown as {
      id: string;
      company_id: string;
      url: string;
      secret: string | null;
      headers: Record<string, string> | null;
      kind: string;
      events: string[];
    };

    const result = await deliverWebhook({
      webhook: {
        id: webhookRow.id,
        companyId: webhookRow.company_id,
        url: webhookRow.url,
        secret: webhookRow.secret,
        headers: webhookRow.headers ?? {},
        kind: webhookRow.kind as any,
        events: webhookRow.events,
      },
      event,
      payload: (eventPayload ?? {}) as Record<string, unknown>,
    });

    // Count current attempts from the delivery row
    const { data: deliveryData } = await supabaseAdmin
      .from("webhook_deliveries" as never)
      .select("attempts")
      .eq("id" as never, deliveryId)
      .maybeSingle();

    const attempts = ((deliveryData as unknown as { attempts: number } | null)?.attempts ?? 0) + 1;

    if (result.ok && result.body !== "skipped") {
      // Success
      await supabaseAdmin
        .from("webhook_deliveries" as never)
        .update({
          attempts,
          status_code: result.status ?? null,
          response_body: (result.body ?? "").slice(0, 4000),
          error: null,
          delivered_at: new Date().toISOString(),
          next_retry_at: null,
        } as never)
        .eq("id" as never, deliveryId);
      await completeJob(job.id);
      out.delivered += 1;
    } else if (attempts >= MAX_ATTEMPTS) {
      // Dead letter
      await supabaseAdmin
        .from("webhook_deliveries" as never)
        .update({
          attempts,
          status_code: result.status ?? null,
          response_body: result.body?.slice(0, 4000) ?? null,
          error: result.error ?? "max attempts",
          next_retry_at: null,
          dead_lettered_at: new Date().toISOString(),
        } as never)
        .eq("id" as never, deliveryId);
      await completeJob(job.id, `dead-lettered after ${attempts} attempts`);
      out.deadLettered += 1;

      await logSecurityEvent(supabaseAdmin, {
        tenantId: companyId,
        event: SECURITY_EVENTS.WEBHOOK_DEAD_LETTERED,
        severity: SECURITY_SEVERITY.WARNING,
        payload: {
          webhookId,
          deliveryId,
          event,
          attempts,
          error: result.error ?? "max attempts",
        },
      });
    } else {
      // Retry
      await supabaseAdmin
        .from("webhook_deliveries" as never)
        .update({
          attempts,
          status_code: result.status ?? null,
          response_body: result.body?.slice(0, 4000) ?? null,
          error: result.error ?? null,
          next_retry_at: new Date(
            Date.now() + BASE_BACKOFF_MS * Math.pow(2, attempts),
          ).toISOString(),
        } as never)
        .eq("id" as never, deliveryId);

      const nextAttempt = attempts + 1;
      await enqueueWebhookRetry(
        {
          webhookId,
          companyId,
          deliveryId,
          event,
          payload: (eventPayload ?? {}) as Record<string, unknown>,
        },
        nextAttempt,
      );
      await rescheduleJob(
        job.id,
        new Date(Date.now() + BASE_BACKOFF_MS * Math.pow(2, attempts)),
        `retry ${attempts}`,
      );
      out.requeued += 1;

      if (attempts >= 3) {
        await logSecurityEvent(supabaseAdmin, {
          tenantId: companyId,
          event: SECURITY_EVENTS.WEBHOOK_DELIVERY_FAILED,
          severity: SECURITY_SEVERITY.WARNING,
          payload: {
            webhookId,
            deliveryId,
            event,
            attempts,
            error: result.error ?? null,
          },
        });
      }
    }
  }

  return out;
}

/**
 * Get dead-lettered webhook deliveries for admin review.
 */
export async function getDeadLetterDeliveries(opts?: {
  limit?: number;
  companyId?: string;
}): Promise<
  {
    id: string;
    webhookId: string;
    event: string;
    attempts: number;
    error: string | null;
    deadLetteredAt: string;
    createdAt: string;
  }[]
> {
  let query = supabaseAdmin
    .from("webhook_deliveries" as never)
    .select("id, webhook_id, event, attempts, error, dead_lettered_at, created_at")
    .not("dead_lettered_at" as never, "is", null)
    .order("dead_lettered_at" as never, { ascending: false })
    .limit(opts?.limit ?? 100);

  if (opts?.companyId) {
    // Join with outbound_webhooks to filter by company
    const { data: webhookIds } = await supabaseAdmin
      .from("outbound_webhooks" as never)
      .select("id")
      .eq("company_id" as never, opts.companyId);
    const ids = ((webhookIds ?? []) as unknown as { id: string }[]).map((w) => w.id);
    if (ids.length > 0) {
      query = query.in("webhook_id" as never, ids);
    } else {
      return [];
    }
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (
    (data ?? []) as unknown as {
      id: string;
      webhook_id: string;
      event: string;
      attempts: number;
      error: string | null;
      dead_lettered_at: string;
      created_at: string;
    }[]
  ).map((d) => ({
    id: d.id,
    webhookId: d.webhook_id,
    event: d.event,
    attempts: d.attempts,
    error: d.error,
    deadLetteredAt: d.dead_lettered_at,
    createdAt: d.created_at,
  }));
}

/**
 * Retry a specific dead-lettered delivery (manual re-trigger from admin).
 */
export async function retryDeadLetterDelivery(deliveryId: string): Promise<{ ok: boolean }> {
  const { data, error } = await supabaseAdmin
    .from("webhook_deliveries" as never)
    .select("id, webhook_id, event, payload, attempts, error, dead_lettered_at")
    .eq("id" as never, deliveryId)
    .not("dead_lettered_at" as never, "is", null)
    .maybeSingle();

  if (error || !data) return { ok: false };

  const delivery = data as unknown as {
    id: string;
    webhook_id: string;
    event: string;
    payload: Record<string, unknown>;
    attempts: number;
    error: string | null;
    dead_lettered_at: string;
  };

  // Load webhook
  const { data: webhookData } = await supabaseAdmin
    .from("outbound_webhooks" as never)
    .select("id, company_id, url, secret, headers, kind, events")
    .eq("id" as never, delivery.webhook_id)
    .maybeSingle();

  if (!webhookData) return { ok: false };

  const webhookRow = webhookData as unknown as {
    id: string;
    company_id: string;
    url: string;
    secret: string | null;
    headers: Record<string, string> | null;
    kind: string;
    events: string[];
  };

  const result = await deliverWebhook({
    webhook: {
      id: webhookRow.id,
      companyId: webhookRow.company_id,
      url: webhookRow.url,
      secret: webhookRow.secret,
      headers: webhookRow.headers ?? {},
      kind: webhookRow.kind as any,
      events: webhookRow.events,
    },
    event: delivery.event,
    payload: delivery.payload,
  });

  if (result.ok && result.body !== "skipped") {
    await supabaseAdmin
      .from("webhook_deliveries" as never)
      .update({
        dead_lettered_at: null,
        delivered_at: new Date().toISOString(),
        status_code: result.status ?? null,
        error: null,
      } as never)
      .eq("id" as never, deliveryId);
    return { ok: true };
  }

  return { ok: false };
}
