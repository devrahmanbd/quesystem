import { describe, expect, it, vi } from "vitest";
import { ForbiddenError, requireCompanyAccess } from "@/lib/company-access";

function emptyQuery() {
  const chain: any = {};
  chain.select = vi.fn(() => chain);
  chain.eq = vi.fn(() => chain);
  chain.maybeSingle = vi.fn(async () => ({ data: null }));
  return chain;
}

describe("requireCompanyAccess", () => {
  it("fails closed when membership and fallback ownership lookups do not authorize the caller", async () => {
    const companies = emptyQuery();
    const members = emptyQuery();
    const supabase = {
      rpc: vi.fn(async (name: string) => {
        if (name === "is_company_member") return { data: false, error: null };
        if (name === "has_role") return { data: false, error: null };
        return { data: null, error: new Error("unexpected rpc") };
      }),
      from: vi.fn((table: string) => (table === "companies" ? companies : members)),
    };

    await expect(requireCompanyAccess(supabase, "user-a", "company-b")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});
