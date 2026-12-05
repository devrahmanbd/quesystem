import { describe, it, expect, vi } from "vitest";
import { isCallerSessionActive, assertAal2 } from "@/lib/session-guard.server";

/**
 * Auth & session enforcement round: the server-function half of revoked-
 * session rejection (DB half: migration 20261204140000) and the AAL2
 * assurance gate machinery.
 */

function ctxWith(rpcImpl: () => Promise<{ data: unknown; error: unknown }>, claims: unknown) {
  return {
    supabase: { rpc: vi.fn(rpcImpl) },
    claims,
  } as never;
}

describe("isCallerSessionActive", () => {
  it("passes tokens that are not session-bound without calling the RPC", async () => {
    const ctx = ctxWith(async () => ({ data: false, error: null }), { sub: "u1" });
    await expect(isCallerSessionActive(ctx)).resolves.toBe(true);
    expect(
      (ctx as { supabase: { rpc: ReturnType<typeof vi.fn> } }).supabase.rpc,
    ).not.toHaveBeenCalled();
  });

  it("denies an authenticated user token without a session claim", async () => {
    const ctx = ctxWith(async () => ({ data: true, error: null }), { role: "authenticated" });
    await expect(isCallerSessionActive(ctx)).resolves.toBe(false);
  });

  it("returns true when the database reports the session active", async () => {
    const ctx = ctxWith(async () => ({ data: true, error: null }), { session_id: "s1", sub: "u1" });
    await expect(isCallerSessionActive(ctx)).resolves.toBe(true);
  });

  it("returns false when the session was revoked (row gone / banned)", async () => {
    const ctx = ctxWith(async () => ({ data: false, error: null }), {
      session_id: "s1",
      sub: "u1",
    });
    await expect(isCallerSessionActive(ctx)).resolves.toBe(false);
  });

  it("fails closed when the session check itself errors", async () => {
    const ctx = ctxWith(async () => ({ data: null, error: { message: "boom" } }), {
      session_id: "s1",
      sub: "u1",
    });
    await expect(isCallerSessionActive(ctx)).rejects.toThrow(/Session validation failed/);
  });

  it("fails closed when no client is available for a session-bound token", async () => {
    await expect(isCallerSessionActive({ claims: { session_id: "s1" } } as never)).rejects.toThrow(
      /Session validation unavailable/,
    );
  });
});

describe("assertAal2", () => {
  it("accepts an aal2 session", () => {
    expect(() => assertAal2({ claims: { aal: "aal2" } } as never)).not.toThrow();
  });

  it("rejects an aal1 session", () => {
    expect(() => assertAal2({ claims: { aal: "aal1" } } as never)).toThrow(/AAL2/);
  });

  it("rejects a session with no aal claim", () => {
    expect(() => assertAal2({ claims: {} } as never)).toThrow(/AAL2/);
    expect(() => assertAal2({} as never)).toThrow(/AAL2/);
  });
});
