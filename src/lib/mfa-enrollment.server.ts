/**
 * RETIRED legacy QUE authenticator (auth/ingress completion, Item 4b).
 *
 * This custom factor never gated sign-in or any sensitive operation, and
 * its earliest enrollments stored plaintext Base32 secrets. Enrollment,
 * verification, disable and recovery-code consumption are disabled in
 * code; native GoTrue MFA (dashboard security, AAL2) is the only factor.
 * The tables are left in place (dropping them is the owner-gated point
 * of no return in docs/auth-mfa-key-rotation-plan.md §2); client grants
 * were already revoked by migration 20261204160000. readMfaStatus stays
 * read-only so a future census can count remaining legacy rows. No
 * secret value is ever read by this module.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const RETIRED_REASON =
  "The legacy QUE authenticator has been retired. Use the authentication provider factor in dashboard security settings.";

export async function startMfaEnrollment(_opts: { userId: string; email: string }) {
  return { success: false as const, reason: RETIRED_REASON };
}

export async function applyMfaCode(
  _userId: string,
  _code: string,
  _operation: "activate" | "verify" | "disable",
): Promise<{ success: boolean; reason?: string }> {
  return { success: false, reason: RETIRED_REASON };
}

export async function consumeRecoveryCode(
  _userId: string,
  _code: string,
): Promise<{ success: boolean }> {
  return { success: false };
}

export async function readMfaStatus(userId: string) {
  const client = supabaseAdmin as SupabaseClient;
  const [factor, codes] = await Promise.all([
    client
      .from("mfa_secrets")
      .select("id", { head: true, count: "exact" })
      .eq("user_id", userId)
      .eq("active", true),
    client
      .from("recovery_codes")
      .select("id", { head: true, count: "exact" })
      .eq("user_id", userId)
      .eq("used", false),
  ]);
  if (factor.error || codes.error || factor.count === null || codes.count === null) {
    throw new Error("MFA status is temporarily unavailable.");
  }
  return { enabled: factor.count > 0, remaining: factor.count > 0 ? codes.count : 0 };
}
