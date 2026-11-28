/**
 * Payment provider credentials at rest (H-3).
 *
 * BYO provider secrets (e.g. a tenant's own `secret_key`, PayPal
 * `client_secret`, Authorize.net `transaction_key`) used to be stored as
 * plaintext JSON in `payment_accounts.credentials`. They are now encrypted
 * with the existing AES-256-GCM helper (`secret-encryption.server.ts`)
 * before they reach the database, and decrypted only at the point of use
 * (inside `createBookingCheckout`, just before the provider call).
 *
 * Storage format: `{ "__enc_v": 1, "__encrypted": "<base64(iv+ciphertext+tag)>" }`
 * where the ciphertext is `encryptSecret(JSON.stringify(credentials))`.
 * A single blob (rather than per-field encryption) keeps the shape stable
 * regardless of which keys a provider needs, and keeps the plaintext out
 * of every log, response, and dump that only sees the row.
 *
 * Legacy rows: rows written before this change hold plaintext JSON
 * (`{ secret_key: "sk_live_..." }`). `decryptPaymentCredentials` returns
 * those as-is so a rollout never bricks an existing account; staging had
 * 0 payment-account rows when this landed, so no data migration was
 * needed. The next write of a legacy row re-encrypts it (see
 * `mergeCredentialUpdate`). New plaintext writes are impossible through
 * `upsertPaymentAccount`, which always encrypts.
 *
 * Display: `listPaymentAccounts` never returns credential values — see
 * `redactPaymentCredentials`, which returns presence markers only.
 * A masked value sent back by the dashboard (`••••…`) is never written
 * over the stored secret (see `mergeCredentialUpdate`).
 *
 * Key strength caveat: the helper derives its key from
 * `INTEGRATION_SECRET_KEY` when set, and otherwise from a deterministic
 * `SUPABASE_PROJECT_ID` + `SECRET_SALT` fallback. Encryption at rest
 * here protects the row against a database/PostgREST/dump read; it is
 * only as strong as the deployment's `INTEGRATION_SECRET_KEY`. Setting
 * that variable in staging/production is an owner follow-up, not part
 * of this change.
 */
import {
  decryptSecret,
  encryptSecret,
  isRedacted,
} from "./secret-encryption.server";

export const ENCRYPTED_CREDENTIALS_VERSION = 1;
const ENCRYPTED_KEY = "__encrypted";
const VERSION_KEY = "__enc_v";

type Credentials = Record<string, unknown>;

function isRecord(value: unknown): value is Credentials {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when `stored` is an encrypted blob produced by this module. */
export function isEncryptedCredentials(stored: unknown): boolean {
  return (
    isRecord(stored) &&
    typeof stored[ENCRYPTED_KEY] === "string" &&
    (stored[ENCRYPTED_KEY] as string).length > 0
  );
}

/**
 * Encrypt a credentials object for storage. Empty input stays `{}` —
 * there is nothing to protect and no marker to write.
 */
export function encryptPaymentCredentials(
  credentials: Credentials | null | undefined,
): Credentials {
  if (!credentials || Object.keys(credentials).length === 0) return {};
  return {
    [VERSION_KEY]: ENCRYPTED_CREDENTIALS_VERSION,
    [ENCRYPTED_KEY]: encryptSecret(JSON.stringify(credentials)),
  };
}

/**
 * Decrypt stored credentials for use. Encrypted blobs are decrypted;
 * legacy plaintext rows are returned as-is (see module header); anything
 * unreadable returns `{}` — never a partial secret, never a throw that
 * could be mistaken for a successful load. Callers treat `{}` as
 * "no usable credentials" and the provider then throws its own
 * "credentials missing" error.
 */
export function decryptPaymentCredentials(stored: unknown): Credentials {
  if (!stored) return {};
  if (!isRecord(stored)) return {};
  if (isEncryptedCredentials(stored)) {
    const plaintext = decryptSecret(stored[ENCRYPTED_KEY] as string);
    if (plaintext === null) return {};
    try {
      const parsed: unknown = JSON.parse(plaintext);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  // Legacy plaintext row (pre-encryption). Returned as-is so the account
  // keeps working; the next write re-encrypts it.
  return stored;
}

/**
 * Presence markers for display: `{ secret_key: "••••" }`. Keys are real
 * (the dashboard needs to know which fields exist); values never leave
 * the server. Works for both encrypted and legacy rows.
 */
export function redactPaymentCredentials(
  stored: unknown,
): Record<string, string> {
  const plain = decryptPaymentCredentials(stored);
  const out: Record<string, string> = {};
  for (const key of Object.keys(plain)) out[key] = "••••";
  return out;
}

/**
 * Merge a dashboard credential update onto the stored row. Rules:
 * - `incoming` undefined → keep the stored row untouched.
 * - A masked/redacted value (`••••…`) means "unchanged" — the stored
 *   value for that key is preserved, never overwritten with the mask.
 * - Any other provided value replaces the stored value for that key.
 * - Keys absent from `incoming` are preserved.
 * The result is always encrypted (or `{}` when nothing remains).
 */
export function mergeCredentialUpdate(
  existingStored: unknown,
  incoming: Credentials | null | undefined,
): Credentials {
  if (incoming === undefined) {
    return isRecord(existingStored) ? existingStored : {};
  }
  const current = decryptPaymentCredentials(existingStored);
  const next: Credentials = { ...current };
  for (const [key, value] of Object.entries(incoming ?? {})) {
    if (value === undefined) continue;
    if (typeof value === "string" && isRedacted(value)) continue;
    next[key] = value;
  }
  return encryptPaymentCredentials(next);
}
