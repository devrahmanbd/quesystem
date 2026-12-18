import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyOwner } from "./company-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type Permission = { key: string; category: string; description: string };

export const listPermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("permissions")
      .select("key, category, description")
      .order("category")
      .order("key");
    if (error) throw error;
    return (data ?? []) as Permission[];
  });

// A workspace-permission resolution failure is the exact screen a
// customer cannot describe ("couldn't verify this workspace"). Report it
// server-side (GlitchTip) with the failing stage — no user/tenant ids —
// before throwing the same error the client already handles.
async function reportPermissionResolutionFailure(stage: string): Promise<void> {
  try {
    const { captureServerError } = await import("@/lib/adapters/errors");
    await captureServerError({
      message: "Unable to resolve workspace permissions",
      level: "warning",
      path: "/dashboard",
      context: { origin: "getMyPermissions", stage },
    });
  } catch {
    /* reporting must never mask the original failure */
  }
}

export const getMyPermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    // Pre-MFA discovery: the database request hook rejects every super-admin
    // Data API request at AAL1 except the boolean current_session_active /
    // has_role RPCs, so the table reads below cannot run until step-up.
    // Resolve that state through the exempt has_role boolean (the same
    // pattern as checkIsAdmin) and report mfaRequired instead of failing
    // the permission envelope — the route guard then directs the super
    // admin to authenticator enrollment rather than a dead-end error.
    // No permission keys or role rows are disclosed at AAL1.
    const { data: isSuperAdminRole, error: superAdminError } = await context.supabase.rpc(
      "has_role",
      { _user_id: context.userId, _role: "super_admin" },
    );
    if (superAdminError) {
      await reportPermissionResolutionFailure("has_role");
      throw new Error("Unable to resolve workspace permissions");
    }
    const aal = (context.claims as { aal?: string } | null)?.aal;
    if (isSuperAdminRole && aal !== "aal2") {
      return { permissions: [] as string[], isSuperAdmin: false, mfaRequired: true };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [
      { data: roles, error: rolesError },
      { data: ownedWorkspaces, error: ownedWorkspacesError },
    ] = await Promise.all([
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
      supabaseAdmin.from("companies").select("id").eq("owner_id", context.userId).limit(1),
    ]);
    if (rolesError || ownedWorkspacesError) {
      await reportPermissionResolutionFailure("roles_or_owned_workspaces");
      throw new Error("Unable to resolve workspace permissions");
    }
    const roleSet = new Set((roles ?? []).map((r) => r.role));
    // Company ownership is authoritative in database RPCs but is not guaranteed to be
    // mirrored in user_roles. Include its built-in role grants for route/action discovery;
    // individual commands still prove tenant scope and capability in Postgres.
    if ((ownedWorkspaces ?? []).length > 0) roleSet.add("owner");
    if (roleSet.has("super_admin")) {
      const { data: all, error: allError } = await context.supabase
        .from("permissions")
        .select("key");
      if (allError) {
        await reportPermissionResolutionFailure("all_permissions");
        throw new Error("Unable to resolve workspace permissions");
      }
      return { permissions: (all ?? []).map((p) => p.key), isSuperAdmin: true, mfaRequired: false };
    }
    // Independent stages run in parallel: serial round-trips against a slow
    // backend were the envelope's dominant latency. has_role above stays
    // first (AAL1 super-admin discovery must not issue table reads).
    const [rpResult, ucrResult] = await Promise.all([
      roleSet.size > 0
        ? context.supabase
            .from("role_permissions")
            .select("permission_key, role")
            .in("role", Array.from(roleSet))
        : Promise.resolve({ data: [], error: null }),
      context.supabase
        .from("user_custom_roles")
        .select("custom_roles(custom_role_permissions(permission_key))")
        .eq("user_id", context.userId),
    ]);
    if (rpResult.error || ucrResult.error) {
      await reportPermissionResolutionFailure("role_permissions");
      throw new Error("Unable to resolve workspace permissions");
    }
    const rp = rpResult.data;
    const ucr = ucrResult.data;
    const perms = new Set<string>();
    (rp ?? []).forEach((r) => perms.add(r.permission_key));
    // Both the assignment and the permission reference custom_roles.
    // The generated relationships do not describe this nested embed.
    // This projection controls action discovery; database RPCs authorize the writes.
    (
      (ucr ?? []) as unknown as Array<{
        custom_roles: { custom_role_permissions: Array<{ permission_key: string }> } | null;
      }>
    ).forEach((row) =>
      (row.custom_roles?.custom_role_permissions ?? []).forEach((p) => perms.add(p.permission_key)),
    );
    return { permissions: Array.from(perms), isSuperAdmin: false, mfaRequired: false };
  });

export const listRolePermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    const { data, error } = await context.supabase
      .from("role_permissions")
      .select("role, permission_key");
    if (error) throw error;
    return data ?? [];
  });

export const setRolePermission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        role: z.enum(["owner", "staff"]),
        permission_key: z.string().min(1).max(120),
        granted: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    if (data.granted) {
      const { error } = await context.supabase
        .from("role_permissions")
        .upsert({ role: data.role, permission_key: data.permission_key });
      if (error) throw error;
    } else {
      const { error } = await context.supabase
        .from("role_permissions")
        .delete()
        .eq("role", data.role)
        .eq("permission_key", data.permission_key);
      if (error) throw error;
    }
    return { ok: true };
  });

// Custom roles (Team / Enterprise)
async function assertCustomRolesEnabled(
  supabase: SupabaseClient<Database>,
  userId: string,
  companyId: string,
) {
  const { data: company } = await supabase
    .from("companies")
    .select("owner_id")
    .eq("id", companyId)
    .single();
  if (!company || company.owner_id !== userId) {
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
  }
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("plan_id, plans(custom_roles_enabled)")
    .eq("company_id", companyId)
    .eq("status", "active")
    .maybeSingle();
  const enabled = sub?.plans?.custom_roles_enabled;
  if (!enabled) throw new Error("Custom roles require a Team or Enterprise plan.");
}

/**
 * Audit F13: the custom-role fns previously had no server-side
 * authorization at all (owner-only RLS was the only gate) and
 * pass-through input validators. The role's company resolves the
 * owner check — no manager concept is introduced; securing the
 * existing apparatus is the whole job.
 */
export async function requireCustomRoleOwner(
  supabase: SupabaseClient<Database>,
  userId: string,
  customRoleId: string,
): Promise<string> {
  const { data: role } = await supabase
    .from("custom_roles")
    .select("company_id")
    .eq("id", customRoleId)
    .maybeSingle();
  if (!role) throw new Error("Custom role not found.");
  await requireCompanyOwner(supabase, userId, role.company_id);
  return role.company_id as string;
}

export const listCustomRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ company_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await requireCompanyOwner(context.supabase, context.userId, data.company_id);
    const { data: rows, error } = await context.supabase
      .from("custom_roles")
      .select("id, name, description, custom_role_permissions(permission_key)")
      .eq("company_id", data.company_id)
      .order("name");
    if (error) throw error;
    return (rows ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: (r.custom_role_permissions ?? []).map((p) => p.permission_key),
    }));
  });

export const createCustomRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { company_id: string; name: string; description?: string }) => d)
  .handler(async ({ data, context }) => {
    await assertCustomRolesEnabled(context.supabase, context.userId, data.company_id);
    const { data: row, error } = await context.supabase
      .from("custom_roles")
      .insert({
        company_id: data.company_id,
        name: data.name,
        description: data.description ?? null,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error) throw error;
    return { id: row.id };
  });

export const setCustomRolePermission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        custom_role_id: z.string().uuid(),
        permission_key: z.string().min(1).max(120),
        granted: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCustomRoleOwner(context.supabase, context.userId, data.custom_role_id);
    if (data.granted) {
      const { error } = await context.supabase
        .from("custom_role_permissions")
        .upsert({ custom_role_id: data.custom_role_id, permission_key: data.permission_key });
      if (error) throw error;
    } else {
      const { error } = await context.supabase
        .from("custom_role_permissions")
        .delete()
        .eq("custom_role_id", data.custom_role_id)
        .eq("permission_key", data.permission_key);
      if (error) throw error;
    }
    return { ok: true };
  });

export const deleteCustomRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await requireCustomRoleOwner(context.supabase, context.userId, data.id);
    const { error } = await context.supabase.from("custom_roles").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const assignCustomRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        user_id: z.string().uuid(),
        custom_role_id: z.string().uuid(),
        assign: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCustomRoleOwner(context.supabase, context.userId, data.custom_role_id);
    if (data.assign) {
      const { error } = await context.supabase
        .from("user_custom_roles")
        .upsert({ user_id: data.user_id, custom_role_id: data.custom_role_id });
      if (error) throw error;
    } else {
      const { error } = await context.supabase
        .from("user_custom_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("custom_role_id", data.custom_role_id);
      if (error) throw error;
    }
    return { ok: true };
  });
