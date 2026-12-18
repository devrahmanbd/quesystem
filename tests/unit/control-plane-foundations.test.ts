import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  assertSuperAdmin,
  getSuperAdminAccess,
  isSuperAdminEmail,
  type SuperAdminContext,
} from "@/lib/control-plane/super-admin.server";
import {
  AdminAuditError,
  isValidAdminAuditAction,
  recordAdminAudit,
  redactAdminAuditMetadata,
} from "@/lib/control-plane/admin-audit.server";
import {
  idSchema,
  ilikePattern,
  pageInputSchema,
  pageRange,
  paginatedResult,
} from "@/lib/control-plane/pagination";

/**
 * Wave 1 control-plane foundations: the unified super-admin boundary,
 * fail-closed admin audit, and the server-pagination contract. Behaviour
 * tests with structural mocks; source pins for the wiring Wave 1 changed.
 */

function ctx(opts: {
  role?: boolean;
  roleError?: boolean;
  email?: string | null;
  aal?: string;
}): SuperAdminContext {
  return {
    userId: "00000000-0000-4000-8000-000000000001",
    claims: { aal: opts.aal ?? "aal2", session_id: "s1", role: "authenticated" },
    supabase: {
      rpc: vi.fn(async () => ({
        data: opts.role ?? true,
        error: opts.roleError ? { message: "boom" } : null,
      })),
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { email: opts.email === undefined ? "admin@qubickle.com" : opts.email } },
        })),
      },
    },
  } as unknown as SuperAdminContext;
}

describe("super-admin boundary", () => {
  it("allowlist is case-insensitive and closed", () => {
    expect(isSuperAdminEmail("Admin@Qubickle.com")).toBe(true);
    expect(isSuperAdminEmail("admin@test.local")).toBe(false);
    expect(isSuperAdminEmail(null)).toBe(false);
    expect(isSuperAdminEmail(undefined)).toBe(false);
  });

  it("eligible + AAL2 is admin; eligible + AAL1 needs MFA", async () => {
    await expect(getSuperAdminAccess(ctx({}))).resolves.toEqual({
      eligible: true,
      isAdmin: true,
      mfaRequired: false,
    });
    await expect(getSuperAdminAccess(ctx({ aal: "aal1" }))).resolves.toEqual({
      eligible: true,
      isAdmin: false,
      mfaRequired: true,
    });
  });

  it("role without allowlist, allowlist without role, and RPC errors all deny", async () => {
    const denied = { eligible: false, isAdmin: false, mfaRequired: false };
    await expect(getSuperAdminAccess(ctx({ email: "mallory@example.com" }))).resolves.toEqual(
      denied,
    );
    await expect(getSuperAdminAccess(ctx({ role: false }))).resolves.toEqual(denied);
    await expect(getSuperAdminAccess(ctx({ roleError: true }))).resolves.toEqual(denied);
    await expect(getSuperAdminAccess(ctx({ email: null }))).resolves.toEqual(denied);
  });

  it("assertSuperAdmin throws on AAL1 even for an eligible admin", async () => {
    await expect(assertSuperAdmin(ctx({ aal: "aal1" }))).rejects.toThrow(/AAL2/);
    await expect(assertSuperAdmin(ctx({ email: "mallory@example.com" }))).rejects.toBeInstanceOf(
      Response,
    );
    await expect(assertSuperAdmin(ctx({}))).resolves.toBeUndefined();
  });

  it("admin + platform-settings functions use the common guard; settings require AAL2", () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
    const admin = read("src/lib/admin.functions.ts");
    expect(admin).toContain('from "@/lib/control-plane/super-admin.server"');
    expect(admin).not.toContain("ADMIN_EMAIL_WHITELIST");
    expect(admin).toContain("recordAdminAudit(context.supabase");
    const settings = read("src/lib/platform-settings.functions.ts");
    expect(settings).toContain('from "@/lib/control-plane/super-admin.server"');
    expect(settings.match(/requireAal2/g)?.length).toBeGreaterThanOrEqual(6);
    expect(settings).not.toContain(".middleware([requireSupabaseAuth, requireActiveSession])");
  });
});

describe("admin audit writer", () => {
  it("validates dotted action names", () => {
    expect(isValidAdminAuditAction("tenant.suspend")).toBe(true);
    expect(isValidAdminAuditAction("tenant.plan_change")).toBe(true);
    expect(isValidAdminAuditAction("suspend")).toBe(false);
    expect(isValidAdminAuditAction("Tenant.Suspend")).toBe(false);
    expect(isValidAdminAuditAction("tenant.suspend ")).toBe(false);
  });

  it("drops secret-shaped metadata keys, keeps the rest", () => {
    expect(
      redactAdminAuditMetadata({
        company_id: "c1",
        reason: "abuse",
        smtp_password: "x",
        api_key: "y",
        access_token: "z",
      }),
    ).toEqual({ company_id: "c1", reason: "abuse" });
    expect(redactAdminAuditMetadata(null)).toEqual({});
  });

  it("inserts the audit_log row shape", async () => {
    const insert = vi.fn(async () => ({ error: null }));
    const supabase = { from: vi.fn(() => ({ insert })) };
    await recordAdminAudit(supabase as never, {
      actorId: "a1",
      action: "tenant.suspend",
      targetType: "company",
      targetId: "c1",
      metadata: { reason: "abuse" },
    });
    expect(supabase.from).toHaveBeenCalledWith("audit_log");
    expect(insert).toHaveBeenCalledWith({
      actor_id: "a1",
      action: "tenant.suspend",
      target_type: "company",
      target_id: "c1",
      metadata: { reason: "abuse" },
    });
  });

  it("fails closed on insert error and on invalid action", async () => {
    const failing = { from: () => ({ insert: async () => ({ error: { message: "rls" } }) }) };
    await expect(
      recordAdminAudit(failing as never, {
        actorId: "a1",
        action: "tenant.suspend",
        targetType: "company",
        targetId: "c1",
      }),
    ).rejects.toBeInstanceOf(AdminAuditError);
    const ok = { from: () => ({ insert: async () => ({ error: null }) }) };
    await expect(
      recordAdminAudit(ok as never, {
        actorId: "a1",
        action: "nope",
        targetType: "company",
        targetId: "c1",
      }),
    ).rejects.toBeInstanceOf(AdminAuditError);
  });
});

describe("pagination contract", () => {
  it("defaults and bounds page input", () => {
    expect(pageInputSchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(pageInputSchema.parse({ page: 3, pageSize: 100, search: " acme " })).toEqual({
      page: 3,
      pageSize: 100,
      search: "acme",
    });
    expect(() => pageInputSchema.parse({ pageSize: 101 })).toThrow();
    expect(() => pageInputSchema.parse({ page: 0 })).toThrow();
  });

  it("range and envelope math", () => {
    expect(pageRange({ page: 1, pageSize: 25 })).toEqual({ from: 0, to: 24 });
    expect(pageRange({ page: 3, pageSize: 25 })).toEqual({ from: 50, to: 74 });
    expect(paginatedResult(["a"], 51, { page: 3, pageSize: 25 })).toEqual({
      rows: ["a"],
      total: 51,
      page: 3,
      pageSize: 25,
      pageCount: 3,
    });
    expect(paginatedResult([], 0, { page: 1, pageSize: 25 }).pageCount).toBe(1);
  });

  it("escapes ilike metacharacters and or-filter grammar", () => {
    expect(ilikePattern("acme")).toBe("%acme%");
    expect(ilikePattern("  ")).toBeNull();
    expect(ilikePattern(undefined)).toBeNull();
    expect(ilikePattern("50%_off\\x")).toBe("%50\\%\\_off\\\\x%");
    expect(ilikePattern("a,b(c)")).toBe("%a\\,b\\(c\\)%");
  });

  it("idSchema accepts Postgres uuid shapes zod .uuid() rejects, rejects non-ids", () => {
    // Seeded/imported ids (Wave 5 disposable user-detail defect).
    expect(idSchema.parse("44444444-4444-4444-4444-444444444444")).toBe(
      "44444444-4444-4444-4444-444444444444",
    );
    expect(idSchema.parse("00000000-0000-4000-8000-000000000001")).toBeTruthy();
    expect(() => idSchema.parse("not-a-uuid")).toThrow();
    expect(() => idSchema.parse("44444444-4444-4444-4444-44444444444g")).toThrow();
  });

  it("control-plane business errors are Error, never Response (useServerFn resolves Response as success)", () => {
    const files = readdirSync(join(process.cwd(), "src/lib")).filter((f) =>
      /^control-.*\.functions\.ts$/.test(f),
    );
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const src = readFileSync(join(process.cwd(), "src/lib", f), "utf8");
      expect(src, f).not.toContain("throw new Response");
    }
  });
});
