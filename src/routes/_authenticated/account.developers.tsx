/**
 * Phase 21: API Dashboard — /account/developers
 *
 * Allows company admins/managers to:
 * - Create new scoped API keys (returns raw key once)
 * - Revoke keys
 * - List keys with usage telemetry
 */
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireCompanyAccess } from "@/lib/company-access";
import {
  createApiKey,
  revokeApiKey,
  listApiKeys,
  getApiKeyUsage,
} from "@/lib/api-keys.server";

export const Route = createFileRoute("/_authenticated/account/developers")({
  component: () => null, // Placeholder — real UI below
});

// --- Server Functions ---

const listKeysFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return listApiKeys(data.companyId);
  });

const createKeyFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { companyId: string; name: string; scopes: string[]; environment: "live" | "test" }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return createApiKey(data);
  });

const revokeKeyFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { keyId: string; companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return revokeApiKey(data.keyId, data.companyId);
  });

const getUsageFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return getApiKeyUsage(data.companyId);
  });

// --- Exports for client use ---
export { listKeysFn, createKeyFn, revokeKeyFn, getUsageFn };
