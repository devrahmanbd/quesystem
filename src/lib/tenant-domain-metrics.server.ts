// Drift + status metrics for the TLS edge and Tenant Domains dashboards (§8).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { setMembers } from "@/lib/adapters/cache";

export type DomainMetrics = {
  byStatus: Record<string, number>;
  byCertStatus: Record<string, number>;
  verifiedCount: number;
  allowListSize: number | null;
  drift: number | null;
  certExpiringSoon: number;
};

export async function collectDomainMetrics(): Promise<DomainMetrics> {
  const { data } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("hostname,status,cert_status,cert_renews_at")
    .limit(5000);
  const rows = (data ?? []) as unknown as {
    hostname: string;
    status: string;
    cert_status: string | null;
    cert_renews_at: string | null;
  }[];

  const byStatus: Record<string, number> = {};
  const byCertStatus: Record<string, number> = {};
  let certExpiringSoon = 0;
  const soon = Date.now() + 7 * 24 * 3600 * 1000;
  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    const cs = r.cert_status ?? "none";
    byCertStatus[cs] = (byCertStatus[cs] ?? 0) + 1;
    if (r.cert_renews_at && new Date(r.cert_renews_at).getTime() < soon) certExpiringSoon += 1;
  }

  const wanted = new Set(
    rows
      .filter((r) => r.status === "verified" || r.status === "active")
      .map((r) => r.hostname.toLowerCase()),
  );
  const verifiedCount = wanted.size;
  const key = process.env.EDGE_ALLOWED_DOMAINS_KEY ?? "tls:allowed_domains";
  const members = await setMembers(key);
  // Symmetric difference, not |a| - |b|: an equal-sized swap (one host dropped,
  // another added) has the same cardinality but is real, dangerous drift.
  let drift: number | null = null;
  if (members) {
    const have = new Set(members.map((m) => m.toLowerCase()));
    const missing = [...wanted].filter((h) => !have.has(h)).length;
    const extra = [...have].filter((h) => !wanted.has(h)).length;
    drift = missing + extra;
  }
  return {
    byStatus,
    byCertStatus,
    verifiedCount,
    allowListSize: members ? members.length : null,
    drift,
    certExpiringSoon,
  };
}

/** Prometheus exposition lines for the metrics endpoint. */
export async function domainMetricsPrometheus(): Promise<string> {
  const m = await collectDomainMetrics();
  const lines: string[] = [
    "# HELP que_tenant_domains Tenant domains by status",
    "# TYPE que_tenant_domains gauge",
  ];
  for (const [k, v] of Object.entries(m.byStatus)) {
    lines.push(`que_tenant_domains{status="${k}"} ${v}`);
  }
  lines.push("# HELP que_tenant_domain_certs Tenant domains by cert status");
  lines.push("# TYPE que_tenant_domain_certs gauge");
  for (const [k, v] of Object.entries(m.byCertStatus)) {
    lines.push(`que_tenant_domain_certs{cert_status="${k}"} ${v}`);
  }
  lines.push("# HELP que_tls_allowlist_size Hostnames in the edge allow-list");
  lines.push("# TYPE que_tls_allowlist_size gauge");
  lines.push(`que_tls_allowlist_size ${m.allowListSize ?? -1}`);
  lines.push("# HELP que_tls_allowlist_drift |allow-list| vs verified domains");
  lines.push("# TYPE que_tls_allowlist_drift gauge");
  lines.push(`que_tls_allowlist_drift ${m.drift ?? -1}`);
  lines.push("# HELP que_tls_cert_expiring_soon Certs renewing within 7 days");
  lines.push("# TYPE que_tls_cert_expiring_soon gauge");
  lines.push(`que_tls_cert_expiring_soon ${m.certExpiringSoon}`);
  return lines.join("\n");
}
