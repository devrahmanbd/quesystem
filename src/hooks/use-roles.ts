import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getMyWorkspaceAccess,
  type WorkspaceAccessResult,
} from "@/lib/workspace-access.functions";

export type AppRole = "super_admin" | "owner" | "staff";

/**
 * Presentation-only workspace role helper. The lookup happens server-side,
 * keyed to the authenticated identity, so a client RLS failure cannot be
 * misrepresented as an unlinked account. Server mutations still perform their
 * own authorization checks; this hook never grants authority.
 */
export function useRoles() {
  const getWorkspaceAccess = useServerFn(getMyWorkspaceAccess);
  const query = useQuery({
    queryKey: ["auth", "roles"],
    staleTime: 60_000,
    queryFn: async (): Promise<WorkspaceAccessResult> => await getWorkspaceAccess(),
  });

  const accessUnavailable = query.data?.status === "unavailable";
  const roles = query.data?.status === "ready" ? (query.data.roles as AppRole[]) : [];
  const hasRole = (r: AppRole) => roles.includes(r);
  const hasAnyRole = (rs: AppRole[]) => rs.some((r) => roles.includes(r));

  return {
    roles,
    loading: query.isLoading,
    error: query.error,
    accessUnavailable,
    retry: query.refetch,
    hasRole,
    hasAnyRole,
    isSuperAdmin: hasRole("super_admin"),
    isOwner: hasRole("owner"),
    isStaff: hasRole("staff"),
  };
}
