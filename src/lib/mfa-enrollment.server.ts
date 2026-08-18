/**
 * Phase 27 — MFA Enrollment and Recovery Codes
 *
 * Handles the full MFA lifecycle:
 * 1. Start enrollment: generate TOTP secret + recovery codes
 * 2. Verify enrollment: confirm first TOTP code to activate
 * 3. Consume recovery code: use one-time backup code
 * 4. Disable MFA: remove secret and remaining codes
 *
 * Recovery codes are stored as SHA-256 hashes (never plaintext).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import {
  generateTotpSecret,
  generateTotpUri,
  verifyTotpCode,
} from "./totp.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";

/** Number of recovery codes generated on enrollment */
const RECOVERY_CODE_COUNT = 10;

/** Recovery code format: 8 alphanumeric chars in groups of 4 */
function generateRecoveryCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No I, O, 0, 1 (ambiguous)
  const raw = Array.from(randomBytes(8))
    .map((b) => chars[b % chars.length])
    .join("");
  // Format as XXXX-XXXX
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** Hash a recovery code for storage (SHA-256) */
function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(code.toLowerCase().replace(/-/g, "")).digest("hex");
}

/**
 * Start MFA enrollment for a user.
 * Returns the TOTP secret, URI for QR code, and raw recovery codes (shown once).
 */
export async function startMfaEnrollment(
  supabase: SupabaseClient,
  opts: { userId: string; email: string },
): Promise<{
  success: boolean;
  totpSecret?: string;
  totpUri?: string;
  recoveryCodes?: string[];
  reason?: string;
}> {
  // Check if already enrolled
  const { data: existing } = await (supabase as any)
    .from("mfa_secrets")
    .select("id")
    .eq("user_id", opts.userId)
    .eq("active", true)
    .maybeSingle();

  if (existing) {
    return { success: false, reason: "MFA is already active for this account." };
  }

  // Generate TOTP secret
  const totpSecret = generateTotpSecret();
  const totpUri = generateTotpUri(totpSecret, "QUE by QUBICKLE", opts.email);

  // Generate recovery codes
  const recoveryCodes: string[] = [];
  const codeRows = [];
  for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
    const code = generateRecoveryCode();
    recoveryCodes.push(code);
    codeRows.push({
      user_id: opts.userId,
      code_hash: hashRecoveryCode(code),
      used: false,
    });
  }

  // Store recovery code hashes
  if (codeRows.length > 0) {
    const { error: insertError } = await (supabase as any)
      .from("recovery_codes")
      .insert(codeRows);
    if (insertError) {
      return { success: false, reason: "Failed to store recovery codes." };
    }
  }

  // Store TOTP secret (not yet active — awaiting verification)
  const { error: secretError } = await (supabase as any)
    .from("mfa_secrets")
    .insert({
      user_id: opts.userId,
      secret: totpSecret,
      active: false,
    });

  if (secretError) {
    // Clean up recovery codes on failure
    await (supabase as any)
      .from("recovery_codes")
      .delete()
      .eq("user_id", opts.userId);
    return { success: false, reason: "Failed to store TOTP secret." };
  }

  return {
    success: true,
    totpSecret,
    totpUri,
    recoveryCodes,
  };
}

/**
 * Complete MFA enrollment by verifying the first TOTP code.
 * Activates the TOTP secret.
 */
export async function completeMfaEnrollment(
  supabase: SupabaseClient,
  opts: { userId: string; code: string; companyId: string },
): Promise<{ success: boolean; reason?: string }> {
  // Get pending TOTP secret
  const { data: pending } = await (supabase as any)
    .from("mfa_secrets")
    .select("secret")
    .eq("user_id", opts.userId)
    .eq("active", false)
    .maybeSingle();

  if (!pending) {
    return { success: false, reason: "No pending MFA enrollment found. Start enrollment first." };
  }

  // Verify the code
  const isValid = verifyTotpCode(pending.secret, opts.code);
  if (!isValid) {
    void logSecurityEvent(supabase, {
      tenantId: opts.companyId,
      event: SECURITY_EVENTS.MFA_TOTP_FAILED,
      severity: SECURITY_SEVERITY.WARNING,
      actor: { user_id: opts.userId },
      payload: { reason: "enrollment_verification_failed" },
    });
    return { success: false, reason: "Invalid TOTP code. Please try again." };
  }

  // Activate the secret
  const { error } = await (supabase as any)
    .from("mfa_secrets")
    .update({ active: true, activated_at: new Date().toISOString() })
    .eq("user_id", opts.userId)
    .eq("active", false);

  if (error) {
    return { success: false, reason: "Failed to activate MFA." };
  }

  void logSecurityEvent(supabase, {
    tenantId: opts.companyId,
    event: SECURITY_EVENTS.MFA_TOTP_ENROLLED,
    severity: SECURITY_SEVERITY.INFO,
    actor: { user_id: opts.userId },
    payload: { method: "totp" },
  });

  return { success: true };
}

/**
 * Verify a TOTP code for login or step-up.
 */
export async function verifyMfaTotp(
  supabase: SupabaseClient,
  opts: { userId: string; code: string; companyId: string },
): Promise<{ success: boolean; reason?: string }> {
  // Get active TOTP secret
  const { data: secret } = await (supabase as any)
    .from("mfa_secrets")
    .select("secret")
    .eq("user_id", opts.userId)
    .eq("active", true)
    .maybeSingle();

  if (!secret) {
    return { success: false, reason: "MFA is not enabled for this account." };
  }

  const isValid = verifyTotpCode(secret.secret, opts.code);
  if (!isValid) {
    void logSecurityEvent(supabase, {
      tenantId: opts.companyId,
      event: SECURITY_EVENTS.MFA_TOTP_FAILED,
      severity: SECURITY_SEVERITY.WARNING,
      actor: { user_id: opts.userId },
      payload: { reason: "login_verification_failed" },
    });
    return { success: false, reason: "Invalid TOTP code. Please try again." };
  }

  void logSecurityEvent(supabase, {
    tenantId: opts.companyId,
    event: SECURITY_EVENTS.MFA_TOTP_VERIFIED,
    severity: SECURITY_SEVERITY.INFO,
    actor: { user_id: opts.userId },
  });

  return { success: true };
}

/**
 * Consume a recovery code (one-time use).
 * Returns true if the code was valid and consumed.
 */
export async function consumeRecoveryCode(
  supabase: SupabaseClient,
  opts: { userId: string; code: string; companyId: string },
): Promise<{ success: boolean; reason?: string }> {
  const codeHash = hashRecoveryCode(opts.code);

  // Find unused matching code
  const { data: codeRow } = await (supabase as any)
    .from("recovery_codes")
    .select("id, user_id")
    .eq("user_id", opts.userId)
    .eq("code_hash", codeHash)
    .eq("used", false)
    .maybeSingle();

  if (!codeRow) {
    return { success: false, reason: "Invalid or already-used recovery code." };
  }

  // Mark as used
  const { error } = await (supabase as any)
    .from("recovery_codes")
    .update({ used: true, used_at: new Date().toISOString() })
    .eq("id", codeRow.id);

  if (error) {
    return { success: false, reason: "Failed to consume recovery code." };
  }

  void logSecurityEvent(supabase, {
    tenantId: opts.companyId,
    event: SECURITY_EVENTS.MFA_RECOVERY_CODE_USED,
    severity: SECURITY_SEVERITY.WARNING,
    actor: { user_id: opts.userId },
  });

  // Check if all codes are exhausted
  const { count: remaining } = await (supabase as any)
    .from("recovery_codes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", opts.userId)
    .eq("used", false);

  if (remaining === 0) {
    void logSecurityEvent(supabase, {
      tenantId: opts.companyId,
      event: SECURITY_EVENTS.MFA_RECOVERY_CODES_EXHAUSTED,
      severity: SECURITY_SEVERITY.HIGH,
      actor: { user_id: opts.userId },
      payload: { action: "force_reenrollment" },
    });
  }

  return { success: true };
}

/**
 * Get the number of remaining (unused) recovery codes.
 */
export async function getRemainingRecoveryCodes(
  supabase: SupabaseClient,
  opts: { userId: string },
): Promise<number> {
  const { count } = await (supabase as any)
    .from("recovery_codes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", opts.userId)
    .eq("used", false);

  return count ?? 0;
}

/**
 * Disable MFA for a user. Removes TOTP secret and all recovery codes.
 */
export async function disableMfa(
  supabase: SupabaseClient,
  opts: { userId: string; companyId: string },
): Promise<{ success: boolean; reason?: string }> {
  // Remove TOTP secret
  const { error: secretError } = await (supabase as any)
    .from("mfa_secrets")
    .update({ active: false, deactivated_at: new Date().toISOString() })
    .eq("user_id", opts.userId);

  if (secretError) {
    return { success: false, reason: "Failed to disable MFA." };
  }

  // Remove all recovery codes
  await (supabase as any)
    .from("recovery_codes")
    .delete()
    .eq("user_id", opts.userId);

  void logSecurityEvent(supabase, {
    tenantId: opts.companyId,
    event: SECURITY_EVENTS.MFA_TOTP_DISABLED,
    severity: SECURITY_SEVERITY.WARNING,
    actor: { user_id: opts.userId },
  });

  return { success: true };
}

/**
 * Check if a user has MFA enabled.
 */
export async function isMfaEnabled(
  supabase: SupabaseClient,
  opts: { userId: string },
): Promise<boolean> {
  const { data } = await (supabase as any)
    .from("mfa_secrets")
    .select("id")
    .eq("user_id", opts.userId)
    .eq("active", true)
    .maybeSingle();

  return !!data;
}

/**
 * Check if org requires MFA and user is not enrolled → block login.
 */
export async function checkMfaRequiredForLogin(
  supabase: SupabaseClient,
  opts: { userId: string; companyId: string },
): Promise<{ blocked: boolean; reason?: string }> {
  // Check if org enforces MFA
  const { data: settings } = await (supabase as any)
    .from("company_settings")
    .select("mfa_required")
    .eq("company_id", opts.companyId)
    .maybeSingle();

  const mfaRequired = settings?.mfa_required ?? false;
  if (!mfaRequired) return { blocked: false };

  // Check if user has MFA enabled
  const enabled = await isMfaEnabled(supabase, { userId: opts.userId });
  if (!enabled) {
    void logSecurityEvent(supabase, {
      tenantId: opts.companyId,
      event: SECURITY_EVENTS.MFA_LOGIN_BLOCKED_NOT_ENROLLED,
      severity: SECURITY_SEVERITY.WARNING,
      actor: { user_id: opts.userId },
      payload: { reason: "org_requires_mfa" },
    });
    return { blocked: true, reason: "Your organization requires MFA. Please contact your admin." };
  }

  return { blocked: false };
}
