/**
 * Custom account-factor storage. GoTrue owns sign-in assurance. These helpers
 * manage the existing QUE authenticator and backup-code records server-side.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { allowAccountCredentialAttempt } from "./account-credential.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";
import {
  generateTotpCode,
  generateTotpSecret,
  generateTotpUri,
  isValidTotpSecret,
} from "./totp.server";

const factorEvents = {
  activate: SECURITY_EVENTS.MFA_TOTP_ENROLLED,
  verify: SECURITY_EVENTS.MFA_TOTP_VERIFIED,
  disable: SECURITY_EVENTS.MFA_TOTP_DISABLED,
};

function encryptionKey(): Buffer {
  const key = Buffer.from(process.env.ACCOUNT_MFA_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("Account MFA encryption is unavailable.");
  return key;
}

function encryptTotp(secret: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return "v1:" + Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

function decryptTotp(stored: string, userId: string): string {
  if (!stored.startsWith("v1:")) {
    // Existing enrollments predate encryption. Restrict legacy access to
    // the service role until the owner runs the re-encryption migration.
    if (isValidTotpSecret(stored)) return stored;
    throw new Error("Account MFA configuration is unavailable.");
  }
  const encoded = Buffer.from(stored.slice(3), "base64");
  if (encoded.length <= 28) throw new Error("Account MFA configuration is unavailable.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), encoded.subarray(0, 12));
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(encoded.subarray(12, 28));
  return Buffer.concat([decipher.update(encoded.subarray(28)), decipher.final()]).toString("utf8");
}

function generateRecoveryCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const raw = Array.from(randomBytes(16), (byte) => chars[byte % chars.length]).join("");
  return [raw.slice(0, 4), raw.slice(4, 8), raw.slice(8, 12), raw.slice(12)].join("-");
}

function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(code.trim().toLowerCase().replace(/-/g, "")).digest("hex");
}

function matchingTotpStep(secret: string, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30_000);
  for (const step of [current, current - 1, current + 1]) {
    if (timingSafeEqual(Buffer.from(generateTotpCode(secret, step * 30_000)), Buffer.from(code))) {
      return step;
    }
  }
  return null;
}

export async function startMfaEnrollment({ userId, email }: { userId: string; email: string }) {
  const client = supabaseAdmin as SupabaseClient;
  const totpSecret = generateTotpSecret();
  const recoveryCodes = Array.from({ length: 10 }, generateRecoveryCode);
  const { data, error } = await client.rpc("replace_pending_account_mfa", {
    _user: userId,
    _ciphertext: encryptTotp(totpSecret, userId),
    _hashes: recoveryCodes.map(hashRecoveryCode),
  });
  if (error) throw new Error("MFA enrollment is temporarily unavailable.");
  if (data !== true)
    return { success: false as const, reason: "MFA enrollment could not be started." };
  return {
    success: true as const,
    totpSecret,
    totpUri: generateTotpUri(totpSecret, "QUE by QUBICKLE", email),
    recoveryCodes,
  };
}

export async function applyMfaCode(
  userId: string,
  code: string,
  operation: "activate" | "verify" | "disable",
): Promise<{ success: boolean; reason?: string }> {
  const failure = {
    success: false,
    reason: "The authenticator code could not be verified. Try a fresh code.",
  };
  if (!(await allowAccountCredentialAttempt(userId))) {
    return {
      success: false,
      reason: "Account verification is temporarily unavailable. Try again later.",
    };
  }
  const client = supabaseAdmin as SupabaseClient;
  const { data: factor, error } = await client
    .from("mfa_secrets")
    .select("id,secret")
    .eq("user_id", userId)
    .eq("active", operation !== "activate")
    .maybeSingle();
  if (error || !factor) return failure;
  let step: number | null;
  try {
    step = matchingTotpStep(decryptTotp(factor.secret, userId), code);
  } catch {
    return failure;
  }
  if (step === null) return failure;

  const applied = await client.rpc("apply_account_totp_step", {
    _user: userId,
    _factor: factor.id,
    _step: step,
    _operation: operation,
  });
  if (applied.error || applied.data !== true) return failure;
  void logSecurityEvent(client, {
    tenantId: "00000000-0000-0000-0000-000000000000",
    event: factorEvents[operation],
    severity: operation === "disable" ? SECURITY_SEVERITY.WARNING : SECURITY_SEVERITY.INFO,
    actor: { user_id: userId },
  });
  return { success: true };
}

export async function consumeRecoveryCode(
  userId: string,
  code: string,
): Promise<{ success: boolean }> {
  if (!(await allowAccountCredentialAttempt(userId))) return { success: false };
  if (!/^(?:[a-z0-9]{4}-){1,3}[a-z0-9]{4}$/i.test(code.trim())) return { success: false };
  const result = await (supabaseAdmin as SupabaseClient).rpc("consume_account_recovery_code", {
    _user: userId,
    _hash: hashRecoveryCode(code),
  });
  if (result.error || result.data !== true) return { success: false };
  void logSecurityEvent(supabaseAdmin, {
    tenantId: "00000000-0000-0000-0000-000000000000",
    event: SECURITY_EVENTS.MFA_RECOVERY_CODE_USED,
    severity: SECURITY_SEVERITY.WARNING,
    actor: { user_id: userId },
  });
  return { success: true };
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
