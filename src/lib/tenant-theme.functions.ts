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

/**
 * Fetch only the per-tenant theming envelope used by the public layout
 * (`/u/$slug/*`). Kept narrow so it's edge-cacheable and cheap on every
 * subroute render — book, account, login, page slugs all share it.
 */
export const getTenantTheme = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ slug: z.string().min(1).max(64) }).parse(input),
  )
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: company } = await sb
      .from("companies")
      .select("id, slug, name, accent_color, secondary_color, font_heading, font_body, custom_css, template_key, logo_url")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    return company ?? null;
  });
