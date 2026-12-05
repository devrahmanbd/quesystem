import type { SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logSecurityEvent, SECURITY_EVENTS } from "./security-events.server";

export async function requireLiveAccountSession(supabase: SupabaseClient): Promise<void> {
  const { data, error } = await supabase.rpc("current_session_active");
  if (error || data !== true) throw new Error("Sign in again to manage account security.");
}

export async function allowAccountCredentialAttempt(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin.rpc("check_rate_limit", {
      _bucket: "account.credentials",
      _key: userId,
      _limit: 10,
      _window_seconds: 900,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Verify a fresh credential for this operation without persisting a QUE step-up bearer. */
export async function requireFreshAccountPassword(
  supabase: SupabaseClient,
  userId: string,
  password: string,
): Promise<string> {
  await requireLiveAccountSession(supabase);
  if (!(await allowAccountCredentialAttempt(userId))) {
    throw new Error("Account verification is temporarily unavailable. Try again later.");
  }
  const { data: identity, error: identityError } = await supabase.auth.getUser();
  if (identityError || identity.user?.id !== userId || !identity.user.email) {
    throw new Error("Account verification failed.");
  }

  // Separate memory-only client. A password check must not replace the
  // authenticated caller's current session.
  const verifier = createPublicClient();
  const { data, error } = await verifier.auth.signInWithPassword({
    email: identity.user.email,
    password,
  });
  if (!data.session) throw new Error("Account verification failed.");
  const { error: cleanupError } = await verifier.auth.signOut({ scope: "local" });
  if (error || cleanupError || data.user?.id !== userId) {
    throw new Error("Account verification failed.");
  }
  return identity.user.email;
}

export async function revokeVerifiedAccountSessions(
  userId: string,
  currentSessionId: string,
  targetId: string | null,
): Promise<number> {
  const { data, error } = await (supabaseAdmin as SupabaseClient).rpc(
    "revoke_account_auth_sessions",
    {
      _actor: userId,
      _current: currentSessionId,
      _target: targetId,
    },
  );
  if (error || typeof data !== "number")
    throw new Error("Session revocation could not be verified.");
  if (data > 0) {
    void logSecurityEvent(supabaseAdmin, {
      tenantId: "00000000-0000-0000-0000-000000000000",
      event: SECURITY_EVENTS.SESSION_REVOKED,
      actor: { user_id: userId },
      payload: { count: data },
    });
  }
  return data;
}
