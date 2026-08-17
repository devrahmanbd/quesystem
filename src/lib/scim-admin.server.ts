import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type ScimRole = "staff" | "customer";

const ScimCreateUserSchema = z
  .object({
    userName: z.string().email().max(320).optional(),
    emails: z
      .array(z.object({ value: z.string().email().max(320) }).strict())
      .max(4)
      .optional(),
    name: z
      .object({
        givenName: z.string().max(120).optional(),
        familyName: z.string().max(120).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

function scimError(message: string): Error {
  return new Error(message);
}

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
  return v === "customer" ? "customer" : "staff";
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
  const boundedPage = Number.isInteger(page) && page > 0 ? page : 1;
  const boundedPerPage = Number.isInteger(perPage) ? Math.min(Math.max(perPage, 1), 100) : 100;
  return supabaseAdmin.auth.admin.listUsers({ page: boundedPage, perPage: boundedPerPage });
}

export async function getScimAuthUser(id: string) {
  const scope = await getScimCompanyScope();
  if (scope && !(await isInScope(id, scope))) {
    return { data: null, error: scimError("Out of tenant scope") } as const;
  }
  return supabaseAdmin.auth.admin.getUserById(id);
}

export async function createScimAuthUser(body: unknown) {
  const parsed = ScimCreateUserSchema.safeParse(body);
  if (!parsed.success)
    return { data: null, error: scimError("Invalid SCIM user payload") } as const;

  const email = parsed.data.userName ?? parsed.data.emails?.[0]?.value;
  if (!email) return { data: null, error: scimError("userName required") } as const;

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      first_name: parsed.data.name?.givenName ?? "",
      last_name: parsed.data.name?.familyName ?? "",
      provisioned_by: "scim",
    },
  });
  if (error || !data.user) return { data, error } as const;

  const newUserId = data.user.id;
  const role = await getDefaultScimRole();
  const companyId = await getScimCompanyScope();
  const customRoleId = await getScimSetting("SCIM_DEFAULT_CUSTOM_ROLE_ID");

  const rollback = async (reason: string) => {
    await supabaseAdmin.auth.admin.deleteUser(newUserId).catch(() => undefined);
    await audit("scim.user.provision_failed", newUserId, { email, company_id: companyId, reason });
    return { data: null, error: scimError("SCIM provisioning failed") } as const;
  };

  if (role !== "customer") {
    const roleWrite = await supabaseAdmin.from("user_roles").insert({ user_id: newUserId, role });
    if (roleWrite.error) return rollback("global-role-write");
  }

  if (!companyId) return rollback("missing-company-scope");
  const memberWrite = await supabaseAdmin
    .from("company_members")
    .insert({ company_id: companyId, user_id: newUserId, role: "staff" });
  if (memberWrite.error) return rollback("company-membership-write");

  if (customRoleId) {
    const customRoleWrite = await supabaseAdmin
      .from("user_custom_roles")
      .insert({ user_id: newUserId, custom_role_id: customRoleId });
    if (customRoleWrite.error) return rollback("custom-role-write");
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
    return { data: null, error: scimError("Out of tenant scope") } as const;
  }
  const res = await supabaseAdmin.auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : "876000h",
  });
  await audit(active ? "scim.user.activated" : "scim.user.deactivated", id, { company_id: scope });
  return res;
}

export async function deleteScimAuthUser(id: string) {
  const scope = await getScimCompanyScope();
  if (!scope) {
    await audit("scim.user.delete_refused", id, { reason: "no_company_scope" });
    return { data: null, error: scimError("SCIM_DEFAULT_COMPANY_ID not configured") } as const;
  }
  if (!(await isInScope(id, scope))) {
    await audit("scim.user.scope_denied", id, { op: "delete", company_id: scope });
    return { data: null, error: scimError("Out of tenant scope") } as const;
  }

  await supabaseAdmin.from("company_members").delete().eq("company_id", scope).eq("user_id", id);
  await supabaseAdmin.from("user_custom_roles").delete().eq("user_id", id);
  await audit("scim.user.deprovisioned", id, { company_id: scope });

  const { count } = await supabaseAdmin
    .from("company_members")
    .select("user_id", { count: "exact", head: true })
    .eq("user_id", id);
  if ((count ?? 0) === 0) {
    const res = await supabaseAdmin.auth.admin.deleteUser(id);
    await audit("scim.user.deleted", id, { company_id: scope });
    return res;
  }

  const res = await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  await audit("scim.user.deactivated", id, { company_id: scope, reason: "multi_tenant" });
  return res;
}
