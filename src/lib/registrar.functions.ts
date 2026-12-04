import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

export const registrarStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async () => {
    const { getRegistrar } = await import("@/lib/registrar");
    const r = getRegistrar();
    return { provider: r.name, enabled: r.enabled };
  });

export const searchDomains = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) => z.object({ query: z.string().trim().min(2).max(63) }).parse(raw))
  .handler(async ({ data }) => {
    const { getRegistrar } = await import("@/lib/registrar");
    const r = getRegistrar();
    if (!r.enabled) return [];
    return r.search(data.query);
  });

export const buyDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((raw) =>
    z
      .object({
        companyId: z.string().uuid(),
        domain: z.string().trim().toLowerCase().min(3).max(253),
        years: z.number().int().min(1).max(10).default(1),
      })
      .parse(raw),
  )
  .handler(async ({ data, context }) => {
    const { assertCanAddDomain } = await import("@/lib/tenant-domain-billing.server");
    await assertCanAddDomain(context.supabase, data.companyId);
    const { getRegistrar } = await import("@/lib/registrar");
    const r = getRegistrar();
    if (!r.enabled) throw new Error("No registrar configured");
    const reg = await r.register(data.domain, data.years);
    if (!reg.ok) throw new Error(reg.error ?? "registration failed");
    const target = process.env.TENANT_DOMAIN_A_TARGET ?? "185.158.133.1";
    await r.setRecords(data.domain, [
      { type: "A", name: "@", value: target },
      { type: "CNAME", name: "www", value: process.env.TENANT_DOMAIN_CNAME_TARGET || data.domain },
    ]);
    return { ok: true, domain: data.domain };
  });
