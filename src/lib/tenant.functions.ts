import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

/** Resolve a hostname to a tenant slug. Returns null when not a custom domain. */
export const resolveTenantByHost = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ host: z.string().max(253) }).parse(data))
  .handler(async ({ data }) => {
    const host = data.host.toLowerCase().split(":")[0];
    if (!host) return null;
    const sb = publicClient();

    // 1. Exact custom_domain match.
    const { data: byDomain } = await sb
      .from("companies")
      .select("slug")
      .eq("is_published", true)
      .ilike("custom_domain", host)
      .maybeSingle();
    if (byDomain?.slug) return { slug: byDomain.slug, source: "domain" as const };

    // 2. Subdomain match: {slug}.que.app etc. (skip platform hosts).
    const parts = host.split(".");
    if (parts.length >= 3 && parts[0] !== "www") {
      const candidate = parts[0];
      const { data: bySub } = await sb
        .from("companies")
        .select("slug")
        .eq("is_published", true)
        .eq("slug", candidate)
        .maybeSingle();
      if (bySub?.slug) return { slug: bySub.slug, source: "subdomain" as const };
    }
    return null;
  });
