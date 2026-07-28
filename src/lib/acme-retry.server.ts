/**
 * ACME retry queue (§2.3, §3.5).
 *
 * The edge (lua-resty-acme) issues certs on demand, but Let's Encrypt rate
 * limits and transient failures need backoff. When a verified domain has no
 * issued cert after the grace window, we enqueue an `acme.retry` job; the
 * cron drains it with exponential backoff and marks `cert_status`.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueue, claimJobs, completeJob, rescheduleJob } from "@/lib/adapters/queue";

const QUEUE = "acme.retry";
const MAX_ATTEMPTS = 6;
const BASE_BACKOFF_MS = 5 * 60_000;

export async function enqueueAcmeRetry(domainId: string, hostname: string, runAt?: Date) {
  await enqueue({ queue: QUEUE, payload: { domainId, hostname } }, { runAt });
}

/** Probe the edge: does a TLS handshake for this host present a real cert? */
async function certIssued(hostname: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${hostname}/api/public/healthz`, { redirect: "manual" });
    return res.status > 0;
  } catch {
    return false;
  }
}

export type AcmeRetryOutcome = {
  processed: number;
  issued: number;
  requeued: number;
  failed: number;
};

export async function drainAcmeRetryQueue(limit = 25): Promise<AcmeRetryOutcome> {
  const jobs = await claimJobs(QUEUE, limit);
  const out: AcmeRetryOutcome = { processed: 0, issued: 0, requeued: 0, failed: 0 };
  for (const job of jobs) {
    out.processed += 1;
    const { domainId, hostname } = (job.payload ?? {}) as {
      domainId: string;
      hostname: string;
    };
    if (!domainId || !hostname) {
      await completeJob(job.id, "malformed payload");
      out.failed += 1;
      continue;
    }
    const ok = await certIssued(hostname);
    if (ok) {
      await supabaseAdmin
        .from("tenant_domains" as never)
        .update({
          status: "active",
          cert_status: "issued",
          cert_last_issued_at: new Date().toISOString(),
        } as never)
        .eq("id" as never, domainId);
      await completeJob(job.id);
      out.issued += 1;
      continue;
    }
    const attempts = Number(job.attempts ?? 0);
    if (attempts + 1 >= MAX_ATTEMPTS) {
      await supabaseAdmin
        .from("tenant_domains" as never)
        .update({ cert_status: "renew_failed" } as never)
        .eq("id" as never, domainId);
      await completeJob(job.id, "max acme attempts reached");
      out.failed += 1;
      continue;
    }
    const delay = BASE_BACKOFF_MS * Math.pow(2, attempts);
    await rescheduleJob(job.id, new Date(Date.now() + delay), "cert not issued yet");
    out.requeued += 1;
  }
  return out;
}

/** Queue retries for verified domains that still have no cert. */
export async function scheduleMissingCertRetries(): Promise<number> {
  const { data } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("id,hostname,cert_status,status")
    .in("status" as never, ["verified"])
    .limit(200);
  const rows = (data ?? []) as unknown as {
    id: string;
    hostname: string;
    cert_status: string | null;
  }[];
  let queued = 0;
  for (const r of rows) {
    if (r.cert_status === "issued") continue;
    await enqueueAcmeRetry(r.id, r.hostname);
    await supabaseAdmin
      .from("tenant_domains" as never)
      .update({ cert_status: "pending" } as never)
      .eq("id" as never, r.id);
    queued += 1;
  }
  return queued;
}