import { supabaseAdmin } from "@/integrations/supabase/client.server";

type ScimRole = "owner" | "staff" | "customer";

export async function getScimSetting(key: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("platform_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return data?.value ?? null;
}

export async function getDefaultScimRole(): Promise<ScimRole> {
  const v = ((await getScimSetting("SCIM_DEFAULT_ROLE")) ?? "staff").toLowerCase();
  if (v === "owner" || v === "customer") return v;
  return "staff";
}

/** The single tenant a given SCIM token may provision/manage. */
export async function getScimCompanyScope(): Promise<string | null> {
  return (await getScimSetting("SCIM_DEFAULT_COMPANY_ID")) || null;
}

/** True if `userId` is a member of the SCIM-bound company. */
async function isInScope(userId: string, companyId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("company_members")
    .select("user_id")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

async function audit(action: string, targetId: string | null, metadata: Record<string, unknown>) {
  await supabaseAdmin
    .from("audit_log")
    .insert({
      actor_id: null,
      action,
      target_type: "auth.user",
      target_id: targetId,
      metadata: { source: "scim", ...metadata },
    })
    .then(
      () => null,
      () => null,
    );
}

export async function listScimAuthUsers(page = 1, perPage = 100) {
  // Caller is expected to filter Resources by scope before returning.
  return supabaseAdmin.auth.admin.listUsers({ page, perPage });
}

export async function getScimAuthUser(id: string) {
  const scope = await getScimCompanyScope();
  if (scope && !(await isInScope(id, scope))) {
    return { data: null, error: new Error("Out of tenant scope") } as const;
  }
  return supabaseAdmin.auth.admin.getUserById(id);
}

export async function createScimAuthUser(body: any) {
  const email = body.userName ?? body.emails?.[0]?.value;
  if (!email) return { error: new Error("userName required") } as const;

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      first_name: body.name?.givenName ?? "",
      last_name: body.name?.familyName ?? "",
      provisioned_by: "scim",
    },
  });
  if (error || !data.user) return { data, error } as const;

  const newUserId = data.user.id;
  const role = await getDefaultScimRole();
  if (role !== "customer") {
    await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: newUserId, role: role as "owner" | "staff" })
      .then(
        () => null,
        () => null,
      );
  }

  const companyId = await getScimCompanyScope();
  const customRoleId = await getScimSetting("SCIM_DEFAULT_CUSTOM_ROLE_ID");

  if (companyId) {
    await supabaseAdmin
      .from("company_members")
      .insert({
        company_id: companyId,
        user_id: newUserId,
        role: role === "owner" ? "owner" : "staff",
      })
      .then(
        () => null,
        () => null,
      );
  }
  if (customRoleId) {
    await supabaseAdmin
      .from("user_custom_roles")
      .insert({ user_id: newUserId, custom_role_id: customRoleId })
      .then(
        () => null,
        () => null,
      );
  }
  await audit("scim.user.provisioned", newUserId, {
    email,
    role,
    company_id: companyId,
    custom_role_id: customRoleId,
  });

  return { data, error: null } as const;
}

export async function setScimAuthUserActive(id: string, active: boolean) {
  const scope = await getScimCompanyScope();
  if (scope && !(await isInScope(id, scope))) {
    await audit("scim.user.scope_denied", id, {
      op: active ? "activate" : "deactivate",
      company_id: scope,
    });
    return { data: null, error: new Error("Out of tenant scope") } as const;
  }
  const res = await supabaseAdmin.auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : "876000h",
  });
  await audit(active ? "scim.user.activated" : "scim.user.deactivated", id, { company_id: scope });
  return res;
}

/**
 * SCIM DELETE. We never hard-delete cross-tenant users from a single SCIM
 * token's authority. If the user belongs to the SCIM-bound company, we revoke
 * their membership + roles and disable the account; if they have no other
 * memberships we then hard-delete. Out-of-scope ids are refused.
 */
export async function deleteScimAuthUser(id: string) {
  const scope = await getScimCompanyScope();
  if (!scope) {
    await audit("scim.user.delete_refused", id, { reason: "no_company_scope" });
    return { data: null, error: new Error("SCIM_DEFAULT_COMPANY_ID not configured") } as const;
  }
  if (!(await isInScope(id, scope))) {
    await audit("scim.user.scope_denied", id, { op: "delete", company_id: scope });
    return { data: null, error: new Error("Out of tenant scope") } as const;
  }

  // Revoke tenant-scoped state only.
  await supabaseAdmin
    .from("company_members")
    .delete()
    .eq("company_id", scope)
    .eq("user_id", id)
    .then(
      () => null,
      () => null,
    );
  await supabaseAdmin
    .from("user_custom_roles")
    .delete()
    .eq("user_id", id)
    .then(
      () => null,
      () => null,
    );
  await audit("scim.user.deprovisioned", id, { company_id: scope });

  // Hard-delete only if the user is no longer attached to any other company.
  const { count } = await supabaseAdmin
    .from("company_members")
    .select("user_id", { count: "exact", head: true })
    .eq("user_id", id);
  if ((count ?? 0) === 0) {
    const res = await supabaseAdmin.auth.admin.deleteUser(id);
    await audit("scim.user.deleted", id, { company_id: scope });
    return res;
  }

  // Otherwise just deactivate; another tenant still owns the identity.
  const res = await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  await audit("scim.user.deactivated", id, { company_id: scope, reason: "multi_tenant" });
  return res;
}
