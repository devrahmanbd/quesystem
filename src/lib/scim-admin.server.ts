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

export async function listScimAuthUsers(page = 1, perPage = 100) {
  return supabaseAdmin.auth.admin.listUsers({ page, perPage });
}

export async function getScimAuthUser(id: string) {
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
      .then(() => null, () => null);
  }

  const { data: cfg } = await supabaseAdmin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["SCIM_DEFAULT_COMPANY_ID", "SCIM_DEFAULT_CUSTOM_ROLE_ID"]);
  const map = Object.fromEntries((cfg ?? []).map((r: any) => [r.key, r.value]));
  const companyId = map.SCIM_DEFAULT_COMPANY_ID || null;
  const customRoleId = map.SCIM_DEFAULT_CUSTOM_ROLE_ID || null;

  if (companyId) {
    await supabaseAdmin
      .from("company_members")
      .insert({ company_id: companyId, user_id: newUserId, role: role === "owner" ? "owner" : "staff" })
      .then(() => null, () => null);
  }
  if (customRoleId) {
    await supabaseAdmin
      .from("user_custom_roles")
      .insert({ user_id: newUserId, custom_role_id: customRoleId })
      .then(() => null, () => null);
  }
  await supabaseAdmin.from("audit_log").insert({
    actor_id: null,
    action: "scim.user.provisioned",
    target_type: "auth.user",
    target_id: newUserId,
    metadata: { email, role, company_id: companyId, custom_role_id: customRoleId },
  }).then(() => null, () => null);

  return { data, error: null } as const;
}

export async function setScimAuthUserActive(id: string, active: boolean) {
  return supabaseAdmin.auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : "876000h",
  });
}

export async function deleteScimAuthUser(id: string) {
  return supabaseAdmin.auth.admin.deleteUser(id);
}