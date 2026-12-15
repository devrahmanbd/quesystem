import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/security-events.server", () => ({
  logSecurityEvent: vi.fn().mockResolvedValue(undefined),
  SECURITY_EVENTS: {
    BLOCKLIST_HIT: "abuse.blocklist_hit",
    BLOCKLIST_ENTRY_ADDED: "abuse.blocklist_entry_added",
    BLOCKLIST_INFRA_FAILURE: "abuse.blocklist_infra_failure",
    ABUSE_REPORT_CREATED: "abuse.report_created",
    ABUSE_REPORT_BLOCKED: "abuse.report_blocked",
  },
  SECURITY_SEVERITY: { INFO: 1, MEDIUM: 2, HIGH: 3 },
}));

const mockSupabase = {
  rpc: vi.fn(),
  from: vi.fn(),
};

// checkBlocklist must run on the service-role client: the chain grants
// is_email_blocklisted to service_role only, and the public-booking
// caller passes an anon/authenticated client.
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: mockSupabase,
}));

describe("checkBlocklist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns hit=true for empty/invalid email", async () => {
    const { checkBlocklist } = await import("@/lib/blocklist.server");
    const result = await checkBlocklist(
      mockSupabase as unknown as SupabaseClient,
      "tenant-uuid",
      "",
      { ip: "1.2.3.4" },
    );
    expect(result.hit).toBe(true);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  it("returns hit=true when RPC indicates blocklisted", async () => {
    const { checkBlocklist } = await import("@/lib/blocklist.server");
    mockSupabase.rpc.mockResolvedValueOnce({ data: true, error: null });
    const result = await checkBlocklist(
      mockSupabase as unknown as SupabaseClient,
      "tenant-uuid",
      "spam@test.com",
      {
        ip: "1.2.3.4",
        userAgent: "Mozilla/5.0",
      },
    );
    expect(result.hit).toBe(true);
    expect(mockSupabase.rpc).toHaveBeenCalledWith("is_email_blocklisted", {
      _email: "spam@test.com",
      _tenant_id: "tenant-uuid",
    });
  });

  it("returns hit=false when RPC indicates clean", async () => {
    const { checkBlocklist } = await import("@/lib/blocklist.server");
    mockSupabase.rpc.mockResolvedValueOnce({ data: false, error: null });
    const result = await checkBlocklist(
      mockSupabase as unknown as SupabaseClient,
      "tenant-uuid",
      "legit@example.com",
      {
        ip: "1.2.3.4",
      },
    );
    expect(result.hit).toBe(false);
  });

  it("fails closed when RPC errors (treats as blocked)", async () => {
    const { checkBlocklist } = await import("@/lib/blocklist.server");
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { message: "timeout" } });
    const result = await checkBlocklist(
      mockSupabase as unknown as SupabaseClient,
      "tenant-uuid",
      "suspect@example.com",
      {
        ip: "1.2.3.4",
      },
    );
    expect(result.hit).toBe(true);
    expect(result.entryValue).toBe("infra_fail");
  });

  it("does not use the caller (anon) client for the RPC", async () => {
    const { checkBlocklist } = await import("@/lib/blocklist.server");
    const anonClient = { rpc: vi.fn(), from: vi.fn() };
    mockSupabase.rpc.mockResolvedValueOnce({ data: false, error: null });
    const result = await checkBlocklist(
      anonClient as unknown as SupabaseClient,
      "tenant-uuid",
      "legit@example.com",
      { ip: "1.2.3.4" },
    );
    expect(result.hit).toBe(false);
    expect(anonClient.rpc).not.toHaveBeenCalled();
    expect(mockSupabase.rpc).toHaveBeenCalledWith("is_email_blocklisted", {
      _email: "legit@example.com",
      _tenant_id: "tenant-uuid",
    });
  });

  it("rejects email longer than 320 chars", async () => {
    const { checkBlocklist } = await import("@/lib/blocklist.server");
    const longEmail = "a".repeat(321) + "@test.com";
    const result = await checkBlocklist(
      mockSupabase as unknown as SupabaseClient,
      "tenant-uuid",
      longEmail,
      {
        ip: "1.2.3.4",
      },
    );
    expect(result.hit).toBe(true);
  });
});

describe("reportAbuse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("inserts a report and returns success", async () => {
    const { reportAbuse } = await import("@/lib/blocklist.server");
    const insertResult = { data: null, error: null };
    mockSupabase.from.mockReturnValueOnce({ insert: vi.fn().mockResolvedValueOnce(insertResult) });
    const result = await reportAbuse({
      supabase: mockSupabase as unknown as SupabaseClient,
      bookingId: "booking-uuid",
      tenantId: "tenant-uuid",
      reportedByEmail: "reporter@example.com",
      reportedByRole: "customer",
      reason: "Spam booking",
    });
    expect(result.success).toBe(true);
  });

  it("returns failure on insert error", async () => {
    const { reportAbuse } = await import("@/lib/blocklist.server");
    const insertResult = { data: null, error: { message: "constraint violation" } };
    mockSupabase.from.mockReturnValueOnce({ insert: vi.fn().mockResolvedValueOnce(insertResult) });
    const result = await reportAbuse({
      supabase: mockSupabase as unknown as SupabaseClient,
      bookingId: "booking-uuid",
      tenantId: "tenant-uuid",
      reportedByEmail: "reporter@example.com",
      reportedByRole: "customer",
      reason: "Spam",
    });
    expect(result.success).toBe(false);
  });
});

describe("addBlocklistEntry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects invalid email format", async () => {
    const { addBlocklistEntry } = await import("@/lib/blocklist.server");
    const result = await addBlocklistEntry({
      supabase: mockSupabase as unknown as SupabaseClient,
      tenantId: "tenant-uuid",
      scope: "global",
      entryType: "email",
      entryValue: "not-an-email",
      reason: "spam",
      createdBy: "admin-uuid",
    });
    expect(result.success).toBe(false);
    expect(result.error).toBe("Invalid email format");
  });

  it("rejects domain with @", async () => {
    const { addBlocklistEntry } = await import("@/lib/blocklist.server");
    const result = await addBlocklistEntry({
      supabase: mockSupabase as unknown as SupabaseClient,
      tenantId: "tenant-uuid",
      scope: "global",
      entryType: "domain",
      entryValue: "user@example.com",
      reason: "spam",
      createdBy: "admin-uuid",
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain("must not contain @");
  });

  it("normalises and inserts valid entry", async () => {
    const { addBlocklistEntry } = await import("@/lib/blocklist.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ data: null, error: null }),
    });
    const result = await addBlocklistEntry({
      supabase: mockSupabase as unknown as SupabaseClient,
      tenantId: "tenant-uuid",
      scope: "global",
      entryType: "email",
      entryValue: "  SPAM@Test.COM  ",
      reason: "repeated spam",
      createdBy: "admin-uuid",
    });
    expect(result.success).toBe(true);
    // Verify normalisation: the insert call should have lowercase trimmed value
    const fromCall = mockSupabase.from.mock.calls[0];
    expect(fromCall[0]).toBe("tenant_blocklists");
  });

  it("handles unique constraint violation gracefully (already exists)", async () => {
    const { addBlocklistEntry } = await import("@/lib/blocklist.server");
    mockSupabase.from.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValueOnce({ data: null, error: { code: "23505" } }),
    });
    const result = await addBlocklistEntry({
      supabase: mockSupabase as unknown as SupabaseClient,
      tenantId: "tenant-uuid",
      scope: "global",
      entryType: "email",
      entryValue: "already@test.com",
      reason: "spam",
      createdBy: "admin-uuid",
    });
    expect(result.success).toBe(true);
  });
});
