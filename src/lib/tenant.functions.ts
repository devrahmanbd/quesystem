import { createServerFn } from "@tanstack/react-start";
import { getRequestHost } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

const PLATFORM_HOSTS = [
  "localhost",
  ".lovable.app",
  ".lovableproject.com",
  ".vercel.app",
];

/**
 * Resolve the incoming request host to a tenant.
 *
 *  - `custom_domain` exact match  → { slug, source: "domain" }
 *  - `<slug>.<WILDCARD_BASE_DOMAIN>` → { slug, source: "subdomain" }
 *  - parent matches but slug unknown → { slug: null, source: "wildcard-unknown" }
 *  - platform host → null (render normal landing page)
 */
export const resolveTenantByRequestHost = createServerFn({ method: "GET" }).handler(async () => {
  let host = "";
  try { host = getRequestHost(); } catch { return null; }
  const bare = host.toLowerCase().split(":")[0];
  if (!bare) return null;

  if (PLATFORM_HOSTS.some((p) => p.startsWith(".") ? bare.endsWith(p) : bare === p)) {
    return null;
  }

  const sb = publicClient();

  // 1. Custom domain (exact match, www-insensitive)
  const lookupHost = bare.replace(/^www\./, "");
  const { data: byDomain } = await sb
    .from("companies")
    .select("slug")
    .eq("is_published", true)
    .eq("custom_domain_status", "verified")
    .ilike("custom_domain", lookupHost)
    .maybeSingle();
  if (byDomain?.slug) return { slug: byDomain.slug, source: "domain" as const };

  // 2. Wildcard subdomain — only when the parent matches WILDCARD_BASE_DOMAIN.
  const wildcardBase = (process.env.WILDCARD_BASE_DOMAIN ?? "").toLowerCase().trim();
  if (wildcardBase && bare.endsWith(`.${wildcardBase}`) && bare !== wildcardBase) {
    const sub = bare.slice(0, -1 * (wildcardBase.length + 1));
    if (sub && sub !== "www") {
      const { data: bySub } = await sb
        .from("companies")
        .select("slug")
        .eq("is_published", true)
        .eq("slug", sub)
        .maybeSingle();
      if (bySub?.slug) return { slug: bySub.slug, source: "subdomain" as const };
      return { slug: null, source: "wildcard-unknown" as const, attemptedSlug: sub };
    }
  }

  // 3. Legacy heuristic: any 3+ level host whose first label is a known slug.
  const parts = bare.split(".");
  if (parts.length >= 3 && parts[0] !== "www") {
    const { data: bySub } = await sb
      .from("companies")
      .select("slug")
      .eq("is_published", true)
      .eq("slug", parts[0])
      .maybeSingle();
    if (bySub?.slug) return { slug: bySub.slug, source: "subdomain" as const };
  }
  return null;
});
