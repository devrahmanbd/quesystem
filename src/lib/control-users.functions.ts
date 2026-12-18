/**
 * QUE Platform Control Plane — Wave 3 Users & Teams module.
 *
 * Global directory over GoTrue auth users (service-role list, strict
 * projection — no credential material) joined in bulk to memberships,
 * global roles, staff profiles and customer accounts (no N+1).
 * Identity kinds are kept distinct everywhere:
 *   companies.owner_id · company_members.role · staff_members profile ·
 *   customer_accounts · user_roles (global) · user_custom_roles.
 * This surface never grants/revokes super_admin and never suspends the
 * acting admin or an allowlisted super admin. Every mutation is
 * audited fail-closed via recordAdminAudit.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin, isSuperAdminEmail } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import {
  assertNotProtectedTarget,
  MEMBERSHIP_ROLES,
  projectAuthUser,
  userDirectoryInput,
  unwrap,
  type DirectoryUser,
} from "@/lib/control-plane/wave3-shared";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
type Db = Awaited<ReturnType<typeof adminDb>>;

/** Bulk identity joins for a page of user ids (4 queries, no N+1). */
async function identityJoins(db: Db, userIds: string[]) {
  if (userIds.length === 0) {
    return {
      members: [],
      roles: [],
      staff: [],
      customers: [],
      companies: new Map<string, string>(),
    };
  }
  const [members, roles, staff, customers] = await Promise.all([
    db
      .from("company_members")
      .select("id, company_id, user_id, role, created_at")
      .in("user_id", userIds)
      .then(unwrap),
    db.from("user_roles").select("user_id, role").in("user_id", userIds).then(unwrap),
    db
      .from("staff_members")
      .select("id, company_id, user_id, display_name, is_active")
      .in("user_id", userIds)
      .then(unwrap),
    db
      .from("customer_accounts")
      .select("id, company_id, user_id, email")
      .in("user_id", userIds)
      .then(unwrap),
  ]);
  const companyIds = [...new Set([...members, ...staff, ...customers].map((r) => r.company_id))];
  const companies = new Map<string, string>();
  if (companyIds.length > 0) {
    for (const c of unwrap(await db.from("companies").select("id, name").in("id", companyIds))) {
      companies.set(c.id, c.name);
    }
  }
  return { members, roles, staff, customers, companies };
}

function decorate(user: DirectoryUser, joins: Awaited<ReturnType<typeof identityJoins>>) {
  return {
    ...user,
    memberships: joins.members
      .filter((m) => m.user_id === user.id)
      .map((m) => ({
        membershipId: m.id,
        companyId: m.company_id,
        companyName: joins.companies.get(m.company_id) ?? null,
        role: String(m.role),
        createdAt: m.created_at,
      })),
    globalRoles: joins.roles.filter((r) => r.user_id === user.id).map((r) => String(r.role)),
    staffProfiles: joins.staff
      .filter((s) => s.user_id === user.id)
      .map((s) => ({
        staffId: s.id,
        companyId: s.company_id,
        companyName: joins.companies.get(s.company_id) ?? null,
        displayName: s.display_name,
        isActive: s.is_active,
      })),
    customerAccounts: joins.customers
      .filter((c) => c.user_id === user.id)
      .map((c) => ({
        accountId: c.id,
        companyId: c.company_id,
        companyName: joins.companies.get(c.company_id) ?? null,
        email: c.email,
      })),
  };
}

export const listUsersDirectory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => userDirectoryInput.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();

    // Role/tenant filters resolve to a candidate id set first; auth
    // listing then pages over GoTrue and intersects. Search matches
    // email/name/id within the scanned window and says so honestly.
    let candidateIds: Set<string> | null = null;
    const narrow = (ids: string[]) => {
      const next = new Set(ids);
      candidateIds =
        candidateIds === null ? next : new Set([...candidateIds].filter((i) => next.has(i)));
    };
    if (data.companyId) {
      narrow(
        unwrap(
          await db
            .from("company_members")
            .select("user_id")
            .eq("company_id", data.companyId)
            .limit(10000),
        ).map((r) => r.user_id),
      );
    }
    if (data.role === "super_admin" || data.role === "owner" || data.role === "staff") {
      narrow(
        unwrap(
          await db
            .from("user_roles")
            .select("user_id")
            .eq("role", data.role as never)
            .limit(10000),
        ).map((r) => r.user_id),
      );
    } else if (data.role === "manager") {
      narrow(
        unwrap(
          await db
            .from("company_members")
            .select("user_id")
            .eq("role", "manager" as never)
            .limit(10000),
        ).map((r) => r.user_id),
      );
    } else if (data.role === "customer") {
      narrow(
        unwrap(await db.from("customer_accounts").select("user_id").limit(10000))
          .map((r) => r.user_id)
          .filter(Boolean) as string[],
      );
    }

    const search = (data.search ?? "").toLowerCase();
    const matches = (u: DirectoryUser) => {
      if (candidateIds !== null && !candidateIds.has(u.id)) return false;
      if (data.status === "suspended" && !u.suspended) return false;
      if (data.status === "active" && u.suspended) return false;
      if (data.status === "unverified" && u.emailConfirmedAt) return false;
      if (
        search &&
        !`${u.email ?? ""} ${u.displayName ?? ""} ${u.id}`.toLowerCase().includes(search)
      )
        return false;
      return true;
    };

    // Scan GoTrue in bounded pages. Without filters we can page
    // directly; with filters we scan up to a stated cap.
    const filtered =
      candidateIds !== null || search !== "" || data.status !== "all" || data.role === "none";
    const collected: DirectoryUser[] = [];
    let total: number | null = null;
    let scanned = 0;
    const SCAN_CAP = 2000;
    if (!filtered) {
      const { data: page, error } = await db.auth.admin.listUsers({
        page: data.page,
        perPage: data.pageSize,
      });
      if (error) throw new Response(error.message, { status: 500 });
      total = (page as { total?: number }).total ?? null;
      collected.push(...page.users.map(projectAuthUser));
      scanned = collected.length;
    } else {
      for (let p = 1; scanned < SCAN_CAP; p += 1) {
        const { data: page, error } = await db.auth.admin.listUsers({ page: p, perPage: 200 });
        if (error) throw new Response(error.message, { status: 500 });
        scanned += page.users.length;
        for (const raw of page.users) {
          const u = projectAuthUser(raw);
          if (matches(u)) collected.push(u);
        }
        if (page.users.length < 200) break;
      }
      if (data.role === "none") {
        const joinsAll = await identityJoins(
          db,
          collected.map((u) => u.id),
        );
        const withIdentity = new Set([
          ...joinsAll.members.map((m) => m.user_id),
          ...joinsAll.roles.map((r) => r.user_id),
          ...joinsAll.customers.map((c) => c.user_id),
        ]);
        for (let i = collected.length - 1; i >= 0; i -= 1) {
          if (withIdentity.has(collected[i].id)) collected.splice(i, 1);
        }
      }
      total = collected.length;
    }
    const pageRows = filtered
      ? collected.slice((data.page - 1) * data.pageSize, data.page * data.pageSize)
      : collected;
    const joins = await identityJoins(
      db,
      pageRows.map((u) => u.id),
    );
    return {
      rows: pageRows.map((u) => decorate(u, joins)),
      total,
      page: data.page,
      pageSize: data.pageSize,
      pageCount: total === null ? null : Math.max(1, Math.ceil(total / data.pageSize)),
      scannedAuthUsers: scanned,
      scanCapped: filtered && scanned >= SCAN_CAP,
    };
  });

export const getUserDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const { data: auth, error } = await db.auth.admin.getUserById(data.userId);
    if (error || !auth.user) throw new Response("User not found", { status: 404 });
    const user = projectAuthUser(auth.user);
    const joins = await identityJoins(db, [data.userId]);
    const [owned, customRoles, invitations, security, audit, profile] = await Promise.all([
      db
        .from("companies")
        .select("id, name, slug, is_suspended, is_published")
        .eq("owner_id", data.userId)
        .then(unwrap),
      db
        .from("user_custom_roles")
        .select("custom_role_id, assigned_at")
        .eq("user_id", data.userId)
        .then(unwrap),
      user.email
        ? db
            .from("invite_tokens")
            .select("id, company_id, role, consumed, revoked, expires_at, created_at")
            .eq("email", user.email)
            .order("created_at", { ascending: false })
            .limit(20)
            .then(unwrap)
        : Promise.resolve([]),
      db
        .from("security_events")
        .select("id, event, severity, created_at")
        .eq("actor", data.userId)
        .order("created_at", { ascending: false })
        .limit(15)
        .then(unwrap),
      db
        .from("audit_log")
        .select("id, actor_id, action, target_type, created_at")
        .or(`actor_id.eq.${data.userId},target_id.eq.${data.userId}`)
        .order("created_at", { ascending: false })
        .limit(15)
        .then(unwrap),
      db
        .from("profiles")
        .select("id, display_name, avatar_url, created_at")
        .eq("id", data.userId)
        .maybeSingle()
        .then(unwrap),
    ]);
    const customRoleNames = customRoles.length
      ? unwrap(
          await db
            .from("custom_roles")
            .select("id, company_id, name")
            .in(
              "id",
              customRoles.map((r) => r.custom_role_id),
            ),
        )
      : [];
    return {
      user: decorate(user, joins),
      profile,
      ownedCompanies: owned,
      customRoles: customRoles.map((r) => ({
        ...r,
        name: customRoleNames.find((c) => c.id === r.custom_role_id)?.name ?? null,
        companyId: customRoleNames.find((c) => c.id === r.custom_role_id)?.company_id ?? null,
      })),
      invitations,
      securityEvents: security,
      auditRecent: audit,
      isAllowlistedSuperAdmin: isSuperAdminEmail(user.email),
      emailChange: {
        available: false,
        reason:
          "Email change must go through the verified GoTrue double-confirm flow initiated by the user; there is no admin email-change path, and this surface will not bypass verification.",
      },
    };
  });

async function targetUser(db: Db, userId: string) {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error || !data.user) throw new Response("User not found", { status: 404 });
  return projectAuthUser(data.user);
}

export const adminInviteOrCreateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        email: z.string().trim().email().max(254),
        displayName: z.string().trim().max(120).optional(),
        mode: z.enum(["invite", "create"]),
        companyId: z.string().uuid().optional(),
        membershipRole: z.enum(MEMBERSHIP_ROLES).optional(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    if (isSuperAdminEmail(data.email)) {
      throw new Response(
        "Refusing to provision an allowlisted super-admin address from this surface.",
        { status: 403 },
      );
    }
    const db = await adminDb();
    let userId: string;
    if (data.mode === "invite") {
      const { data: invited, error } = await db.auth.admin.inviteUserByEmail(data.email, {
        data: data.displayName ? { display_name: data.displayName } : undefined,
      });
      if (error || !invited.user)
        throw new Response(error?.message ?? "Invite failed", { status: 500 });
      userId = invited.user.id;
    } else {
      const { data: created, error } = await db.auth.admin.createUser({
        email: data.email,
        email_confirm: false,
        user_metadata: data.displayName ? { display_name: data.displayName } : undefined,
      });
      if (error || !created.user)
        throw new Response(error?.message ?? "Create failed", { status: 500 });
      userId = created.user.id;
    }
    if (data.companyId && data.membershipRole) {
      const company = unwrap(
        await db.from("companies").select("id").eq("id", data.companyId).maybeSingle(),
      );
      if (!company)
        throw new Response("Company not found (user was created; membership not added)", {
          status: 404,
        });
      const { error } = await db.from("company_members").insert({
        company_id: data.companyId,
        user_id: userId,
        role: data.membershipRole as never,
      });
      if (error)
        throw new Response(`User created but membership failed: ${error.message}`, { status: 500 });
    }
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: data.mode === "invite" ? "user.invite" : "user.create",
      targetType: "auth_user",
      targetId: userId,
      metadata: {
        email: data.email,
        company_id: data.companyId ?? null,
        role: data.membershipRole ?? null,
        reason: data.reason,
      },
    });
    return { ok: true as const, userId };
  });

export const adminUpdateUserProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        displayName: z.string().trim().min(1).max(120),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    await targetUser(db, data.userId);
    const { error } = await db
      .from("profiles")
      .upsert({ id: data.userId, display_name: data.displayName });
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "user.profile_update",
      targetType: "auth_user",
      targetId: data.userId,
      metadata: { display_name: data.displayName, reason: data.reason },
    });
    return { ok: true as const };
  });

const membershipInput = z.object({
  userId: z.string().uuid(),
  companyId: z.string().uuid(),
  role: z.enum(MEMBERSHIP_ROLES),
  managerScope: z.enum(["company", "location"]).nullable().optional(),
  managerLocationId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(3).max(500),
});

function managerFields(data: z.infer<typeof membershipInput>) {
  if (data.role === "manager") {
    if (!data.managerScope)
      throw new Response("Manager membership requires a scope (company or location).", {
        status: 400,
      });
    if (data.managerScope === "location" && !data.managerLocationId) {
      throw new Response("Location-scoped manager requires a location.", { status: 400 });
    }
    return {
      manager_scope: data.managerScope,
      manager_location_id: data.managerScope === "location" ? data.managerLocationId : null,
    };
  }
  return { manager_scope: null, manager_location_id: null };
}

export const adminAddMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => membershipInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    await targetUser(db, data.userId);
    const company = unwrap(
      await db.from("companies").select("id").eq("id", data.companyId).maybeSingle(),
    );
    if (!company) throw new Response("Company not found", { status: 404 });
    const { error } = await db.from("company_members").insert({
      company_id: data.companyId,
      user_id: data.userId,
      role: data.role as never,
      ...managerFields(data),
    } as never);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "user.membership_add",
      targetType: "auth_user",
      targetId: data.userId,
      metadata: {
        company_id: data.companyId,
        role: data.role,
        manager_scope: data.managerScope ?? null,
        reason: data.reason,
      },
    });
    return { ok: true as const };
  });

export const adminChangeMembershipRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => membershipInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const existing = unwrap(
      await db
        .from("company_members")
        .select("id, role")
        .eq("company_id", data.companyId)
        .eq("user_id", data.userId)
        .maybeSingle(),
    );
    if (!existing) throw new Response("Membership not found", { status: 404 });
    const { error } = await db
      .from("company_members")
      .update({ role: data.role as never, ...managerFields(data) } as never)
      .eq("id", existing.id);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "user.membership_role_change",
      targetType: "auth_user",
      targetId: data.userId,
      metadata: {
        company_id: data.companyId,
        from_role: String(existing.role),
        to_role: data.role,
        reason: data.reason,
      },
    });
    return { ok: true as const };
  });

export const adminRemoveMembership = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        companyId: z.string().uuid(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const company = unwrap(
      await db.from("companies").select("id, owner_id").eq("id", data.companyId).maybeSingle(),
    );
    if (!company) throw new Response("Company not found", { status: 404 });
    if (company.owner_id === data.userId) {
      throw new Response(
        "Cannot remove the company owner's membership; transfer ownership first. The auth account is not deleted by this action.",
        { status: 400 },
      );
    }
    const existing = unwrap(
      await db
        .from("company_members")
        .select("id, role")
        .eq("company_id", data.companyId)
        .eq("user_id", data.userId)
        .maybeSingle(),
    );
    if (!existing) throw new Response("Membership not found", { status: 404 });
    const { error } = await db.from("company_members").delete().eq("id", existing.id);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "user.membership_remove",
      targetType: "auth_user",
      targetId: data.userId,
      metadata: { company_id: data.companyId, role: String(existing.role), reason: data.reason },
    });
    return { ok: true as const };
  });

export const adminSetUserSuspended = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        suspended: z.boolean(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const target = await targetUser(db, data.userId);
    assertNotProtectedTarget({
      actorId: context.userId,
      targetId: data.userId,
      targetIsAllowlistedSuperAdmin: isSuperAdminEmail(target.email),
      action: data.suspended ? "suspend" : "reactivate",
    });
    const { error } = await db.auth.admin.updateUserById(data.userId, {
      ban_duration: data.suspended ? "876000h" : "none",
    });
    if (error) throw new Response(error.message, { status: 500 });
    if (data.suspended) {
      const { revokeUserSessionsAsAdmin } = await import("@/lib/admin-user-sessions.server");
      await revokeUserSessionsAsAdmin(context.userId, data.userId);
    }
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: data.suspended ? "user.suspend" : "user.reactivate",
      targetType: "auth_user",
      targetId: data.userId,
      metadata: { email: target.email, reason: data.reason },
    });
    return { ok: true as const };
  });

export const adminStartUserErasure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        companyId: z.string().uuid(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const target = await targetUser(db, data.userId);
    assertNotProtectedTarget({
      actorId: context.userId,
      targetId: data.userId,
      targetIsAllowlistedSuperAdmin: isSuperAdminEmail(target.email),
      action: "start erasure for",
    });
    const { createErasureRequest } = await import("@/lib/erasure.server");
    const result = await createErasureRequest(context.supabase, {
      tenantId: data.companyId,
      requestType: "customer_erasure",
      subjectEmail: target.email ?? undefined,
      subjectId: data.userId,
      requestedBy: context.userId,
    });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "user.erasure_start",
      targetType: "auth_user",
      targetId: data.userId,
      metadata: { company_id: data.companyId, request_id: result.requestId, reason: data.reason },
    });
    // Confirm token is returned once to the operator, as in the
    // existing erasure surface; execution stays a separate governed step.
    return { ok: true as const, requestId: result.requestId, confirmToken: result.confirmToken };
  });
