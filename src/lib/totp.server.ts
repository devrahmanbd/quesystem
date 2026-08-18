/**
 * Phase 27 — TOTP (Time-Based One-Time Password) Implementation
 *
 * RFC 4226 (HOTP) + RFC 6238 (TOTP) compliant implementation.
 * - 20-byte random secret, Base32 encoded
 * - SHA-1 HMAC
 * - 6-digit codes
 * - 30-second time step
 * - Supports ±1 window tolerance (accepts previous/current/next)
 *
 * No external dependencies — pure Node.js crypto.
 */
import { createHmac, randomBytes } from "node:crypto";

/**
 * Base32 alphabet (RFC 4648).
 */
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Generate a random TOTP secret (20 bytes) and return as Base32 string.
 */
export function generateTotpSecret(): string {
  const raw = randomBytes(20);
  return base32Encode(raw);
}

/**
 * Generate the otpauth:// URI for QR code enrollment.
 */
export function generateTotpUri(
  secret: string,
  issuer: string,
  accountName: string,
): string {
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}?${params.toString()}`;
}

/**
 * Compute a HOTP value for the given counter.
 */
function hotp(secret: string, counter: number): string {
  const secretBytes = base32Decode(secret);
  const counterBuffer = Buffer.alloc(8);
  // Write counter as big-endian 64-bit integer
  for (let i = 7; i >= 0; i--) {
    counterBuffer[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }

  const hmac = createHmac("sha1", secretBytes).update(counterBuffer).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);

  const otp = binary % 1000000;
  return otp.toString().padStart(6, "0");
}

/**
 * Get the current TOTP counter value (Unix time / 30).
 */
function totpCounter(timestamp: number = Date.now()): number {
  return Math.floor(timestamp / 1000 / 30);
}

/**
 * Generate a TOTP code for the given secret at the current time.
 */
export function generateTotpCode(secret: string, timestamp: number = Date.now()): string {
  return hotp(secret, totpCounter(timestamp));
}

/**
 * Verify a TOTP code against a secret with window tolerance.
 * Returns true if the code is valid within ±1 time step.
 */
export function verifyTotpCode(
  secret: string,
  code: string,
  window: number = 1,
  timestamp: number = Date.now(),
): boolean {
  // Sanitize input
  const sanitized = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(sanitized)) return false;

  const counter = totpCounter(timestamp);

  // Check current window and ±window
  for (let i = -window; i <= window; i++) {
    const expected = hotp(secret, counter + i);
    if (timingSafeEqual(expected, sanitized)) {
      return true;
    }
  }

  return false;
}

/**
 * Constant-time string comparison to prevent timing attacks.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Encode a Buffer as Base32 string.
 */
function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      bits -= 5;
      output += BASE32_ALPHABET[(value >>> bits) & 0x1f];
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 0x1f];
  }

  return output;
}

/**
 * Decode a Base32 string to a Buffer.
 */
function base32Decode(encoded: string): Buffer {
  // Normalize: uppercase, remove padding and spaces
  const normalized = encoded.toUpperCase().replace(/=+$/g, "").replace(/\s/g, "");

  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of normalized) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) continue; // Skip invalid characters

    value = (value << 5) | index;
    bits += 5;

    if (bits >= 8) {
      bits -= 8;
      output.push((value >>> bits) & 0xff);
    }
  }

  return Buffer.from(output);
}

/**
 * Validate a Base32 TOTP secret format.
 */
export function isValidTotpSecret(secret: string): boolean {
  const normalized = secret.toUpperCase().replace(/=+$/g, "").replace(/\s/g, "");
  return /^[A-Z2-7]{16,}$/.test(normalized);
}
