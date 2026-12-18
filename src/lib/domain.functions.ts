import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyAccess } from "./company-access";
import { promises as dns } from "node:dns";
import crypto from "node:crypto";

const HostInput = z.object({
  companyId: z.string().uuid(),
  domain: z
    .string()
    .min(3)
    .max(253)
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "invalid host"),
});

async function logAudit(
  ctx: { supabase: unknown; userId: string },
  companyId: string,
  action: string,
  domain: string | null,
  outcome: string,
  details: Record<string, unknown> = {},
) {
  try {
    const sb = ctx.supabase as { from: (t: string) => { insert: (r: unknown) => unknown } };
    await sb.from("domain_audit_log").insert({
      company_id: companyId,
      actor_id: ctx.userId,
      action,
      domain,
      outcome,
      details,
    });
  } catch {
    /* audit best-effort */
  }
}

export const requestCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => HostInput.parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const token = `que-verify=${crypto.randomBytes(18).toString("base64url")}`;
    const domain = data.domain.toLowerCase().replace(/^www\./, "");
    // custom_domain_verify_token is revoked from the Data API roles
    // (20261218160000); write it through the service client only after
    // the company-access check above.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("companies")
      .update({
        custom_domain: domain,
        custom_domain_verify_token: token,
        custom_domain_verified_at: null,
        custom_domain_status: "pending",
        custom_domain_last_checked_at: null,
        custom_domain_check_attempts: 0,
      })
      .eq("id", data.companyId);
    if (error) throw new Error(error.message);
    await logAudit(context, data.companyId, "domain.requested", domain, "pending", {});
    return {
      domain,
      txtRecord: { name: `_lovable.${domain}`, value: token },
      aRecord: { name: "@", value: "185.158.133.1" },
      cnameRecord: { name: "www", value: `${domain}` },
    };
  });

async function probeDomain(domain: string, token: string) {
  const result: { txt: string[]; a: string[]; cname: string[]; matched: boolean } = {
    txt: [],
    a: [],
    cname: [],
    matched: false,
  };
  try {
    const txt = await dns.resolveTxt(`_lovable.${domain}`);
    result.txt = txt.flat();
  } catch {
    /* ignore */
  }
  try {
    result.a = await dns.resolve4(domain);
  } catch {
    /* ignore */
  }
  try {
    result.cname = await dns.resolveCname(`www.${domain}`);
  } catch {
    /* ignore */
  }
  result.matched = result.txt.some((r) => r.trim() === token);
  return result;
}

export const verifyCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: company, error } = await supabaseAdmin
      .from("companies")
      .select("id, custom_domain, custom_domain_verify_token, custom_domain_check_attempts")
      .eq("id", data.companyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!company?.custom_domain || !company.custom_domain_verify_token) {
      throw new Error("Domain not requested yet");
    }
    const probe = await probeDomain(company.custom_domain, company.custom_domain_verify_token);
    const status = probe.matched ? "verified" : "failed";
    await supabaseAdmin
      .from("companies")
      .update({
        custom_domain_status: status,
        custom_domain_verified_at: probe.matched ? new Date().toISOString() : null,
        custom_domain_last_checked_at: new Date().toISOString(),
        custom_domain_check_attempts: (company.custom_domain_check_attempts ?? 0) + 1,
      })
      .eq("id", company.id);
    await logAudit(context, company.id, "domain.verified", company.custom_domain, status, {
      probe,
    });
    return { verified: probe.matched, expected: company.custom_domain_verify_token, probe };
  });

export const getCustomDomainStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("companies")
      .select(
        "custom_domain, custom_domain_status, custom_domain_verified_at, custom_domain_verify_token, custom_domain_last_checked_at, custom_domain_check_attempts",
      )
      .eq("id", data.companyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });

export const listDomainAuditLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({ companyId: z.string().uuid(), limit: z.number().int().min(1).max(200).optional() })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await context.supabase
      .from("domain_audit_log")
      .select("id, actor_id, action, domain, outcome, details, created_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Internal helper for the cron route — caller must hold service role. */
export async function recheckPendingDomainsWithAdmin(maxAttempts = 30) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: rows } = await supabaseAdmin
    .from("companies")
    .select("id, custom_domain, custom_domain_verify_token, custom_domain_check_attempts")
    .eq("custom_domain_status", "pending")
    .lt("custom_domain_check_attempts", maxAttempts)
    .not("custom_domain", "is", null)
    .limit(50);
  const checked: Array<{ id: string; domain: string; verified: boolean }> = [];
  for (const row of rows ?? []) {
    if (!row.custom_domain || !row.custom_domain_verify_token) continue;
    const probe = await probeDomain(row.custom_domain, row.custom_domain_verify_token);
    const status = probe.matched ? "verified" : "pending";
    await supabaseAdmin
      .from("companies")
      .update({
        custom_domain_status: status,
        custom_domain_verified_at: probe.matched ? new Date().toISOString() : null,
        custom_domain_last_checked_at: new Date().toISOString(),
        custom_domain_check_attempts: (row.custom_domain_check_attempts ?? 0) + 1,
      })
      .eq("id", row.id);
    await supabaseAdmin.from("domain_audit_log").insert({
      company_id: row.id,
      action: "domain.recheck",
      domain: row.custom_domain,
      outcome: status,
      details: { probe, source: "cron" },
    });
    checked.push({ id: row.id, domain: row.custom_domain, verified: probe.matched });
  }
  return checked;
}

/**
 * Step 192: Custom domain route preparation and content-resolution parity.
 *
 * Full domain lifecycle claims (automated DNS provisioning, wildcard SSL issuance at scale)
 * remain explicitly gated at C2 per ROADMAP.md and TODO.md step 192.
 */
export const DOMAIN_LIFECYCLE_GATE = "C2" as const;

export interface DomainRouteResolution {
  matched: boolean;
  companyId: string | null;
  companySlug: string | null;
  domain: string | null;
  isCustomDomain: boolean;
  targetType: "home" | "page" | "blog_index" | "blog_post" | "book";
  internalTenantPath: string; // The corresponding /u/:slug/... path
  canonicalUrl: string; // The canonical URL on the custom domain (or platform apex)
  pageSlug?: string;
  postSlug?: string;
}

export function parseCustomDomainPath(pathname: string): {
  targetType: "home" | "page" | "blog_index" | "blog_post" | "book";
  pageSlug?: string;
  postSlug?: string;
} {
  const clean = pathname.replace(/^\/+|\/+$/g, "");
  if (!clean) {
    return { targetType: "home" };
  }
  if (clean === "book") {
    return { targetType: "book" };
  }
  if (clean === "blog" || clean === "posts") {
    return { targetType: "blog_index" };
  }
  if (clean.startsWith("blog/")) {
    const postSlug = clean.slice(5);
    return { targetType: "blog_post", postSlug };
  }
  return { targetType: "page", pageSlug: clean };
}

export async function resolveCustomDomainRouteConfig(
  host: string | null | undefined,
  pathname: string,
): Promise<DomainRouteResolution | null> {
  if (!host) return null;
  const bareHost = host
    .toLowerCase()
    .split(":")[0]
    .replace(/^www\./, "");
  const { resolveCompanyByDomain } = await import("@/lib/public-tenant.server");
  const company = await resolveCompanyByDomain(host);

  if (!company) {
    return null;
  }

  const parsed = parseCustomDomainPath(pathname);
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const normalizedPath = cleanPath === "/" ? "" : cleanPath.replace(/\/+$/, "");

  let internalTenantPath = `/u/${company.slug}`;
  if (parsed.targetType === "book") {
    internalTenantPath = `/u/${company.slug}/book`;
  } else if (parsed.targetType === "blog_index") {
    internalTenantPath = `/u/${company.slug}/blog`;
  } else if (parsed.targetType === "blog_post" && parsed.postSlug) {
    internalTenantPath = `/u/${company.slug}/blog/${parsed.postSlug}`;
  } else if (parsed.targetType === "page" && parsed.pageSlug) {
    internalTenantPath = `/u/${company.slug}/${parsed.pageSlug}`;
  }

  const baseOrigin = company.isCustomDomain
    ? `https://${bareHost}`
    : `https://${company.slug}.${process.env.PLATFORM_APEX ?? "qubickle.com"}`;

  const canonicalUrl = `${baseOrigin}${normalizedPath || "/"}`;

  return {
    matched: true,
    companyId: company.id,
    companySlug: company.slug,
    domain: bareHost,
    isCustomDomain: company.isCustomDomain,
    targetType: parsed.targetType,
    internalTenantPath,
    canonicalUrl,
    pageSlug: parsed.pageSlug,
    postSlug: parsed.postSlug,
  };
}
