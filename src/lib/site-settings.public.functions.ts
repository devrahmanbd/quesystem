import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const getSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const sb = createClient<Database>(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
    );
    const { data } = await sb.rpc("get_gtm_id");
    return { gtmId: (data as string | null) ?? null };
  } catch {
    return { gtmId: null };
  }
});
