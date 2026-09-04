import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CONTENT_PERMISSION_KEYS,
  CONTENT_ROLE_PERMISSION_GRANTS,
  resolveContentAuthority,
} from "../../src/lib/content-authority.server";
import {
  requireCapability,
  CapabilityDeniedError,
  AuthorityUnavailableError,
} from "../../src/lib/require-capability.server";

const migrationSql = readFileSync(
  join(process.cwd(), "supabase/migrations/20260904090001_phase_b_content_role_permissions.sql"),
  "utf8",
);

/** Minimal supabase stub: table → rows, with query-error injection. */
function stubDb(tables: Record<string, unknown[]>, failTable?: string) {
  return {
    from(table: string) {
      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        maybeSingle() {
          if (failTable === table)
            return Promise.resolve({ data: null, error: { message: "injected" } });
          const rows = tables[table] ?? [];
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        },
        then(resolve: (r: unknown) => void) {
          if (failTable === table) return resolve({ data: null, error: { message: "injected" } });
          resolve({ data: tables[table] ?? [], error: null });
        },
      };
      return chain;
    },
  };
}

const OWNER = "11111111-1111-1111-1111-111111111111";
const EDITOR = "22222222-2222-2222-2222-222222222222";
const STAFF = "33333333-3333-3333-3333-333333333333";
const OUTSIDER = "44444444-4444-4444-4444-444444444444";
const COMPANY = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

function baseTables() {
  return {
    companies: [{ owner_id: OWNER }],
    company_members: [{ role: "content_editor" }, { role: "staff" }],
    user_roles: [{ role: "content_editor" }],
  };
}

describe("content authority matrix parity (TODO.md step 14)", () => {
  it("TS grants mirror the Phase B migration role_permissions exactly", () => {
    const grantBlock = migrationSql.slice(
      migrationSql.indexOf("INSERT INTO public.role_permissions"),
      migrationSql.indexOf("ON CONFLICT DO NOTHING;"),
    );
    const sqlGrants = new Set<string>();
    for (const m of grantBlock.matchAll(/\('([a-z_]+)'::public\.app_role,\s*'([a-z.]+)'\)/g)) {
      // owner is excluded: the resolver short-circuits via companies.owner_id
      // instead of relying on user_roles rows, so the TS matrix has no owner entry.
      if (m[1] !== "owner") sqlGrants.add(`${m[1]}:${m[2]}`);
    }
    const tsGrants = new Set<string>();
    for (const [role, keys] of Object.entries(CONTENT_ROLE_PERMISSION_GRANTS)) {
      for (const key of keys) tsGrants.add(`${role}:${key}`);
    }
    expect([...sqlGrants].sort()).toEqual([...tsGrants].sort());
    expect(sqlGrants.size).toBeGreaterThan(25);
  });

  it("covers all registered content keys exactly once across owner grants", () => {
    // owner implicitly holds everything; ensure the key list is the canonical 18
    expect(CONTENT_PERMISSION_KEYS).toHaveLength(18);
    expect(new Set(CONTENT_PERMISSION_KEYS).size).toBe(18);
  });

  it("denies publish/delete to every non-owner role in the TS matrix", () => {
    for (const [role, keys] of Object.entries(CONTENT_ROLE_PERMISSION_GRANTS)) {
      if (role === "staff") continue;
      expect(keys, role).not.toContain("pages.publish");
      expect(keys, role).not.toContain("posts.publish");
      expect(keys, role).not.toContain("pages.delete");
      expect(keys, role).not.toContain("posts.delete");
    }
    expect(CONTENT_ROLE_PERMISSION_GRANTS.staff).toEqual([]);
  });
});

describe("resolveContentAuthority (TODO.md step 14)", () => {
  it("owner short-circuits to every content permission", async () => {
    const auth = await resolveContentAuthority({
      supabase: stubDb(baseTables()),
      userId: OWNER,
      companyId: COMPANY,
    });
    expect(auth.isOwner).toBe(true);
    expect(auth.has("pages.publish")).toBe(true);
    expect(auth.has("seo.manage")).toBe(true);
    expect(auth.unavailable).toBe(false);
  });

  it("content_editor gets the draft vocabulary, scoped to membership", async () => {
    const auth = await resolveContentAuthority({
      supabase: stubDb(baseTables()),
      userId: EDITOR,
      companyId: COMPANY,
    });
    expect(auth.has("pages.edit")).toBe(true);
    expect(auth.has("media.upload")).toBe(true);
    expect(auth.has("pages.publish")).toBe(false);
    expect(auth.has("seo.manage")).toBe(false);
  });

  it("global role grant requires membership in the target company (DB+presence semantics)", async () => {
    // content_editor user_roles row exists globally, but the user has NO
    // membership in this company — the resolver denies where the DB alone
    // would grant, because presence in the tenant is the stricter contract.
    const auth = await resolveContentAuthority({
      supabase: stubDb({
        companies: [{ owner_id: OWNER }],
        company_members: [],
        user_roles: [{ role: "content_editor" }],
      }),
      userId: EDITOR,
      companyId: COMPANY,
    });
    expect(auth.isCompanyMember).toBe(false);
    expect(auth.has("pages.edit")).toBe(false);
  });

  it("member with a granted role in this company resolves the full draft vocabulary", async () => {
    const tables = baseTables();
    tables.company_members = [{ role: "content_editor" }];
    tables.user_roles = [{ role: "content_editor" }];
    const auth = await resolveContentAuthority({
      supabase: stubDb(tables),
      userId: EDITOR,
      companyId: COMPANY,
    });
    expect(auth.has("pages.edit")).toBe(true);
    expect(auth.has("media.upload")).toBe(true);
  });

  it("outsider (no membership, no roles) gets nothing", async () => {
    const auth = await resolveContentAuthority({
      supabase: stubDb({ companies: [{ owner_id: OWNER }], company_members: [], user_roles: [] }),
      userId: OUTSIDER,
      companyId: COMPANY,
    });
    expect(auth.has("media.read")).toBe(false);
    expect(auth.isCompanyMember).toBe(false);
  });

  it("fails closed on query errors", async () => {
    const auth = await resolveContentAuthority({
      supabase: stubDb(baseTables(), "company_members"),
      userId: EDITOR,
      companyId: COMPANY,
    });
    expect(auth.unavailable).toBe(true);
    expect(auth.has("pages.edit")).toBe(false);
  });
});

describe("requireCapability (TODO.md step 15)", () => {
  it("passes for an authorized capability and returns the authority", async () => {
    const auth = await requireCapability({
      supabase: stubDb(baseTables()),
      userId: EDITOR,
      companyId: COMPANY,
      capability: "pages.edit",
    });
    expect(auth.has("pages.edit")).toBe(true);
  });

  it("denies with a generic 403 that hides capability names", async () => {
    try {
      await requireCapability({
        supabase: stubDb(baseTables()),
        userId: EDITOR,
        companyId: COMPANY,
        capability: "pages.publish",
      });
      expect.unreachable("should have denied");
    } catch (error) {
      expect(error).toBeInstanceOf(CapabilityDeniedError);
      expect((error as CapabilityDeniedError).status).toBe(403);
      expect((error as Error).message).not.toContain("pages.publish");
      expect((error as Error).message).toMatch(/access/i);
    }
  });

  it("denies staff attempting media upload", async () => {
    const tables = baseTables();
    tables.company_members = [{ role: "staff" }];
    tables.user_roles = [{ role: "staff" }];
    await expect(
      requireCapability({
        supabase: stubDb(tables),
        userId: STAFF,
        companyId: COMPANY,
        capability: "media.upload",
      }),
    ).rejects.toBeInstanceOf(CapabilityDeniedError);
  });

  it("maps authority-unavailable to a fail-closed 503, not a silent pass", async () => {
    await expect(
      requireCapability({
        supabase: stubDb(baseTables(), "user_roles"),
        userId: EDITOR,
        companyId: COMPANY,
        capability: "pages.edit",
      }),
    ).rejects.toBeInstanceOf(AuthorityUnavailableError);
  });
});
