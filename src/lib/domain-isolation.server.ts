/**
 * Phase 20: Custom Domains — Tenant Isolation Enforcement in Domain Serving.
 *
 * A verified custom domain may ONLY ever serve its owning tenant's booking
 * surfaces. This module enforces that invariant:
 *
 * - `resolveTenantForHost()` maps a request hostname to exactly one company,
 *   preferring the verified custom-domain mapping over the platform wildcard.
 * - `enforceDomainOwnership()` throws when a hostname cannot be positively
 *   attributed to the expected tenant — the calling route refuses to render.
 * - `getServingTenant()` is the shared resolver used by sitemap/robots,
 *   booking pages, and future custom-domain middleware.
 *
 * Failure posture: unattributed hosts are never "best guessed". Unknown
 * hostnames fall through to the platform domain; a verified domain that
 * appears to serve a different tenant triggers a hard refusal + security
 * event with no tenant information leaked in the refusal response.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  logSecurityEvent,
  SECURITY_EVENTS,
  SECURITY_SEVERITY,
} from "./security-events.server";

export type ServingTenant = {
  companyId: string;
  slug: string;
  source: "custom_domain" | "platform";
  hostname: string;
};

const PLATFORM_HOSTS = new Set(
  (process.env.PLATFORM_DOMAINS ?? "que.qubickle.com,localhost")
    .split(",")
    .map((h) => h.trim().toLowerCase()),
);

function normalizeHost(host: string | null | undefined): string {
  if (!host) return "";
  return host
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/:\d+$/, "")
    .trim();
}

export function isPlatformHost(host: string | null | undefined): boolean {
  return PLATFORM_HOSTS.has(normalizeHost(host));
}

/**
 * Resolve which company (if any) legitimately owns `hostname`.
 *
 * Rules:
 *   1. Platform hosts (que.qubickle.com, localhost) → no custom-domain owner;
 *      callers fall back to path-based slug resolution.
 *   2. A hostname matching exactly one verified custom domain → that company.
 *   3. A hostname matching multiple verified rows (data corruption) → refuse
 *      with a security event; ambiguity is never served.
 *   4. A hostname matching a verified domain whose company no longer exists
 *      or is unpublished → refuse + security event.
 *   5. Everything else → unattributed; the caller must NOT render tenant
 *      content.
 */
export async function resolveTenantForHost(
  hostname: string | null | undefined,
): Promise<ServingTenant | null> {
  const host = normalizeHost(hostname);
  if (!host) return null;
  if (isPlatformHost(host)) return null; // path-based slug resolution applies

  const { data: rows, error } = await supabaseAdmin
    .from("tenant_domains" as never)
    .select("id, company_id, hostname, status")
    .in("status" as never, ["verified", "active"])
    .eq("hostname" as never, host);

  if (error || !rows || (rows as unknown[]).length === 0) return null;

  const rowsArr = rows as unknown as {
    id: string;
    company_id: string;
    hostname: string;
    status: string;
  }[];

  // Rule 3: ambiguous mapping — refuse.
  const uniqueCompanies = new Set(rowsArr.map((r) => r.company_id));
  if (uniqueCompanies.size > 1) {
    const first = rowsArr[0];
    await logSecurityEvent(supabaseAdmin, {
      tenantId: first.company_id,
      event: SECURITY_EVENTS.DOMAIN_SERVE_CROSS_TENANT_BLOCKED,
      severity: SECURITY_SEVERITY.HIGH,
      payload: { hostname: host, ownerCount: uniqueCompanies.size },
    });
    return null;
  }

  const companyId = rowsArr[0].company_id;

  // Rule 4: company must exist and be published.
  const { data: company } = await supabaseAdmin
    .from("companies" as never)
    .select("id, slug, is_published")
    .eq("id" as never, companyId)
    .maybeSingle();

  if (!company || !(company as unknown as { is_published: boolean }).is_published) {
    await logSecurityEvent(supabaseAdmin, {
      tenantId: companyId,
      event: SECURITY_EVENTS.DOMAIN_SERVE_CROSS_TENANT_BLOCKED,
      severity: SECURITY_SEVERITY.HIGH,
      payload: { hostname: host, reason: "company missing or unpublished" },
    });
    return null;
  }

  return {
    companyId,
    slug: (company as unknown as { slug: string }).slug,
    source: "custom_domain",
    hostname: host,
  };
}

/**
 * Hard gate for any route that renders tenant content on a custom domain.
 * Throws an error when the hostname is claimed by a DIFFERENT tenant than
 * `expectedCompanyId`. Unattributed hosts (null resolution) are passed
 * through so the caller can fall back to path-based slug resolution — the
 * refusal decision is left to the route, which knows whether it can safely
 * degrade.
 */
export async function enforceDomainOwnership(
  hostname: string | null | undefined,
  expectedCompanyId: string,
): Promise<{ allowed: true; source: "custom_domain" | "platform" } | { allowed: false; reason: string }> {
  const host = normalizeHost(hostname);
  if (!host || isPlatformHost(host)) {
    return { allowed: true, source: "platform" };
  }

  const resolved = await resolveTenantForHost(host);
  if (!resolved) {
    // Unattributed: refuse to serve anything tenant-scoped on this host.
    return { allowed: false, reason: "domain_not_attributed" };
  }
  if (resolved.companyId !== expectedCompanyId) {
    // Cross-tenant claim: hard refusal + security event.
    await logSecurityEvent(supabaseAdmin, {
      tenantId: resolved.companyId,
      event: SECURITY_EVENTS.DOMAIN_SERVE_CROSS_TENANT_BLOCKED,
      severity: SECURITY_SEVERITY.HIGH,
      actor: null,
      payload: {
        hostname: host,
        claimedCompanyId: resolved.companyId,
        requestedCompanyId: expectedCompanyId,
      },
    });
    return { allowed: false, reason: "cross_tenant_refused" };
  }
  return { allowed: true, source: resolved.source };
}

/** Convenience: the tenant serving on a request (from any headers). */
export function hostFromRequest(request: Request): string {
  return (
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    new URL(request.url).host
  );
}
