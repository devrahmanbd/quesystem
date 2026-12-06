import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SECURITY_EVENTS,
  SECURITY_SEVERITY,
  logSecurityEvent,
} from "../../src/lib/security-events.server";

describe("Security Events Library", () => {
  it("boundPayload truncates large payloads to protect storage", async () => {
    const largeData = "A".repeat(10000);
    const sb = {
      from: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ error: null }),
    };

    await logSecurityEvent(sb as unknown as SupabaseClient, {
      tenantId: "00000000-0000-0000-0000-000000000001",
      event: SECURITY_EVENTS.CROSS_TENANT_READ_ATTEMPT,
      severity: SECURITY_SEVERITY.HIGH,
      payload: { data: largeData },
    });

    const insertCall = sb.insert.mock.calls[0][0];
    expect(JSON.stringify(insertCall.payload).length).toBeLessThan(9000);
    expect(insertCall.payload.data).toContain("[truncated]");
  });

  it("sanitizeIp handles IPv4 and IPv6 correctly", async () => {
    const sb = {
      from: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ error: null }),
    };

    await logSecurityEvent(sb as unknown as SupabaseClient, {
      tenantId: "00000000-0000-0000-0000-000000000001",
      event: SECURITY_EVENTS.SIGNIN_FAILED_BURST,
      severity: SECURITY_SEVERITY.WARNING,
      ip: "127.0.0.1",
    });

    expect(sb.insert.mock.calls[0][0].ip).toBe("127.0.0.1");

    // IPv6 in expanded form is nullified; compressed form (::1) is allowed
    await logSecurityEvent(sb as unknown as SupabaseClient, {
      tenantId: "00000000-0000-0000-0000-000000000001",
      event: SECURITY_EVENTS.SIGNIN_FAILED_BURST,
      severity: SECURITY_SEVERITY.WARNING,
      ip: "::1",
    });
    expect(sb.insert.mock.calls[1][0].ip).toBe("::1");
  });

  it("sanitizeIp handles IPv6 correctly", async () => {
    const sb = {
      from: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ error: null }),
    };

    await logSecurityEvent(sb as unknown as SupabaseClient, {
      tenantId: "00000000-0000-0000-0000-000000000001",
      event: SECURITY_EVENTS.SIGNIN_FAILED_BURST,
      severity: SECURITY_SEVERITY.WARNING,
      ip: "::1",
    });

    expect(sb.insert.mock.calls[0][0].ip).toBe("::1");
  });

  it("chain_hash is a placeholder until Phase 28 fills it", async () => {
    const sb = {
      from: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ error: null }),
    };

    await logSecurityEvent(sb as unknown as SupabaseClient, {
      tenantId: "00000000-0000-0000-0000-000000000001",
      event: SECURITY_EVENTS.WEBHOOK_SIGNATURE_INVALID,
      severity: SECURITY_SEVERITY.CRITICAL,
    });

    const hash = sb.insert.mock.calls[0][0].chain_hash;
    // Phase 13 reserves the column; Phase 28 populates the chain.
    expect(hash).toBeNull();
  });
});
