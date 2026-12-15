/**
 * Phase 20: Admin domain-health server fns.
 *
 * SECURITY: These functions now enforce authentication at the server function
 * level via requireSupabaseAuth middleware. Additionally, they check the
 * admin email whitelist as defense-in-depth.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { getDomainHealthSummary, type DomainHealthSummary } from "./domain-health.server";
import { recheckVerifiedDomains, type RecheckOutcome } from "./domain-health.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Admin email whitelist — only these emails can access admin domain health functions.
 * Defense-in-depth: even if has_role() returns true incorrectly, the email
 * must also be in this whitelist.
 */
const ADMIN_EMAIL_WHITELIST = new Set(["admin@qubickle.com", "devrahmanbd@gmail.com"]);

async function assertAdminEmail(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data: userData } = await context.supabase.auth.getUser();
  const userEmail = userData?.user?.email?.toLowerCase();

  if (!userEmail || !ADMIN_EMAIL_WHITELIST.has(userEmail)) {
    console.error(
      `[SECURITY] Non-whitelisted user attempted admin domain-health access. userId=${context.userId} email=${userEmail ?? "unknown"}`,
    );
    throw new Error("Forbidden — not in admin whitelist");
  }
}

export const getAdminDomainHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }): Promise<DomainHealthSummary> => {
    await assertAdminEmail(context);
    return getDomainHealthSummary();
  });

export const triggerAdminDomainRecheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }): Promise<RecheckOutcome> => {
    await assertAdminEmail(context);
    return recheckVerifiedDomains();
  });
