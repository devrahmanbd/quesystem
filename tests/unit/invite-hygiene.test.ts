import { describe, it, expect, vi, beforeEach } from "vitest";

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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockResolvedValueOnce({ data: null, count: 5 }) }) }),
    });
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await issueInviteToken(mockSupabase as any, {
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockResolvedValueOnce({ data: null, count: 20 }) }) }),
    });

    const result = await issueInviteToken(mockSupabase as any, {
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockResolvedValueOnce({ data: null, count: 3 }) }) }),
    });
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: { message: "unique violation" } }),
    });

    const result = await issueInviteToken(mockSupabase as any, {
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
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("accepts a valid token", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();
    const tokenHash = hashInviteToken(rawToken);

    // Find token
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: "tok-1", company_id: "co-1", email: "test@example.com", role: "member", single_use: true, consumed: false, revoked: false, expires_at: new Date(Date.now() + 3600000).toISOString(), issued_by: "admin-1" }, error: null }) }) }),
    });
    // Check existing member
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: null, error: null }) }) }) }),
    });
    // Mark consumed (atomic conditional update returning the row)
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({
        eq: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              gt: vi.fn().mockReturnValueOnce({
                select: vi.fn().mockResolvedValueOnce({ data: [{ id: "tok-1" }], error: null }),
              }),
            }),
          }),
        }),
      }),
    });
    // Add member
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(true);
    expect(result.reason).toBeUndefined();
  });

  it("rejects consumed token", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { consumed: true, revoked: false, expires_at: new Date(Date.now() + 3600000).toISOString() }, error: null }) }) }),
    });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("already been used");
  });

  it("rejects expired token", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { consumed: false, revoked: false, expires_at: new Date(Date.now() - 3600000).toISOString() }, error: null }) }) }),
    });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("expired");
  });

  it("rejects revoked token", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { consumed: false, revoked: true, expires_at: new Date(Date.now() + 3600000).toISOString() }, error: null }) }) }),
    });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("revoked");
  });

  it("rejects email mismatch", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { company_id: "co-1", email: "correct@example.com", consumed: false, revoked: false, expires_at: new Date(Date.now() + 3600000).toISOString() }, error: null }) }) }),
    });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "wrong@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("different email");
  });

  it("rejects if already a member", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { company_id: "co-1", email: "test@example.com", consumed: false, revoked: false, expires_at: new Date(Date.now() + 3600000).toISOString() }, error: null }) }) }),
    });
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: "member-1" }, error: null }) }) }) }),
    });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("already a member");
  });

  it("rolls back consumed flag if member insert fails", async () => {
    const { acceptInviteToken, generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: "tok-1", company_id: "co-1", email: "test@example.com", role: "member", consumed: false, revoked: false, expires_at: new Date(Date.now() + 3600000).toISOString(), issued_by: "admin-1" }, error: null }) }) }),
      })
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: null, error: null }) }) }) }),
      })
      .mockReturnValueOnce({
        update: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              eq: vi.fn().mockReturnValueOnce({
                gt: vi.fn().mockReturnValueOnce({
                  select: vi.fn().mockResolvedValueOnce({ data: [{ id: "tok-1" }], error: null }),
                }),
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        insert: vi.fn().mockResolvedValueOnce({ error: { message: "member insert failed" } }),
      })
      .mockReturnValueOnce({
        update: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ error: null }) }),
        }),
      });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("Failed to add");
  });
  it("rejects when a concurrent accept wins the consume race", async () => {
    const { acceptInviteToken, generateInviteToken } = await import("@/lib/invite-hygiene.server");
    const rawToken = generateInviteToken();

    mockSupabase.from
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { id: "tok-1", company_id: "co-1", email: "test@example.com", role: "member", consumed: false, revoked: false, expires_at: new Date(Date.now() + 3600000).toISOString(), issued_by: "admin-1" }, error: null }) }) }),
      })
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: null, error: null }) }) }) }),
      })
      .mockReturnValueOnce({
        // Atomic consume updates zero rows: another accept landed first.
        update: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({
            eq: vi.fn().mockReturnValueOnce({
              eq: vi.fn().mockReturnValueOnce({
                gt: vi.fn().mockReturnValueOnce({
                  select: vi.fn().mockResolvedValueOnce({ data: [], error: null }),
                }),
              }),
            }),
          }),
        }),
      });

    const result = await acceptInviteToken(mockSupabase as any, {
      rawToken,
      acceptingUserId: "user-uuid",
      acceptingEmail: "test@example.com",
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("already been used");
  });
});

describe("revokeInviteTokens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("revokes all unconsumed tokens for a company", async () => {
    const { revokeInviteTokens } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ data: [{ id: "tok-1" }, { id: "tok-2" }], error: null }) }) }) }),
    });

    const count = await revokeInviteTokens(mockSupabase as any, { companyId: "co-1" });
    expect(count).toBe(2);
  });

  it("revokes tokens for a specific email", async () => {
    const { revokeInviteTokens } = await import("@/lib/invite-hygiene.server");
    // Chain: from().update().eq().eq().eq().eq() — need 4 nested eq mocks
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ data: [{ id: "tok-3" }], error: null }) }) }) }) }),
    });

    const count = await revokeInviteTokens(mockSupabase as any, {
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockReturnValueOnce({ order: vi.fn().mockReturnValueOnce({ limit: vi.fn().mockResolvedValueOnce({ data: [{ expires_at: new Date(Date.now() + 600000).toISOString() }] }) }) }) }) }),
    });

    const valid = await checkStepUpValid(mockSupabase as any, { userId: "user-1" });
    expect(valid).toBe(true);
  });

  it("returns false when no valid step-up", async () => {
    const { checkStepUpValid } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockReturnValueOnce({ order: vi.fn().mockReturnValueOnce({ limit: vi.fn().mockResolvedValueOnce({ data: null }) }) }) }) }),
    });

    const valid = await checkStepUpValid(mockSupabase as any, { userId: "user-1" });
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockReturnValueOnce({ order: vi.fn().mockReturnValueOnce({ limit: vi.fn().mockResolvedValueOnce({ data: null }) }) }) }) }),
    });

    await expect(
      requireStepUp(mockSupabase as any, {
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ gte: vi.fn().mockReturnValueOnce({ order: vi.fn().mockResolvedValueOnce({ data: [{ id: "sess-1", user_id: "user-1", ip: "1.2.3.4" }] }) }) }) }),
    });

    const sessions = await listSessions(mockSupabase as any, { userId: "user-1" });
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { user_id: "user-1" }, error: null }) }) }),
    });
    mockSupabase.from.mockReturnValueOnce({
      update: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockResolvedValueOnce({ error: null }) }),
    });

    const result = await revokeSession(mockSupabase as any, {
      sessionId: "sess-1",
      requestingUserId: "user-1",
    });

    expect(result.ok).toBe(true);
  });

  it("rejects revoking another user's session", async () => {
    const { revokeSession } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { user_id: "other-user" }, error: null }) }) }),
    });

    const result = await revokeSession(mockSupabase as any, {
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
      select: vi.fn().mockReturnValueOnce({ eq: vi.fn().mockReturnValueOnce({ maybeSingle: vi.fn().mockResolvedValueOnce({ data: { mfa_required: true }, error: null }) }) }),
    });

    const enforced = await isMfaEnforced(mockSupabase as any, { companyId: "co-1" });
    expect(enforced).toBe(true);
  });

  it("toggles MFA", async () => {
    const { setMfaEnforcement } = await import("@/lib/invite-hygiene.server");
    mockSupabase.from.mockReturnValueOnce({
      upsert: vi.fn().mockResolvedValueOnce({ error: null }),
    });

    const result = await setMfaEnforcement(mockSupabase as any, {
      companyId: "co-1",
      enabled: true,
      toggledBy: "admin-1",
    });

    expect(result.ok).toBe(true);
  });
});
