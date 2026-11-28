/**
 * H-3 — BYO provider credentials encrypted at rest.
 *
 * Pure-module tests for payment-credentials.server.ts: the encryption
 * round-trip, the storage shape (no plaintext in the stored blob), the
 * legacy-plaintext passthrough, display redaction, and the masked-value
 * merge rule (a `••••` sent back by the dashboard never overwrites the
 * stored secret).
 */
import { describe, expect, it } from "vitest";
import {
  decryptPaymentCredentials,
  encryptPaymentCredentials,
  isEncryptedCredentials,
  mergeCredentialUpdate,
  redactPaymentCredentials,
} from "../../src/lib/payment-credentials.server";

const SECRET = "sk_live_51H7q2e2eZvKYlo2C9aB3cD4eF5g";

describe("encryptPaymentCredentials / decryptPaymentCredentials", () => {
  it("round-trips credentials through the encrypted blob", () => {
    const stored = encryptPaymentCredentials({ secret_key: SECRET, env: "live" });
    expect(isEncryptedCredentials(stored)).toBe(true);
    expect(decryptPaymentCredentials(stored)).toEqual({ secret_key: SECRET, env: "live" });
  });

  it("never leaves the raw secret in the stored value", () => {
    const stored = encryptPaymentCredentials({ secret_key: SECRET });
    expect(JSON.stringify(stored)).not.toContain(SECRET);
    expect(JSON.stringify(stored)).not.toContain("secret_key");
    // The stored shape is a version marker plus one opaque blob.
    expect(Object.keys(stored).sort()).toEqual(["__enc_v", "__encrypted"]);
  });

  it("produces a different ciphertext on every write (random IV)", () => {
    const a = encryptPaymentCredentials({ secret_key: SECRET });
    const b = encryptPaymentCredentials({ secret_key: SECRET });
    expect(a.__encrypted).not.toBe(b.__encrypted);
    expect(decryptPaymentCredentials(a)).toEqual(decryptPaymentCredentials(b));
  });

  it("stores nothing for empty credentials", () => {
    expect(encryptPaymentCredentials({})).toEqual({});
    expect(encryptPaymentCredentials(null)).toEqual({});
    expect(encryptPaymentCredentials(undefined)).toEqual({});
    expect(isEncryptedCredentials({})).toBe(false);
  });

  it("decrypts an empty / missing value to {}", () => {
    expect(decryptPaymentCredentials(null)).toEqual({});
    expect(decryptPaymentCredentials(undefined)).toEqual({});
    expect(decryptPaymentCredentials({})).toEqual({});
  });

  it("returns {} for a tampered blob instead of throwing or leaking", () => {
    const stored = encryptPaymentCredentials({ secret_key: SECRET });
    const blob = String(stored.__encrypted);
    const tampered = blob.slice(0, 20) + (blob[20] === "A" ? "B" : "A") + blob.slice(21);
    expect(decryptPaymentCredentials({ __enc_v: 1, __encrypted: tampered })).toEqual({});
  });

  it("passes legacy plaintext rows through so old accounts keep working", () => {
    const legacy = { secret_key: SECRET, merchant_code: "123456" };
    expect(decryptPaymentCredentials(legacy)).toEqual(legacy);
    expect(isEncryptedCredentials(legacy)).toBe(false);
  });
});

describe("redactPaymentCredentials", () => {
  it("returns presence markers only, never values", () => {
    const stored = encryptPaymentCredentials({ secret_key: SECRET, api_login_id: "login-1" });
    const redacted = redactPaymentCredentials(stored);
    expect(redacted).toEqual({ secret_key: "••••", api_login_id: "••••" });
    expect(JSON.stringify(redacted)).not.toContain(SECRET);
    expect(JSON.stringify(redacted)).not.toContain("login-1");
  });

  it("redacts legacy plaintext rows the same way", () => {
    expect(redactPaymentCredentials({ secret_key: SECRET })).toEqual({ secret_key: "••••" });
  });

  it("returns no keys for empty credentials", () => {
    expect(redactPaymentCredentials({})).toEqual({});
  });
});

describe("mergeCredentialUpdate", () => {
  const existing = encryptPaymentCredentials({ secret_key: SECRET, env: "live" });

  it("keeps the stored secret when the dashboard sends the mask back", () => {
    const merged = mergeCredentialUpdate(existing, { secret_key: "••••", env: "live" });
    expect(decryptPaymentCredentials(merged)).toEqual({ secret_key: SECRET, env: "live" });
  });

  it("replaces a key when a real new value is supplied", () => {
    const merged = mergeCredentialUpdate(existing, { secret_key: "sk_live_NEWKEY" });
    expect(decryptPaymentCredentials(merged)).toEqual({
      secret_key: "sk_live_NEWKEY",
      env: "live",
    });
  });

  it("adds new keys and preserves keys absent from the update", () => {
    const merged = mergeCredentialUpdate(existing, { transaction_key: "txn-9" });
    expect(decryptPaymentCredentials(merged)).toEqual({
      secret_key: SECRET,
      env: "live",
      transaction_key: "txn-9",
    });
  });

  it("keeps the stored row untouched when no credentials are supplied", () => {
    expect(mergeCredentialUpdate(existing, undefined)).toEqual(existing);
  });

  it("encrypts the merged result and re-encrypts legacy rows", () => {
    const legacy = { secret_key: SECRET };
    const merged = mergeCredentialUpdate(legacy, { env: "test" });
    expect(isEncryptedCredentials(merged)).toBe(true);
    expect(decryptPaymentCredentials(merged)).toEqual({ secret_key: SECRET, env: "test" });
  });

  it("encrypts a first-time credential write", () => {
    const merged = mergeCredentialUpdate(undefined, { secret_key: SECRET });
    expect(isEncryptedCredentials(merged)).toBe(true);
    expect(JSON.stringify(merged)).not.toContain(SECRET);
  });
});
