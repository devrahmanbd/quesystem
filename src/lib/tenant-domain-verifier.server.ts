/**
 * Tenant custom-domain verifier (server-only).
 *
 * - Resolves DNS via DNS-over-HTTPS (Cloudflare 1.1.1.1) so it runs in
 *   both Node and Cloudflare Workers with no `dns` module.
 * - Flips `tenant_domains.status` between `pending` / `verifying` /
 *   `verified` / `failed` based on the row's `verification_method`.
 * - Mirrors verified hostnames into the OpenResty edge allow-list
 *   (`tls:allowed_domains`) via an Upstash-compatible REST Redis, when
 *   `REDIS_REST_URL` + `REDIS_REST_TOKEN` are configured. Missing Redis
 *   config is a no-op (logged) so local/dev works without it.
 *
 * SERVER ONLY — the `.server.ts` extension keeps this out of the client
 * bundle even though it's imported by server fns and cron routes.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const DOH_URL = "https://cloudflare-dns.com/dns-query";
const A_TARGET = process.env.TENANT_DOMAIN_A_TARGET ?? "185.158.133.1";
const CNAME_TARGET = process.env.TENANT_DOMAIN_CNAME_TARGET ?? "";
const REDIS_KEY = process.env.EDGE_ALLOWED_DOMAINS_KEY ?? "tls:allowed_domains";
const MAX_ATTEMPTS = 30;

type DnsAnswer = { name: string; type: number; data: string };
type DnsResponse = { Status: number; Answer?: DnsAnswer[] };

async function dohQuery(name: string, type: "TXT" | "A" | "CNAME"): Promise<string[]> {
  const url = `${DOH_URL}?name=${encodeURIComponent(name)}&type=${type}`;
  const res = await fetch(url, { headers: { accept: "application/dns-json" } });
  if (!res.ok) return [];
  const body = (await res.json()) as DnsResponse;
  if (body.Status !== 0 || !body.Answer) return [];
  return body.Answer.filter((a) =>
    type === "TXT" ? a.type === 16 : type === "A" ? a.type === 1 : a.type === 5,
  ).map((a) => (type === "TXT" ? a.data.replace(/^"|"$/g, "").replace(/""/g, "") : a.data));
}

async function redisCmd(cmd: (string | number)[]): Promise<unknown> {
  const url = process.env.REDIS_REST_URL;
  const token = process.env.REDIS_REST_TOKEN;
  if (!url) {
    console.log("[tenant-domain] Redis not configured; skipping allow-list sync");
    return null;
  }
  // Webdis (native, no Docker): GET {url}/SADD/key/member, optional HTTP basic auth.
  if ((process.env.REDIS_REST_FLAVOR ?? "").toLowerCase() === "webdis") {
    const path = cmd.map((p) => encodeURIComponent(String(p))).join("/");
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Basic ${btoa(token)}`; // token = "user:password"
    const res = await fetch(`${url.replace(/\/$/, "")}/${path}`, { headers });
    if (!res.ok) throw new Error(`redis ${cmd[0]} failed: ${res.status}`);
    return res.json();
  }
  if (!token) {
    console.log("[tenant-domain] Redis token missing; skipping allow-list sync");
    return null;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!res.ok) throw new Error(`redis ${cmd[0]} failed: ${res.status}`);
  return res.json();
}

export async function allowDomain(hostname: string) {
  await redisCmd(["SADD", REDIS_KEY, hostname.toLowerCase()]);
}
export async function disallowDomain(hostname: string) {
  await redisCmd(["SREM", REDIS_KEY, hostname.toLowerCase()]);
}

/** Current allow-list contents, or null when Redis is unconfigured. */
export async function listAllowedDomains(): Promise<string[] | null> {
  const raw: unknown = await redisCmd(["SMEMBERS", REDIS_KEY]);
  if (raw == null) return null;
  const obj = raw as { result?: unknown; SMEMBERS?: unknown } | unknown[];
  const arr = Array.isArray(obj) ? obj : (obj.result ?? obj.SMEMBERS ?? []);
  return Array.isArray(arr) ? arr.map((m: unknown) => String(m).toLowerCase()) : [];
}

// --- SSRF guard -------------------------------------------------------------
// The http-01 style probe fetches an attacker-supplied hostname from our
// server. Resolve it first and refuse private / loopback / link-local space so
// a tenant cannot point a domain at 127.0.0.1 or 169.254.169.254 and use the
// verifier as an internal HTTP client.
function isPrivateIPv4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    a >= 224
  );
}

async function resolvesToPublicIp(host: string): Promise<boolean> {
  const a = await dohQuery(host, "A");
  if (a.length === 0) return false;
  return a.every((ip) => !isPrivateIPv4(ip));
}

export type VerifyResult = {
  id: string;
  hostname: string;
  status: "verified" | "failed" | "verifying" | "pending";
  reason?: string;
};

type Row = {
  id: string;
  hostname: string;
  verification_method: "txt" | "http" | "cname";
  verification_token: string;
  check_attempts: number;
  status: string;
};

async function checkRow(row: Row): Promise<VerifyResult> {
  const host = row.hostname.toLowerCase();
  try {
    if (row.verification_method === "txt") {
      const txt = await dohQuery(`_que-verify.${host}`, "TXT");
      const ok = txt.some((v) => v.trim() === row.verification_token.trim());
      if (!ok) return { id: row.id, hostname: host, status: "failed", reason: "TXT not found" };
      // also confirm apex A record so the edge will actually receive traffic
      const a = await dohQuery(host, "A");
      if (!a.includes(A_TARGET))
        return { id: row.id, hostname: host, status: "failed", reason: `A != ${A_TARGET}` };
      return { id: row.id, hostname: host, status: "verified" };
    }
    if (row.verification_method === "cname") {
      const target = CNAME_TARGET || row.verification_token;
      const cname = await dohQuery(host, "CNAME");
      const ok = cname.some((c) => c.replace(/\.$/, "").toLowerCase() === target.toLowerCase());
      return ok
        ? { id: row.id, hostname: host, status: "verified" }
        : { id: row.id, hostname: host, status: "failed", reason: `CNAME != ${target}` };
    }
    // http-01 style probe on port 80 (edge proxies it back to the app)
    if (!(await resolvesToPublicIp(host))) {
      return {
        id: row.id,
        hostname: host,
        status: "failed",
        reason: "hostname does not resolve to a public address",
      };
    }
    const res = await fetch(
      `http://${host}/.well-known/que-verify/${encodeURIComponent(row.verification_token)}`,
      {
        redirect: "manual",
      },
    ).catch(() => null);
    const body = res ? (await res.text().catch(() => "")).slice(0, 512) : "";
    return body.trim() === row.verification_token
      ? { id: row.id, hostname: host, status: "verified" }
      : { id: row.id, hostname: host, status: "failed", reason: "HTTP probe mismatch" };
  } catch (err) {
    return { id: row.id, hostname: host, status: "failed", reason: (err as Error).message };
  }
}

async function persist(result: VerifyResult, attempts: number) {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    last_checked_at: now,
    check_attempts: attempts + 1,
    updated_at: now,
  };
  if (result.status === "verified") {
    patch.status = "verified";
    try {
      await allowDomain(result.hostname);
    } catch (e) {
      console.error("[tenant-domain] allowDomain failed", e);
    }
  } else if (attempts + 1 >= MAX_ATTEMPTS) {
    patch.status = "failed";
    try {
      await disallowDomain(result.hostname);
    } catch {
      /* ignore */
    }
  } else {
    patch.status = "verifying";
  }
  await supabaseAdmin
    .from("tenant_domains" as never)
    .update(patch as never)
    .eq("id" as never, result.id);
}

/** Verify one domain by id (used by the request-verification server fn). */
export async function verifyTenantDomainById(id: string): Promise<VerifyResult> {
  const { data, error } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("id,hostname,verification_method,verification_token,check_attempts,status")
    .eq("id" as never, id)
    .single();
  if (error || !data) throw new Error(error?.message ?? "domain not found");
  const row = data as unknown as Row;
  const result = await checkRow(row);
  await persist(result, row.check_attempts);
  return result;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Cron entry point — verify every non-verified domain, reconcile Redis. */
export async function verifyPendingTenantDomains(): Promise<VerifyResult[]> {
  const { data, error } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("id,hostname,verification_method,verification_token,check_attempts,status")
    .in("status" as never, ["pending", "verifying"])
    .lt("check_attempts" as never, MAX_ATTEMPTS)
    .order("last_checked_at" as never, { ascending: true, nullsFirst: true })
    .limit(100);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Row[];
  // DNS lookups are I/O bound; serial execution blew the cron time budget at
  // 100 rows. Bounded fan-out keeps wall time ~ (rows / 8) * lookup latency.
  const results = await mapWithConcurrency(rows, 8, async (row) => {
    const result = await checkRow(row);
    await persist(result, row.check_attempts);
    return result;
  });

  await reconcileAllowList();
  return results;
}

/**
 * Reconcile Postgres (source of truth) against the edge allow-list.
 * Diff-based, not blind re-SADD: it adds what's missing AND removes hostnames
 * that were deleted or un-verified, which the previous version never did —
 * stale entries kept renewing certs for domains no longer owned by anyone.
 */
export async function reconcileAllowList(): Promise<{
  added: number;
  removed: number;
  missing: string[];
  extra: string[];
  drift: number;
} | null> {
  const { data: verified } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("hostname")
    .in("status" as never, ["verified", "active"]);
  const want = new Set(
    ((verified ?? []) as unknown as { hostname: string }[]).map((r) => r.hostname.toLowerCase()),
  );

  const current = await listAllowedDomains();
  if (current === null) return null; // Redis unconfigured — nothing to reconcile
  const have = new Set(current);

  const missing = [...want].filter((h) => !have.has(h));
  const extra = [...have].filter((h) => !want.has(h));

  for (const h of missing) {
    try {
      await allowDomain(h);
    } catch (e) {
      console.error("[tenant-domain] SADD failed", h, (e as Error).message);
    }
  }
  for (const h of extra) {
    try {
      await disallowDomain(h);
    } catch (e) {
      console.error("[tenant-domain] SREM failed", h, (e as Error).message);
    }
  }
  return {
    added: missing.length,
    removed: extra.length,
    missing,
    extra,
    drift: missing.length + extra.length,
  };
}
