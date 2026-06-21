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

/**
 * Resolve the incoming request's host to a tenant slug.
 * Returns null when the host is the platform (lovable.app, localhost, …)
 * or no published company matches.
 */
export const resolveTenantByRequestHost = createServerFn({ method: "GET" }).handler(async () => {
  let host = "";
  try { host = getRequestHost(); } catch { return null; }
  const bare = host.toLowerCase().split(":")[0];
  if (!bare) return null;
  if (
    bare === "localhost" ||
    bare.endsWith(".lovable.app") ||
    bare.endsWith(".lovableproject.com") ||
    bare.endsWith(".vercel.app")
  ) return null;

  const sb = publicClient();

  const { data: byDomain } = await sb
    .from("companies")
    .select("slug")
    .eq("is_published", true)
    .ilike("custom_domain", bare)
    .maybeSingle();
  if (byDomain?.slug) return { slug: byDomain.slug, source: "domain" as const };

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
