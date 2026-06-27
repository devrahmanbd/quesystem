import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { promises as dns } from "node:dns";
import crypto from "node:crypto";

const HostInput = z.object({
  companyId: z.string().uuid(),
  domain: z.string().min(3).max(253).regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "invalid host"),
});

/**
 * Request custom-domain provisioning for a tenant.
 * - Generates a TXT verification token the user pastes at `_lovable.<domain>`.
 * - Persists `custom_domain`, `custom_domain_verify_token`, `status='pending'`.
 * - Caller must own the company (RLS enforced via context.supabase).
 */
export const requestCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => HostInput.parse(input))
  .handler(async ({ data, context }) => {
    const token = `que-verify=${crypto.randomBytes(18).toString("base64url")}`;
    const domain = data.domain.toLowerCase().replace(/^www\./, "");
    const { error } = await context.supabase
      .from("companies")
      .update({
        custom_domain: domain,
        custom_domain_verify_token: token,
        custom_domain_verified_at: null,
        custom_domain_status: "pending",
      })
      .eq("id", data.companyId);
    if (error) throw new Error(error.message);
    return {
      domain,
      txtRecord: { name: `_lovable.${domain}`, value: token },
      aRecord: { name: "@", value: "185.158.133.1" },
      cnameRecord: { name: "www", value: `${domain}` },
    };
  });

/**
 * Resolve TXT records for `_lovable.<domain>`; if any matches the stored
 * token, flip status to 'verified'. Otherwise 'failed' with reason.
 */
export const verifyCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: company, error } = await context.supabase
      .from("companies")
      .select("id, custom_domain, custom_domain_verify_token")
      .eq("id", data.companyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!company?.custom_domain || !company.custom_domain_verify_token) {
      throw new Error("Domain not requested yet");
    }
    let records: string[] = [];
    try {
      const txt = await dns.resolveTxt(`_lovable.${company.custom_domain}`);
      records = txt.flat();
    } catch {
      records = [];
    }
    const ok = records.some((r) => r.trim() === company.custom_domain_verify_token);
    await context.supabase
      .from("companies")
      .update({
        custom_domain_status: ok ? "verified" : "failed",
        custom_domain_verified_at: ok ? new Date().toISOString() : null,
      })
      .eq("id", company.id);
    return { verified: ok, expected: company.custom_domain_verify_token, found: records };
  });

export const getCustomDomainStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("companies")
      .select("custom_domain, custom_domain_status, custom_domain_verified_at, custom_domain_verify_token")
      .eq("id", data.companyId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row;
  });
