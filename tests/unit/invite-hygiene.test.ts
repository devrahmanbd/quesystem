import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/security-events.server", () => ({
  logSecurityEvent: vi.fn().mockResolvedValue(undefined),
  SECURITY_EVENTS: {
    STEP_UP_REQUIRED: "auth.step_up_required",
    INVITE_TOKEN_ISSUED: "invite.token_issued",
    INVITE_TOKEN_REVOKED: "invite.token_revoked",
    INVITE_ACCEPTED: "invite.accepted",
    INVITE_EMAIL_MISMATCH: "invite.email_mismatch",
    SESSION_REVOKED: "auth.session_revoked",
    MFA_ENFORCEMENT_CHANGED: "auth.mfa_enforcement_changed",
  },
  SECURITY_SEVERITY: { INFO: 1, WARNING: 2, HIGH: 3, CRITICAL: 4 },
}));

const mockSupabase = {
  rpc: vi.fn(),
  from: vi.fn(),
};

describe("generateInviteToken + hashInviteToken", () => {
  it("generates a unique token each time", async () => {
    const { generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const t1 = generateInviteToken();
    const t2 = generateInviteToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThan(20);
    expect(hashInviteToken(t1)).toBe(hashInviteToken(t1));
    expect(hashInviteToken(t1)).not.toBe(hashInviteToken(t2));
  });
});

describe("issueInviteToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("issues a token when daily ceiling not reached", async () => {
    const { issueInviteToken } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi
          .fn()
          .mockReturnValueOnce({ gte: vi.fn().mockResolvedValueOnce({ data: null, count: 5 }) }),
      }),
    });
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await issueInviteToken(mockSupabase as unknown as SupabaseClient, {
      companyId: "company-uuid",
      email: "new@example.com",
      role: "member",
      issuedBy: "admin-uuid",
    });

    expect(result.token).toBeTruthy();
    expect(result.token!.length).toBeGreaterThan(20);
  });

  it("rejects when daily ceiling reached", async () => {
    const { issueInviteToken } = await import("@/lib/invite-hygiene.server");
    // When ceiling is reached, issueInviteToken returns early after the count check.
    // It does NOT call from().insert() — so we only need the select mock.
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi
          .fn()
          .mockReturnValueOnce({ gte: vi.fn().mockResolvedValueOnce({ data: null, count: 20 }) }),
      }),
    });

    const result = await issueInviteToken(mockSupabase as unknown as SupabaseClient, {
      companyId: "company-uuid",
      email: "new@example.com",
      role: "member",
      issuedBy: "admin-uuid",
    });

    expect(result.token).toBeNull();
    expect(result.reason).toContain("ceiling");
  });

  it("returns error on insert failure", async () => {
    const { issueInviteToken } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi
          .fn()
          .mockReturnValueOnce({ gte: vi.fn().mockResolvedValueOnce({ data: null, count: 3 }) }),
      }),
    });
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: { message: "unique violation" } }),
    });

    const result = await issueInviteToken(mockSupabase as unknown as SupabaseClient, {
      companyId: "company-uuid",
      email: "dup@example.com",
      role: "member",
      issuedBy: "admin-uuid",
    });

    expect(result.token).toBeNull();
    expect(result.reason).toBe("unique violation");
  });
});

describe("acceptInviteToken", () => {
  it("delegates the hashed token and derives identity in the database", async () => {
    const { acceptInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const client = { rpc: vi.fn().mockResolvedValue({ data: true, error: null }) };
    await expect(
      acceptInviteToken(client as unknown as SupabaseClient, { rawToken: "test-token" }),
    ).resolves.toEqual({
      ok: true,
    });
    expect(client.rpc).toHaveBeenCalledWith("accept_account_invitation", {
      _hash: hashInviteToken("test-token"),
    });
  });

  it.each([
    { data: false, error: null },
    { data: null, error: { message: "internal detail" } },
  ])("fails closed without disclosing invitation details", async (response) => {
    const { acceptInviteToken } = await import("@/lib/invite-hygiene.server");
    const client = { rpc: vi.fn().mockResolvedValue(response) };
    await expect(
      acceptInviteToken(client as unknown as SupabaseClient, { rawToken: "test-token" }),
    ).resolves.toEqual({
      ok: false,
      reason: "This invitation could not be accepted.",
    });
  });
});

describe("revokeInviteTokens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("revokes all unconsumed tokens for a company", async () => {
    const { revokeInviteTokens } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockResolvedValueOnce({
              data: [{ id: "tok-1" }, { id: "tok-2" }],
              error: null,
            }),
          }),
        }),
      }),
    });

    const count = await revokeInviteTokens(mockSupabase as unknown as SupabaseClient, {
      companyId: "co-1",
    });
    expect(count).toBe(2);
  });

  it("revokes tokens for a specific email", async () => {
    const { revokeInviteTokens } = await import("@/lib/invite-hygiene.server");
    // Chain: from().update().eq().eq().eq().eq() — need 4 nested eq mocks
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              eq: vi.fn().mockResolvedValueOnce({ data: [{ id: "tok-3" }], error: null }),
            }),
          }),
        }),
      }),
    });

    const count = await revokeInviteTokens(mockSupabase as unknown as SupabaseClient, {
      companyId: "co-1",
      email: "user@example.com",
    });
    expect(count).toBe(1);
  });
});

describe("checkStepUpValid", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true when valid step-up exists", async () => {
    const { checkStepUpValid } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockReturnValueOnce({
            order: vi.fn().mockReturnValueOnce({
              limit: vi.fn().mockResolvedValueOnce({
                data: [{ expires_at: new Date(Date.now() + 600000).toISOString() }],
              }),
            }),
          }),
        }),
      }),
    });

    const valid = await checkStepUpValid(mockSupabase as unknown as SupabaseClient, {
      userId: "user-1",
    });
    expect(valid).toBe(true);
  });

  it("returns false when no valid step-up", async () => {
    const { checkStepUpValid } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockReturnValueOnce({
            order: vi
              .fn()
              .mockReturnValueOnce({ limit: vi.fn().mockResolvedValueOnce({ data: null }) }),
          }),
        }),
      }),
    });

    const valid = await checkStepUpValid(mockSupabase as unknown as SupabaseClient, {
      userId: "user-1",
    });
    expect(valid).toBe(false);
  });
});

describe("requireStepUp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws when step-up not confirmed", async () => {
    const { requireStepUp } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockReturnValueOnce({
            order: vi
              .fn()
              .mockReturnValueOnce({ limit: vi.fn().mockResolvedValueOnce({ data: null }) }),
          }),
        }),
      }),
    });

    await expect(
      requireStepUp(mockSupabase as unknown as SupabaseClient, {
        userId: "user-1",
        action: { action: "password_change" },
      }),
    ).rejects.toThrow("Re-authentication required");
  });
});

describe("listSessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists active sessions", async () => {
    const { listSessions } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          gte: vi.fn().mockReturnValueOnce({
            order: vi.fn().mockResolvedValueOnce({
              data: [{ id: "sess-1", user_id: "user-1", ip: "1.2.3.4" }],
            }),
          }),
        }),
      }),
    });

    const sessions = await listSessions(mockSupabase as unknown as SupabaseClient, {
      userId: "user-1",
    });
    expect(sessions).toHaveLength(1);
  });
});

describe("revokeSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("revokes own session", async () => {
    const { revokeSession } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          maybeSingle: vi.fn().mockResolvedValueOnce({ data: { user_id: "user-1" }, error: null }),
        }),
      }),
    });
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ error: null }) }),
    });

    const result = await revokeSession(mockSupabase as unknown as SupabaseClient, {
      sessionId: "sess-1",
      requestingUserId: "user-1",
    });

    expect(result.ok).toBe(true);
  });

  it("rejects revoking another user's session", async () => {
    const { revokeSession } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          maybeSingle: vi
            .fn()
            .mockResolvedValueOnce({ data: { user_id: "other-user" }, error: null }),
        }),
      }),
    });

    const result = await revokeSession(mockSupabase as unknown as SupabaseClient, {
      sessionId: "sess-1",
      requestingUserId: "user-1",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("not owned");
  });
});

describe("isSessionExpired", () => {
  it("detects expired session", async () => {
    const { isSessionExpired } = await import("@/lib/invite-hygiene.server");
    const oldDate = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();
    expect(isSessionExpired(oldDate)).toBe(true);
  });

  it("detects active session", async () => {
    const { isSessionExpired } = await import("@/lib/invite-hygiene.server");
    const recentDate = new Date(Date.now() - 1000).toISOString();
    expect(isSessionExpired(recentDate)).toBe(false);
  });
});

describe("isMfaEnforced / setMfaEnforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads MFA setting", async () => {
    const { isMfaEnforced } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          maybeSingle: vi.fn().mockResolvedValueOnce({ data: { mfa_required: true }, error: null }),
        }),
      }),
    });

    const enforced = await isMfaEnforced(mockSupabase as unknown as SupabaseClient, {
      companyId: "co-1",
    });
    expect(enforced).toBe(true);
  });

  it("toggles MFA", async () => {
    const { setMfaEnforcement } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      upsert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await setMfaEnforcement(mockSupabase as unknown as SupabaseClient, {
      companyId: "co-1",
      enabled: true,
      toggledBy: "admin-1",
    });

    expect(result.ok).toBe(true);
  });
});
