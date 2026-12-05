import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { rateLimit } from "@/lib/rate-limit.server";
import { getRequestHeader } from "@tanstack/react-start/server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "@/lib/security-events.server";

// Hostname: RFC 1123, no protocol, no path, no wildcard.
const hostnameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(253)
  .regex(/^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/, "invalid hostname");

const addInput = z.object({
  companyId: z.string().uuid(),
  hostname: hostnameSchema,
  method: z.enum(["txt", "http", "cname"]).default("txt"),
});

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Add (or return the existing) tenant domain in `pending` state. */
export const addTenantDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) => addInput.parse(raw))
  .handler(async ({ data, context }) => {
    // Phase 20: Rate-limit domain requests (AUTHENTICATED tier, 5 per hour per IP)
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for") ??
      getRequestHeader("x-real-ip") ??
      "unknown";
    const rl = await rateLimit({
      bucket: "domain.request",
      key: ip,
      limit: 5,
      windowSec: 3600,
      tier: "AUTHENTICATED",
      tenantId: data.companyId,
    });
    if (!rl.ok) {
      const { supabaseAdmin: sbAdmin } = await import("@/integrations/supabase/client.server");
      await logSecurityEvent(sbAdmin, {
        tenantId: data.companyId,
        event: SECURITY_EVENTS.DOMAIN_REQUEST_RATE_LIMITED,
        severity: SECURITY_SEVERITY.WARNING,
        payload: { ip, hostname: data.hostname },
      });
      throw new Error("Too many domain requests. Please try again later.");
    }
    const { supabase } = context;
    const { assertCanAddDomain, recordDomainAddonCharge } =
      await import("@/lib/tenant-domain-billing.server");
    const quota = await assertCanAddDomain(supabase, data.companyId);
    const { data: row, error } = await supabase
      .from("tenant_domains" as never)
      .insert({
        company_id: data.companyId,
        hostname: data.hostname,
        verification_method: data.method,
        verification_token: `que-verify=${randomToken()}`,
        status: "pending",
      } as never)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    await recordDomainAddonCharge(supabase, data.companyId, data.hostname, quota);
    return row;
  });

const listInput = z.object({ companyId: z.string().uuid() });

export const listTenantDomains = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) => listInput.parse(raw))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("tenant_domains" as never)
      .select("*")
      .eq("company_id" as never, data.companyId)
      .order("created_at" as never, { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const removeInput = z.object({ id: z.string().uuid() });

export const removeTenantDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) => removeInput.parse(raw))
  .handler(async ({ data, context }) => {
    const { data: existing } = await context.supabase
      .from("tenant_domains" as never)
      .select("company_id,hostname")
      .eq("id" as never, data.id)
      .maybeSingle();
    const { error } = await context.supabase
      .from("tenant_domains" as never)
      .delete()
      .eq("id" as never, data.id);
    if (error) throw new Error(error.message);
    if (existing) {
      // Pull the hostname out of the edge allow-list immediately, otherwise a
      // deleted domain keeps a valid cert and keeps renewing at the edge.
      try {
        const { disallowDomain } = await import("@/lib/tenant-domain-verifier.server");
        await disallowDomain((existing as any).hostname);
      } catch (e) {
        console.error("[tenant-domain] disallowDomain on delete failed", e);
      }
      const { recordDomainAddonCredit } = await import("@/lib/tenant-domain-billing.server");
      await recordDomainAddonCredit(
        context.supabase,
        (existing as any).company_id,
        (existing as any).hostname,
      );
    }
    return { ok: true };
  });

const quotaInput = z.object({ companyId: z.string().uuid() });

/** Plan allowance for the domains UI (used / included / add-on price). */
export const getTenantDomainQuota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) => quotaInput.parse(raw))
  .handler(async ({ data, context }) => {
    const { getDomainQuota } = await import("@/lib/tenant-domain-billing.server");
    return getDomainQuota(context.supabase, data.companyId);
  });

const verifyInput = z.object({ id: z.string().uuid() });

/**
 * Kick off DNS verification for a domain. Real DNS resolution runs in a
 * background verifier worker (M5.2). This RPC transitions the row into
 * `verifying` and bumps the attempt counter — the worker owns the actual
 * lookup + Redis allow-list sync (`tls:allowed_domains`).
 */
export const requestTenantDomainVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) => verifyInput.parse(raw))
  .handler(async ({ data, context }) => {
    // Authorize: caller must own/belong to the company that owns this row.
    const { data: row, error } = await context.supabase
      .from("tenant_domains" as never)
      .select("id,company_id,hostname,status")
      .eq("id" as never, data.id)
      .single();
    if (error || !row) throw new Error(error?.message ?? "not found");
    // RLS already scoped the select; if we got a row, the caller is allowed.
    const { verifyTenantDomainById } = await import("@/lib/tenant-domain-verifier.server");
    const result = await verifyTenantDomainById(data.id);
    return result;
  });
