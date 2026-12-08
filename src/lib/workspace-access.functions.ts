import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

import { CURRENT_PERSISTED_WORKSPACE_ROLES as appRoles } from "@/lib/capability-registry";
export type WorkspaceRole = (typeof appRoles)[number];

export function deriveWorkspaceRoles(input: {
  persistedRoles: readonly string[];
  membershipRoles: readonly string[];
  ownsWorkspace: boolean;
  isStaffMember: boolean;
}): WorkspaceRole[] {
  const roles = new Set<WorkspaceRole>();
  for (const role of [...input.persistedRoles, ...input.membershipRoles]) {
    if (role !== "manager" && (appRoles as readonly string[]).includes(role))
      roles.add(role as WorkspaceRole);
  }
  if (input.membershipRoles.includes("manager")) roles.add("manager");
  if (input.ownsWorkspace) roles.add("owner");
  if (input.isStaffMember && !input.ownsWorkspace) roles.add("staff");
  return appRoles.filter((role) => roles.has(role));
}

export const workspaceAccessSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    roles: z.array(z.enum(appRoles)),
  }),
  z.object({
    status: z.literal("first_run"),
    roles: z.array(z.enum(appRoles)).length(0),
  }),
  z.object({
    status: z.literal("unlinked"),
    roles: z.array(z.enum(appRoles)).length(0),
  }),
  z.object({
    status: z.literal("unavailable"),
    roles: z.array(z.enum(appRoles)).length(0),
  }),
]);

export type WorkspaceAccessResult = z.infer<typeof workspaceAccessSchema>;

/**
 * Classify presentation access without promoting persisted intent into
 * workspace authority. There is no invitation table in the current schema,
 * so a persisted owner/staff role without a company, membership, or staff
 * record is deliberately treated as unresolved rather than first-run.
 */
export function classifyWorkspaceAccess(input: {
  persistedRoles: readonly string[];
  membershipRoles: readonly string[];
  ownsWorkspace: boolean;
  isStaffMember: boolean;
}): WorkspaceAccessResult {
  const roles = deriveWorkspaceRoles(input);
  const hasWorkspaceRelationship =
    input.ownsWorkspace || input.isStaffMember || input.membershipRoles.length > 0;

  if (hasWorkspaceRelationship || roles.includes("super_admin")) {
    return workspaceAccessSchema.parse({ status: "ready", roles });
  }

  if (roles.includes("owner") || roles.includes("staff")) {
    return workspaceAccessSchema.parse({ status: "unlinked", roles: [] });
  }

  return workspaceAccessSchema.parse({ status: "first_run", roles: [] });
}

/**
 * Resolve dashboard presentation access on the server using the authenticated
 * identity as the sole lookup key. This is deliberately narrower than an RBAC
 * authorization check: it reveals no company records and returns only the
 * caller's dashboard roles. It avoids treating a client-side RLS/read failure
 * as proof that an account has no workspace.
 */
export const getMyWorkspaceAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const [roleResult, ownedResult, membershipResult, staffResult] = await Promise.all([
      supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
      supabaseAdmin.from("companies").select("id").eq("owner_id", userId).limit(1),
      supabaseAdmin.from("company_members").select("role").eq("user_id", userId),
      supabaseAdmin.from("staff_members").select("id").eq("user_id", userId).limit(1),
    ]);

    const failures = [
      roleResult.error,
      ownedResult.error,
      membershipResult.error,
      staffResult.error,
    ].filter(Boolean);
    if (failures.length) {
      console.error("[workspace-access] lookup failed", {
        userId,
        queriesFailed: failures.length,
      });
      return workspaceAccessSchema.parse({ status: "unavailable", roles: [] });
    }

    return classifyWorkspaceAccess({
      persistedRoles: (roleResult.data ?? []).map((record) => record.role),
      membershipRoles: (membershipResult.data ?? []).map((record) => record.role),
      ownsWorkspace: (ownedResult.data?.length ?? 0) > 0,
      isStaffMember: (staffResult.data?.length ?? 0) > 0,
    });
  });
