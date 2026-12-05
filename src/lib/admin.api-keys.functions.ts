/**
 * Phase 21: Admin API Keys Server Functions.
 *
 * Used by the /account/developers dashboard for:
 * - Creating new scoped API keys (returns raw key once)
 * - Revoking keys
 * - Listing keys with usage telemetry
 * - Getting usage stats
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { createApiKey, revokeApiKey, listApiKeys, getApiKeyUsage } from "./api-keys.server";
import { requireCompanyAccess } from "./company-access";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const createKey = createServerFn()
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (data: { companyId: string; name: string; scopes: string[]; environment: "live" | "test" }) =>
      data,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await requireCompanyAccess(supabaseAdmin, userId, data.companyId);
    return createApiKey(data);
  });

export const revokeKey = createServerFn()
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { keyId: string; companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await requireCompanyAccess(supabaseAdmin, userId, data.companyId);
    return revokeApiKey(data.keyId, data.companyId);
  });

export const listKeys = createServerFn()
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await requireCompanyAccess(supabaseAdmin, userId, data.companyId);
    return listApiKeys(data.companyId);
  });

export const getUsage = createServerFn()
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await requireCompanyAccess(supabaseAdmin, userId, data.companyId);
    return getApiKeyUsage(data.companyId);
  });
