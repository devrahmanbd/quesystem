/**
 * WS30 — authorization-gates suite (launch gate: authorization-gates).
 *
 * The permission model as implemented, exercised at the layers where it
 * actually lives:
 *
 *  1. Company access (`src/lib/company-access.ts`) — the single source of
 *     truth for "may this caller act on this company?": owner / member /
 *     super_admin admitted; foreign owners, outsiders and non-owner staff
 *     denied at the gates that require ownership. An RPC error from
 *     `is_company_member` must never be read as "allowed".
 *  2. The content permission matrix (`content-authority.server.ts`) —
 *     role grants require membership in the target company; staff holds
 *     nothing; publish/delete are owner-only short-circuits.
 *
 * The DB-level half of this gate (RLS policies, the protected reschedule
 * RPC's indistinguishable not-found, helper-grant posture) is proven by
 * tests/security/*.local.sql under the disposable harness and by
 * tests/e2e/rls-regression.spec.ts; this suite composes with
 * company-access.test.ts, content-authority.test.ts and
 * reschedule-offered-slots.test.ts in the runner's gate mapping rather
 * than duplicating them.
 */
import { describe, expect, it, vi } from "vitest";
import {
  ForbiddenError,
  isCompanyMember,
  requireCompanyAccess,
  requireCompanyOwner,
  resolveCallerCompanyId,
  resolveOwnedCompanyId,
} from "@/lib/company-access";
import { CONTENT_PERMISSION_KEYS, evaluateContentCapability } from "@/lib/content-authority.server";

type Scenario = {
  ownedCompanyId?: string;
  memberCompanyId?: string;
  /** Company the is_company_member RPC vouches for (defaults to memberCompanyId). */
  rpcMemberCompanyId?: string;
  superAdmin?: boolean;
  memberRpc?: boolean | "error";
};

interface MockChain {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
}

/** Chainable supabase stub resolving per-table from the scenario. */
function mockSupabase(s: Scenario) {
  const from = vi.fn((table: string) => {
    const values: unknown[] = [];
    const chain: MockChain = {
      select: vi.fn(() => chain),
      eq: vi.fn((_col: string, val: unknown) => {
        values.push(val);
        return chain;
      }),
      insert: vi.fn(() => chain),
      update: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => {
        // Call sites eq() on different columns: an eq value that names a
        // company is an id filter; anything else is an owner/user filter.
        const idFilters = values.filter(
          (v): v is string => typeof v === "string" && v.startsWith("company-"),
        );
        if (table === "companies") {
          const hit =
            !!s.ownedCompanyId && (idFilters.length === 0 || idFilters.includes(s.ownedCompanyId));
          return { data: hit ? { id: s.ownedCompanyId } : null };
        }
        if (table === "company_members") {
          const hit =
            !!s.memberCompanyId &&
            (idFilters.length === 0 || idFilters.includes(s.memberCompanyId));
          return {
            data: hit ? { user_id: "user", company_id: s.memberCompanyId } : null,
          };
        }
        return { data: null };
      }),
    };
    return chain;
  });
  const rpc = vi.fn(async (name: string, _args?: unknown) => {
    if (name === "is_company_member") {
      if (s.memberRpc === "error") return { data: null, error: new Error("rpc down") };
      // The real RPC is per-company: it vouches only for its own company.
      const vouched = s.rpcMemberCompanyId ?? s.memberCompanyId;
      const args = (rpc.mock.calls.at(-1)?.[1] ?? {}) as { _company?: string };
      return { data: !!vouched && args._company === vouched, error: null };
    }
    if (name === "has_role") return { data: s.superAdmin ?? false, error: null };
    return { data: null, error: new Error(`unexpected rpc ${name}`) };
  });
  return { from, rpc };
}

const A = "company-a";
const B = "company-b";

describe("authorization-gates: company access", () => {
  it("admits the owner to their own company and denies them the foreign one", async () => {
    const sb = mockSupabase({ ownedCompanyId: A });
    await expect(requireCompanyAccess(sb, "owner-a", A)).resolves.toBeUndefined();
    await expect(requireCompanyAccess(sb, "owner-a", B)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("admits a staff member to their company and denies them any other", async () => {
    const sb = mockSupabase({ memberCompanyId: A });
    await expect(requireCompanyAccess(sb, "staff-a", A)).resolves.toBeUndefined();
    await expect(requireCompanyAccess(sb, "staff-a", B)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("admits a super_admin to any company", async () => {
    const sb = mockSupabase({ superAdmin: true });
    await expect(requireCompanyAccess(sb, "root", B)).resolves.toBeUndefined();
    await expect(requireCompanyOwner(sb, "root", B)).resolves.toBeUndefined();
  });

  it("denies an outsider everywhere", async () => {
    const sb = mockSupabase({});
    await expect(requireCompanyAccess(sb, "outsider", A)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(isCompanyMember(sb, "outsider", A)).resolves.toBe(false);
  });

  it("owner-only gate: a non-owner staff member is denied even in their own company", async () => {
    const sb = mockSupabase({ memberCompanyId: A });
    await expect(requireCompanyOwner(sb, "staff-a", A)).rejects.toBeInstanceOf(ForbiddenError);
    const owner = mockSupabase({ ownedCompanyId: A });
    await expect(requireCompanyOwner(owner, "owner-a", A)).resolves.toBeUndefined();
  });

  it("an is_company_member RPC error is never read as allowed", async () => {
    const sb = mockSupabase({ memberRpc: "error" });
    await expect(isCompanyMember(sb, "user", A)).resolves.toBe(false);
    await expect(requireCompanyAccess(sb, "user", A)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a definitive RPC true admits even when the fallback tables are empty", async () => {
    const sb = mockSupabase({ rpcMemberCompanyId: A });
    await expect(isCompanyMember(sb, "user", A)).resolves.toBe(true);
  });

  it("resolvers: owner resolves owned, member resolves member company, outsider throws", async () => {
    await expect(resolveCallerCompanyId(mockSupabase({ ownedCompanyId: A }), "o")).resolves.toBe(A);
    await expect(resolveCallerCompanyId(mockSupabase({ memberCompanyId: B }), "s")).resolves.toBe(
      B,
    );
    await expect(resolveCallerCompanyId(mockSupabase({}), "x")).rejects.toThrow();
  });

  it("the owner-only resolver denies a staff member (no owned company)", async () => {
    const sb = mockSupabase({ memberCompanyId: A });
    await expect(resolveOwnedCompanyId(sb, "staff-a")).rejects.toThrow(
      "No company found for this account.",
    );
  });
});

describe("authorization-gates: permission grants require membership", () => {
  it("staff holds no content permission, member or not", () => {
    for (const key of CONTENT_PERMISSION_KEYS) {
      expect(evaluateContentCapability("staff", key, { isMember: true })).toBe(false);
      expect(evaluateContentCapability("staff", key, { isMember: false })).toBe(false);
    }
  });

  it("publish and delete are owner-only: every non-owner role is denied", () => {
    for (const role of ["workspace_admin", "content_editor", "marketing_manager"] as const) {
      expect(evaluateContentCapability(role, "posts.publish", { isMember: true })).toBe(false);
      expect(evaluateContentCapability(role, "posts.delete", { isMember: true })).toBe(false);
    }
    expect(evaluateContentCapability("owner", "posts.publish", { isMember: true })).toBe(true);
    expect(evaluateContentCapability("super_admin", "posts.delete", { isMember: true })).toBe(true);
  });

  it("a role grant does not travel across tenants: non-members get nothing", () => {
    expect(evaluateContentCapability("content_editor", "pages.read", { isMember: false })).toBe(
      false,
    );
    expect(evaluateContentCapability("workspace_admin", "media.delete", { isMember: false })).toBe(
      false,
    );
    expect(evaluateContentCapability("content_editor", "pages.read", { isMember: true })).toBe(
      true,
    );
  });
});
