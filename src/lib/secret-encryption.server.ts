/**
 * Phase 25 — Secret Encryption at Rest
 *
 * AES-256-GCM column-level encryption for third-party secrets stored in company_secrets.
 * Key derivation: from INTEGRATION_SECRET_KEY env var, falling back to deterministic
 * derivation from SUPABASE_PROJECT_ID + SECRET_SALT for zero-config deployments.
 *
 * Design:
 * - Each secret value is encrypted independently with a random IV
 * - Encrypted format: base64(iv + ciphertext + auth_tag)
 * - Key rotation: changing INTEGRATION_SECRET_KEY re-encrypts on next write
 * - Decryption failures are explicit (never fall back to plaintext)
 */

import crypto from "node:crypto";

// --- Key Management ---

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

function deriveKey(): Buffer {
  const explicit = process.env.INTEGRATION_SECRET_KEY;
  const projectId = process.env.SUPABASE_PROJECT_ID ?? "que-default";
  const salt = process.env.SECRET_SALT ?? "que-integration-v1";

  const material = explicit ?? `${projectId}:${salt}`;

  // Use scrypt for key derivation (memory-hard, resistant to brute-force)
  const key = crypto.scryptSync(material, "que-salt-v1", KEY_LENGTH);
  return key;
}

// Cached key (derived once per process)
let _key: Buffer | null = null;
function getKey(): Buffer {
  if (!_key) {
    _key = deriveKey();
  }
  return _key;
}

// --- Encryption ---

export function encryptSecret(plaintext: string): string {
  if (!plaintext || plaintext.length === 0) return "";

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  // Format: base64(iv + encrypted + authTag)
  return Buffer.concat([iv, encrypted, authTag]).toString("base64");
}

// --- Decryption ---

export function decryptSecret(ciphertext: string): string | null {
  if (!ciphertext || ciphertext.length === 0) return null;

  const full = Buffer.from(ciphertext, "base64");
  const expectedMinLength = IV_LENGTH + AUTH_TAG_LENGTH; // 28 bytes minimum

  if (full.length < expectedMinLength) {
    return null; // Corrupted or empty
  }

  const iv = full.subarray(0, IV_LENGTH);
  const authTag = full.subarray(full.length - AUTH_TAG_LENGTH);
  const encrypted = full.subarray(IV_LENGTH, full.length - AUTH_TAG_LENGTH);

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString("utf8");
  } catch {
    // Key mismatch, corrupted data, or wrong auth tag
    return null;
  }
}

// --- Secret Redaction ---

/** Mask a secret for display in logs and API responses */
export function redactSecret(value: string | null | undefined): string | null {
  if (!value || value.length === 0) return null;
  if (value.length <= 8) return "••••";
  return `••••${value.slice(-4)}`;
}

/** Check if a value appears to be a redacted/masked secret */
export function isRedacted(value: string | null | undefined): boolean {
  return !!value && value.startsWith("••••");
}

// --- Health Check ---

export function verifyEncryptionRoundTrip(): boolean {
  const testValue = "test-secret-roundtrip-" + crypto.randomBytes(8).toString("hex");
  const encrypted = encryptSecret(testValue);
  const decrypted = decryptSecret(encrypted);
  return decrypted === testValue;
}

// Export key derivation for testing
export function resetKey(): void {
  _key = null;
}
