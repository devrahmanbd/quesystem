import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const appRoles = ["super_admin", "owner", "staff"] as const;
export type WorkspaceRole = (typeof appRoles)[number];

export function deriveWorkspaceRoles(input: {
  persistedRoles: readonly string[];
  membershipRoles: readonly string[];
  ownsWorkspace: boolean;
  isStaffMember: boolean;
}): WorkspaceRole[] {
  const roles = new Set<WorkspaceRole>();
  for (const role of [...input.persistedRoles, ...input.membershipRoles]) {
    if ((appRoles as readonly string[]).includes(role)) roles.add(role as WorkspaceRole);
  }
  if (input.ownsWorkspace) roles.add("owner");
  if (input.isStaffMember) roles.add("staff");
  return appRoles.filter((role) => roles.has(role));
}

const workspaceAccessSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    roles: z.array(z.enum(appRoles)),
  }),
  z.object({
    status: z.literal("unavailable"),
    roles: z.array(z.enum(appRoles)).length(0),
  }),
]);

export type WorkspaceAccessResult = z.infer<typeof workspaceAccessSchema>;

/**
 * Resolve dashboard presentation access on the server using the authenticated
 * identity as the sole lookup key. This is deliberately narrower than an RBAC
 * authorization check: it reveals no company records and returns only the
 * caller's dashboard roles. It avoids treating a client-side RLS/read failure
 * as proof that an account has no workspace.
 */
export const getMyWorkspaceAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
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

    return workspaceAccessSchema.parse({
      status: "ready",
      roles: deriveWorkspaceRoles({
        persistedRoles: (roleResult.data ?? []).map((record) => record.role),
        membershipRoles: (membershipResult.data ?? []).map((record) => record.role),
        ownsWorkspace: (ownedResult.data?.length ?? 0) > 0,
        isStaffMember: (staffResult.data?.length ?? 0) > 0,
      }),
    });
  });
