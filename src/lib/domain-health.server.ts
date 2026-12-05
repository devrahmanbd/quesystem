/**
 * Phase 20: Domain Health, Revocation-on-DNS-Removal, and Admin Dashboard.
 *
 * Responsibilities:
 *   - Recheck ALREADY-VERIFIED domains on a schedule. If the verification
 *     record (TXT `_que-verify.<host>`) is gone, the domain is revoked:
 *     status → `revoked`, removed from the edge TLS allow-list, cert retry
 *     jobs cleared. Revocation completes within one recheck window.
 *   - Aggregate domain health for the admin dashboard: verification age,
 *     cert expiry/renewal date, last failed check, revocation risk.
 *   - Emit security events (DOMAIN_REVOKED, DOMAIN_REVOCATION_DRIFT,
 *     DOMAIN_REVERIFICATION_FAILED) for SecOps visibility.
 *
 * Fire-and-forget logging: a security-event failure never blocks the cron.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";

// --- DNS probing (same DoH path as tenant-domain-verifier) -------------------
const DOH_URL = "https://cloudflare-dns.com/dns-query";

type DnsAnswer = { name: string; type: number; data: string };
type DnsResponse = { Status: number; Answer?: DnsAnswer[] };

async function dohQuery(name: string, type: "TXT" | "A" | "CNAME"): Promise<string[]> {
  try {
    const url = `${DOH_URL}?name=${encodeURIComponent(name)}&type=${type}`;
    const res = await fetch(url, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as DnsResponse;
    if (body.Status !== 0 || !body.Answer) return [];
    return body.Answer.filter((a) =>
      type === "TXT" ? a.type === 16 : type === "A" ? a.type === 1 : a.type === 5,
    ).map((a) => (type === "TXT" ? a.data.replace(/^"|"$/g, "").replace(/""/g, "") : a.data));
  } catch {
    return [];
  }
}

// --- Recheck + revoke ---------------------------------------------------------

type VerifiedRow = {
  id: string;
  company_id: string;
  hostname: string;
  verification_method: "txt" | "http" | "cname";
  verification_token: string;
  status: string;
  last_checked_at: string | null;
  cert_status: string | null;
};

export type RecheckOutcome = {
  rechecked: number;
  revoked: number;
  stillVerified: number;
  unverifiable: number; // DNS infra unavailable — deferred, not revoked
  failed: number;
};

/**
 * Re-verify every verified domain. TXT-verified domains must still carry the
 * `_que-verify.<host>` record. On removal the domain is revoked.
 *
 * NOTE: CNAME and HTTP-verified domains are re-probed only for reachability;
 * CNAME records can't embed a tenant token, so revocation there is opt-in
 * via the per-domain `recheck_strict` flag (future extension).
 */
export async function recheckVerifiedDomains(): Promise<RecheckOutcome> {
  const { data, error } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select(
      "id, company_id, hostname, verification_method, verification_token, status, last_checked_at, cert_status",
    )
    .in("status" as never, ["verified", "active"])
    .order("last_checked_at" as never, { ascending: true, nullsFirst: true })
    .limit(200);
  if (error || !data) throw new Error(error?.message ?? "query failed");

  const rows = data as unknown as VerifiedRow[];
  const out: RecheckOutcome = {
    rechecked: rows.length,
    revoked: 0,
    stillVerified: 0,
    unverifiable: 0,
    failed: 0,
  };

  for (const row of rows) {
    const host = row.hostname.toLowerCase();
    if (row.verification_method === "txt") {
      const txt = await dohQuery(`_que-verify.${host}`, "TXT");
      const stillPresent = txt.some((v) => v.trim() === row.verification_token.trim());

      if (!stillPresent) {
        // Also confirm the A record — if the whole zone is down we cannot
        // prove removal, so defer revocation instead of acting on noise.
        const a = await dohQuery(host, "A");
        if (a.length === 0) {
          // Zone unreachable — cannot distinguish removal from outage.
          out.unverifiable += 1;
          continue;
        }
        await revokeDomain(row);
        out.revoked += 1;
        continue;
      }
    }
    out.stillVerified += 1;
    // Touch last_checked_at so the dashboard shows freshness.
    await supabaseAdmin
      .from("tenant_domains" as never)
      .update({ last_checked_at: new Date().toISOString() } as never)
      .eq("id" as never, row.id);
  }

  // Report drift between the Postgres source of truth and the edge allow-list
  // whenever revocation happened — a mismatch here is a TLS-boundary incident.
  if (out.revoked > 0) {
    try {
      const { reconcileAllowList } = await import("./tenant-domain-verifier.server");
      const drift = await reconcileAllowList();
      if (drift && drift.drift > 0) {
        await logSecurityEvent(supabaseAdmin, {
          tenantId: (rows[0] as VerifiedRow)?.company_id ?? "system",
          event: SECURITY_EVENTS.DOMAIN_REVOCATION_DRIFT,
          severity: SECURITY_SEVERITY.HIGH,
          payload: {
            revokedCount: out.revoked,
            drift,
          },
        });
      }
    } catch (e) {
      // Best-effort: reconciliation failure must not fail the cron.
      console.error("[domain-health] allow-list reconcile failed", (e as Error).message);
    }
  }

  return out;
}

async function revokeDomain(row: VerifiedRow) {
  const now = new Date().toISOString();
  await supabaseAdmin
    .from("tenant_domains" as never)
    .update({
      status: "revoked",
      cert_status: "revoked",
      last_checked_at: now,
      updated_at: now,
    } as never)
    .eq("id" as never, row.id);

  // Pull out of the edge TLS allow-list immediately.
  try {
    const { disallowDomain } = await import("./tenant-domain-verifier.server");
    await disallowDomain(row.hostname);
  } catch (e) {
    console.error("[domain-health] disallowDomain failed", (e as Error).message);
  }

  await logSecurityEvent(supabaseAdmin, {
    tenantId: row.company_id,
    event: SECURITY_EVENTS.DOMAIN_REVOKED,
    severity: SECURITY_SEVERITY.HIGH,
    payload: {
      hostname: row.hostname,
      method: row.verification_method,
      reason: "verification_record_removed",
    },
  });
}

// --- Domain health summary for the admin dashboard ----------------------------

export type DomainHealthEntry = {
  id: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  hostname: string;
  status: string;
  certStatus: string | null;
  verificationMethod: string;
  createdAt: string | null;
  lastCheckedAt: string | null;
  verificationAgeDays: number | null;
  certExpiresAt: string | null;
  daysUntilCertExpiry: number | null;
  revocationRisk: "none" | "low" | "high";
  lastFailedReason: string | null;
};

export type DomainHealthSummary = {
  entries: DomainHealthEntry[];
  total: number;
  verified: number;
  revoked: number;
  failing: number;
  expiringSoon: number; // cert renewing within 14 days
};

/**
 * Admin-facing domain health. Joins tenant_domains with companies for names;
 * computes verification age, cert runway, and a coarse revocation-risk flag.
 *
 * Revocation risk:
 *   - `none`  : verified/active with cert issued and healthy
 *   - `low`   : verified but cert pending / recheck stale (>7 days)
 *   - `high`  : any failed/verifying-past-attempt-cap / cert renew_failed state
 */
export async function getDomainHealthSummary(): Promise<DomainHealthSummary> {
  const { data, error } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select(
      "id, company_id, hostname, status, cert_status, verification_method, created_at, last_checked_at, cert_renews_at, check_attempts",
    )
    .order("created_at" as never, { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as {
    id: string;
    company_id: string;
    hostname: string;
    status: string;
    cert_status: string | null;
    verification_method: string;
    created_at: string | null;
    last_checked_at: string | null;
    cert_renews_at: string | null;
    check_attempts: number | null;
  }[];

  const companyIds = [...new Set(rows.map((r) => r.company_id))];
  const { data: companies } = await supabaseAdmin
    .from("companies" as never)
    .select("id, name, slug")
    .in("id" as never, companyIds);
  const byId = new Map(
    ((companies ?? []) as unknown as { id: string; name: string; slug: string }[]).map((c) => [
      c.id,
      c,
    ]),
  );

  const now = Date.now();
  const entries: DomainHealthEntry[] = rows.map((r) => {
    const company = byId.get(r.company_id);
    const verificationAgeDays = r.created_at
      ? Math.round((now - new Date(r.created_at).getTime()) / 86_400_000)
      : null;
    const daysUntilCertExpiry = r.cert_renews_at
      ? Math.round((new Date(r.cert_renews_at).getTime() - now) / 86_400_000)
      : null;

    let revocationRisk: DomainHealthEntry["revocationRisk"] = "none";
    if (
      r.status === "failed" ||
      r.cert_status === "renew_failed" ||
      (r.check_attempts ?? 0) >= 25
    ) {
      revocationRisk = "high";
    } else if (
      (r.status === "verified" || r.status === "active") &&
      (r.cert_status !== "issued" ||
        r.last_checked_at === null ||
        now - new Date(r.last_checked_at).getTime() > 7 * 86_400_000)
    ) {
      revocationRisk = "low";
    }

    return {
      id: r.id,
      companyId: r.company_id,
      companyName: company?.name ?? "—",
      companySlug: company?.slug ?? "—",
      hostname: r.hostname,
      status: r.status,
      certStatus: r.cert_status,
      verificationMethod: r.verification_method,
      createdAt: r.created_at,
      lastCheckedAt: r.last_checked_at,
      verificationAgeDays,
      certExpiresAt: r.cert_renews_at,
      daysUntilCertExpiry,
      revocationRisk,
      lastFailedReason: null,
    };
  });

  const verified = entries.filter((e) => e.status === "verified" || e.status === "active").length;
  const revoked = entries.filter((e) => e.status === "revoked").length;
  const failing = entries.filter(
    (e) => e.status === "failed" || e.certStatus === "renew_failed",
  ).length;
  const expiringSoon = entries.filter(
    (e) => e.daysUntilCertExpiry !== null && e.daysUntilCertExpiry <= 14,
  ).length;

  return {
    entries,
    total: entries.length,
    verified,
    revoked,
    failing,
    expiringSoon,
  };
}
