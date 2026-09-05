/**
 * Content authority resolution (TODO.md step 14, 2026-09-04).
 *
 * Server-side mirror of the Phase B permission matrix landed in
 * `supabase/migrations/20260904090001_phase_b_content_role_permissions.sql`.
 * A parity test (`tests/unit/content-authority.test.ts`) pins the two together —
 * editing one without the other fails the build.
 *
 * Resolution model, stricter than the DB `has_permission` by design:
 * - super_admin short-circuits to every content permission.
 * - owner (companies.owner_id) short-circuits to every content permission.
 * - any other grant requires the role matrix to authorize the user's roles
 *   (company_members.role ∪ user_roles — the same rows the DB `has_permission`
 *   resolves through role_permissions) AND membership in the target company —
 *   a company-presence requirement the DB function lacks. Stricter than the
 *   DB, never looser. Postgres RLS and the security-definer RPCs remain
 *   authoritative regardless.
 *
 * Fail-closed: any query error returns an unavailable authority that grants
 * nothing and reports the failure — callers must treat it as a denial.
 */

export type ContentAppRole =
  | "super_admin"
  | "owner"
  | "workspace_admin"
  | "content_editor"
  | "marketing_manager"
  | "staff";

/** The 16 content permission keys registered by the Phase B migration (pages.edit/publish pre-date it). */
export const CONTENT_PERMISSION_KEYS = [
  "pages.read",
  "pages.create",
  "pages.delete",
  "pages.edit",
  "pages.publish",
  "posts.read",
  "posts.create",
  "posts.edit",
  "posts.publish",
  "posts.delete",
  "media.read",
  "media.upload",
  "media.edit",
  "media.delete",
  "taxonomy.manage",
  "menus.manage",
  "themes.manage",
  "seo.manage",
] as const;
export type ContentPermission = (typeof CONTENT_PERMISSION_KEYS)[number];

/** Base-role grants — mirrors migration 20260904090001's role_permissions INSERTs exactly. */
export const CONTENT_ROLE_PERMISSION_GRANTS: Readonly<
  Record<
    "workspace_admin" | "content_editor" | "marketing_manager" | "staff",
    readonly ContentPermission[]
  >
> = {
  workspace_admin: [
    "pages.read",
    "pages.create",
    "pages.edit",
    "posts.read",
    "posts.create",
    "posts.edit",
    "media.read",
    "media.upload",
    "media.edit",
    "media.delete",
    "taxonomy.manage",
    "menus.manage",
    "themes.manage",
    "seo.manage",
  ],
  content_editor: [
    "pages.read",
    "pages.create",
    "pages.edit",
    "posts.read",
    "posts.create",
    "posts.edit",
    "media.read",
    "media.upload",
    "media.edit",
  ],
  marketing_manager: [
    "posts.read",
    "posts.create",
    "posts.edit",
    "media.read",
    "taxonomy.manage",
    "seo.manage",
  ],
  staff: [],
};

/** Role → granted keys map (owner/super_admin hold everything by short-circuit). */
export const CONTENT_PERMISSIONS_BY_ROLE: Readonly<Record<ContentAppRole, readonly string[]>> = {
  owner: CONTENT_PERMISSION_KEYS,
  super_admin: CONTENT_PERMISSION_KEYS,
  workspace_admin: CONTENT_ROLE_PERMISSION_GRANTS.workspace_admin,
  content_editor: CONTENT_ROLE_PERMISSION_GRANTS.content_editor,
  marketing_manager: CONTENT_ROLE_PERMISSION_GRANTS.marketing_manager,
  staff: [],
};

/**
 * Pure matrix evaluation (TODO.md step 24): does `role` hold `capability` inside
 * a company where the user is a member? Mirrors resolveContentAuthority exactly —
 * owner/super_admin short-circuit, non-owner grants require membership, staff
 * holds nothing. The customer identity never reaches this layer (denied upstream).
 */
export function evaluateContentCapability(
  role: ContentAppRole,
  capability: string,
  opts: { isMember?: boolean } = {},
): boolean {
  const isMember = opts.isMember ?? true;
  if (role === "owner" || role === "super_admin") {
    return isMember && CONTENT_PERMISSION_KEYS.includes(capability as ContentPermission);
  }
  if (!isMember) return false;
  return CONTENT_ROLE_PERMISSION_GRANTS[role]?.includes(capability as ContentPermission) ?? false;
}

export type ContentAuthorityQuery = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any;
  userId: string;
  companyId: string;
};

export type ContentAuthority = {
  userId: string;
  companyId: string;
  isOwner: boolean;
  isSuperAdmin: boolean;
  isCompanyMember: boolean;
  roles: readonly string[];
  permissions: readonly string[];
  has(capability: string): boolean;
  /** Fail-closed marker: true when a lookup errored; `permissions` is empty and `has` is false. */
  unavailable: boolean;
};

export async function resolveContentAuthority({
  supabase,
  userId,
  companyId,
}: ContentAuthorityQuery): Promise<ContentAuthority> {
  const deny: ContentAuthority = {
    userId,
    companyId,
    isOwner: false,
    isSuperAdmin: false,
    isCompanyMember: false,
    roles: [],
    permissions: [],
    has: () => false,
    unavailable: true,
  };

  let ownerRow: { owner_id: string } | null;
  let memberRoles: string[];
  let globalRoles: string[];
  try {
    const [companyResult, memberResult, rolesResult] = await Promise.all([
      supabase.from("companies").select("owner_id").eq("id", companyId).maybeSingle(),
      supabase
        .from("company_members")
        .select("role")
        .eq("company_id", companyId)
        .eq("user_id", userId),
      supabase.from("user_roles").select("role").eq("user_id", userId),
    ]);
    if (companyResult.error || memberResult.error || rolesResult.error) {
      console.error("content authority lookup failed — failing closed", {
        company: companyResult.error?.message,
        member: memberResult.error?.message,
        roles: rolesResult.error?.message,
      });
      return deny;
    }
    ownerRow = companyResult.data;
    memberRoles = (memberResult.data ?? []).map((r: { role: string }) => r.role);
    globalRoles = (rolesResult.data ?? []).map((r: { role: string }) => r.role);
  } catch (error) {
    console.error("content authority lookup threw — failing closed", error);
    return deny;
  }

  const isOwner = ownerRow?.owner_id === userId;
  const isSuperAdmin = globalRoles.includes("super_admin");
  const isCompanyMember = isOwner || memberRoles.length > 0;

  // Grant semantics mirror the DB `has_permission` (role_permissions resolved
  // through user_roles) PLUS a company-presence requirement the DB lacks: a
  // non-owner grant applies only when the user is also a member of the target
  // company. Stricter than the DB, never looser — the guard must not deny what
  // the authoritative RPC layer would allow.
  const granted = new Set<string>();
  if (isOwner || isSuperAdmin) {
    for (const key of CONTENT_PERMISSION_KEYS) granted.add(key);
  } else if (isCompanyMember) {
    const roles = new Set<string>([...memberRoles, ...globalRoles]);
    for (const role of roles) {
      const grants =
        CONTENT_ROLE_PERMISSION_GRANTS[role as keyof typeof CONTENT_ROLE_PERMISSION_GRANTS];
      if (grants) for (const key of grants) granted.add(key);
    }
  }

  const permissions = [...granted];
  return {
    userId,
    companyId,
    isOwner,
    isSuperAdmin,
    isCompanyMember,
    roles: [...new Set([...memberRoles, ...(isSuperAdmin ? ["super_admin"] : [])])],
    permissions,
    has: (capability: string) => granted.has(capability),
    unavailable: false,
  };
}
