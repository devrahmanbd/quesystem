import type { Database, Json } from "@/integrations/supabase/types";
// Queue adapter — RabbitMQ via the HTTP management API, with a Postgres
// table fallback (`workflow_runs`-style polling handled by the cron routes).

export type QueueMessage = { queue: string; payload: unknown };

/** One row of the Postgres fallback queue (job_queue has no generated Row use here). */
export type JobQueueRow = Database["public"]["Tables"]["job_queue"]["Row"];

function rabbitConfig() {
  const url = process.env.RABBITMQ_HTTP_URL; // e.g. https://mq.internal:15672
  const user = process.env.RABBITMQ_USER;
  const pass = process.env.RABBITMQ_PASS;
  if (!url || !user || !pass) return null;
  return {
    url: url.replace(/\/+$/, ""),
    auth: `Basic ${btoa(`${user}:${pass}`)}`,
    vhost: encodeURIComponent(process.env.RABBITMQ_VHOST ?? "/"),
  };
}

export function queueDriver(): "rabbitmq" | "postgres" {
  return rabbitConfig() ? "rabbitmq" : "postgres";
}

/** Publish a job. Falls back to a Postgres row when RabbitMQ is unconfigured. */
export async function enqueue(msg: QueueMessage, opts?: { runAt?: Date }): Promise<boolean> {
  const cfg = rabbitConfig();
  if (cfg) {
    try {
      const res = await fetch(`${cfg.url}/api/exchanges/${cfg.vhost}/%2F/publish`, {
        method: "POST",
        headers: { Authorization: cfg.auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          properties: {},
          routing_key: msg.queue,
          payload: JSON.stringify(msg.payload),
          payload_encoding: "string",
        }),
      });
      if (res.ok) return true;
      console.warn("[queue] rabbit publish failed", res.status);
    } catch (e) {
      console.warn("[queue] rabbit error", (e as Error).message);
    }
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("job_queue").insert({
      queue: msg.queue,
      payload: msg.payload as Json,
      run_at: (opts?.runAt ?? new Date()).toISOString(),
    });
    if (error) {
      console.warn("[queue] postgres fallback failed", error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[queue] postgres fallback error", (e as Error).message);
    return false;
  }
}

/** Claim up to `limit` due jobs from the Postgres fallback queue. */
export async function claimJobs(queue: string, limit = 20): Promise<JobQueueRow[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("job_queue")
    .select("*")
    .eq("queue", queue)
    .is("completed_at", null)
    .lte("run_at", new Date().toISOString())
    .order("run_at", { ascending: true })
    .limit(limit);
  return data ?? [];
}

export async function completeJob(id: string, error?: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from("job_queue")
    .update({ completed_at: new Date().toISOString(), last_error: error ?? null })
    .eq("id", id);
}

export async function rescheduleJob(id: string, runAt: Date, error: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("job_queue")
    .select("attempts")
    .eq("id", id)
    .maybeSingle();
  await supabaseAdmin
    .from("job_queue")
    .update({
      run_at: runAt.toISOString(),
      attempts: (data?.attempts ?? 0) + 1,
      last_error: error,
    })
    .eq("id", id);
}
