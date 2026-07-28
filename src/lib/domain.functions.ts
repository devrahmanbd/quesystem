import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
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
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => HostInput.parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const token = `que-verify=${crypto.randomBytes(18).toString("base64url")}`;
    const domain = data.domain.toLowerCase().replace(/^www\./, "");
    const { error } = await context.supabase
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
    await logAudit(context, data.companyId, "domain.requested", domain, "pending", { token });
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
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { data: company, error } = await context.supabase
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
    await context.supabase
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
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { data: row, error } = await context.supabase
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
  .middleware([requireSupabaseAuth])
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
