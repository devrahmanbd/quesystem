import { beforeEach, describe, expect, it, vi } from "vitest";
import { revokeUserSessionsAsAdmin } from "@/lib/admin-user-sessions.server";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  logSecurityEvent: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: mocks.rpc },
}));

vi.mock("@/lib/security-events.server", () => ({
  SECURITY_EVENTS: { SESSION_REVOKED: "auth.session_revoked" },
  logSecurityEvent: mocks.logSecurityEvent,
}));

const ADMIN = "a0000000-0000-0000-0000-000000000001";
const TARGET = "a0000000-0000-0000-0000-000000000002";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rpc.mockResolvedValue({ data: 2, error: null });
  mocks.logSecurityEvent.mockResolvedValue(undefined);
});

describe("revokeUserSessionsAsAdmin", () => {
  it("revokes via the admin RPC and audits the revocation", async () => {
    await expect(revokeUserSessionsAsAdmin(ADMIN, TARGET)).resolves.toBe(2);
    expect(mocks.rpc).toHaveBeenCalledWith("revoke_user_auth_sessions", {
      _admin: ADMIN,
      _target: TARGET,
    });
    expect(mocks.logSecurityEvent).toHaveBeenCalledTimes(1);
    const [, input] = mocks.logSecurityEvent.mock.calls[0] as [
      unknown,
      { event: string; actor: { user_id: string }; payload: Record<string, unknown> },
    ];
    expect(input.event).toBe("auth.session_revoked");
    expect(input.actor).toEqual({ user_id: ADMIN });
    expect(input.payload).toMatchObject({ target_user_id: TARGET, count: 2 });
  });

  it("returns 0 without an audit row when the target has no sessions", async () => {
    mocks.rpc.mockResolvedValue({ data: 0, error: null });
    await expect(revokeUserSessionsAsAdmin(ADMIN, TARGET)).resolves.toBe(0);
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });

  it("fails closed when the RPC errors", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error("42501") });
    await expect(revokeUserSessionsAsAdmin(ADMIN, TARGET)).rejects.toThrow(
      "could not be verified",
    );
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });

  it("fails closed when the RPC returns a non-number", async () => {
    mocks.rpc.mockResolvedValue({ data: "2", error: null });
    await expect(revokeUserSessionsAsAdmin(ADMIN, TARGET)).rejects.toThrow(
      "could not be verified",
    );
    expect(mocks.logSecurityEvent).not.toHaveBeenCalled();
  });
});
