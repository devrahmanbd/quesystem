import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";

export const getSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const sb = createPublicClient();
    const { data } = await sb.rpc("get_gtm_id");
    return { gtmId: (data as string | null) ?? null };
  } catch {
    return { gtmId: null };
  }
});
