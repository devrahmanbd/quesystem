/**
 * Phase 27 — Auth Depth: MFA, Session Management, SSO Readiness
 *
 * Tests:
 * - TOTP secret generation and validation
 * - TOTP code generation and verification
 * - Recovery code generation and hashing
 * - TOTP URI generation
 * - Window tolerance (±1 time step)
 * - Invalid code rejection
 */
import { describe, it, expect } from "vitest";
import {
  generateTotpSecret,
  generateTotpUri,
  generateTotpCode,
  verifyTotpCode,
  isValidTotpSecret,
} from "../../src/lib/totp.server";

describe("Phase 27 — TOTP Implementation", () => {
  it("generates a valid Base32 TOTP secret (32 chars)", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("generates unique secrets each time", () => {
    const s1 = generateTotpSecret();
    const s2 = generateTotpSecret();
    expect(s1).not.toBe(s2);
  });

  it("validates correct Base32 format", () => {
    const secret = generateTotpSecret();
    expect(isValidTotpSecret(secret)).toBe(true);
  });

  it("rejects invalid Base32 characters", () => {
    expect(isValidTotpSecret("INVALID1")).toBe(false); // 1 is not valid Base32
    expect(isValidTotpSecret("")).toBe(false);
    expect(isValidTotpSecret("short")).toBe(false);
  });

  it("generates a valid otpauth:// URI", () => {
    const secret = generateTotpSecret();
    const uri = generateTotpUri(secret, "QUE by QUBICKLE", "user@example.com");
    expect(uri).toContain("otpauth://totp/");
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain("issuer=QUE+by+QUBICKLE");
    expect(uri).toContain("algorithm=SHA1");
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
  });

  it("generates a 6-digit TOTP code", () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    expect(code).toMatch(/^\d{6}$/);
  });

  it("generates different codes at different times", () => {
    const secret = generateTotpSecret();
    const code1 = generateTotpCode(secret, Date.now());
    // 31 seconds later = different time step
    const code2 = generateTotpCode(secret, Date.now() + 31000);
    expect(code1).not.toBe(code2);
  });

  it("verifies a valid TOTP code", () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    expect(verifyTotpCode(secret, code)).toBe(true);
  });

  it("verifies code from previous time window (±1 tolerance)", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    // Code from 30 seconds ago
    const pastCode = generateTotpCode(secret, now - 30000);
    // Verify at current time with default window=1
    expect(verifyTotpCode(secret, pastCode, 1, now)).toBe(true);
  });

  it("verifies code from next time window (±1 tolerance)", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    // Code from 30 seconds in the future
    const futureCode = generateTotpCode(secret, now + 30000);
    // Verify at current time with default window=1
    expect(verifyTotpCode(secret, futureCode, 1, now)).toBe(true);
  });

  it("rejects code from 2 time steps ago (beyond tolerance)", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    // Code from 60 seconds ago (2 steps)
    const oldCode = generateTotpCode(secret, now - 60000);
    // Verify at current time with window=1 — should fail
    expect(verifyTotpCode(secret, oldCode, 1, now)).toBe(false);
  });

  it("rejects invalid code format (not 6 digits)", () => {
    const secret = generateTotpSecret();
    expect(verifyTotpCode(secret, "12345")).toBe(false);
    expect(verifyTotpCode(secret, "1234567")).toBe(false);
    expect(verifyTotpCode(secret, "abcdef")).toBe(false);
    expect(verifyTotpCode(secret, "")).toBe(false);
  });

  it("rejects wrong 6-digit code", () => {
    const secret = generateTotpSecret();
    // Generate a code at a completely different time (not in any window)
    const wrongCode = generateTotpCode(secret, Date.now() - 120000);
    // Verify at current time with window=0 (strict)
    expect(verifyTotpCode(secret, wrongCode, 0, Date.now())).toBe(false);
  });

  it("accepts codes with whitespace stripped", () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    // Add spaces
    expect(verifyTotpCode(secret, `${code.slice(0, 3)} ${code.slice(3)}`)).toBe(true);
  });

  it("produces consistent codes for same secret and time", () => {
    const secret = generateTotpSecret();
    const time = 1700000000000; // Fixed timestamp
    const code1 = generateTotpCode(secret, time);
    const code2 = generateTotpCode(secret, time);
    expect(code1).toBe(code2);
  });
});
