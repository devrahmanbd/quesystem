import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logSecurityEvent, SECURITY_EVENTS } from "./security-events.server";

/**
 * Per-user admin logout (post-beta fix, item 3).
 *
 * A super_admin revokes ALL auth sessions of one other user. The
 * revocation itself is the service_role-only RPC
 * public.revoke_user_auth_sessions (migration
 * 20261207140000), which deletes the target's rows from
 * auth.sessions; the already-proven enforcement (PostgREST
 * pre-request hook + requireActiveSession) then rejects the
 * target's token replays with 403 while other users' sessions
 * keep working. The RPC enforces the super_admin check and the
 * no-self-target rule inside its SECURITY DEFINER boundary; this
 * helper only verifies the call happened and writes the audit row.
 * A failure to verify the revocation throws (fail-closed) instead
 * of reporting success.
 */
export async function revokeUserSessionsAsAdmin(
  adminUserId: string,
  targetUserId: string,
): Promise<number> {
  const { data, error } = await (supabaseAdmin as SupabaseClient).rpc(
    "revoke_user_auth_sessions",
    { _admin: adminUserId, _target: targetUserId },
  );
  if (error || typeof data !== "number")
    throw new Error("Admin session revocation could not be verified.");
  if (data > 0) {
    void logSecurityEvent(supabaseAdmin, {
      tenantId: "00000000-0000-0000-0000-000000000000",
      event: SECURITY_EVENTS.SESSION_REVOKED,
      actor: { user_id: adminUserId },
      payload: { target_user_id: targetUserId, count: data },
    });
  }
  return data;
}
