import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

/**
 * Compatibility-only retirement boundary. The former allowlist and analytics
 * functions deliberately perform no database read or write. Consumers must
 * use the governed publication commands in governed-booking-embeds.functions.
 */
const RetiredEmbedInputSchema = z.object({}).passthrough();

function legacyEmbedRetired(): never {
  throw new Error(
    "Legacy booking embed administration is retired. Use governed booking publications.",
  );
}

export const listEmbedAllowlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(RetiredEmbedInputSchema)
  .handler(legacyEmbedRetired);

export const addEmbedOrigin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(RetiredEmbedInputSchema)
  .handler(legacyEmbedRetired);

export const removeEmbedOrigin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(RetiredEmbedInputSchema)
  .handler(legacyEmbedRetired);

export const getEmbedAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(RetiredEmbedInputSchema)
  .handler(legacyEmbedRetired);
