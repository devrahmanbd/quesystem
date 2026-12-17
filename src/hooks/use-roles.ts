import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyWorkspaceAccess, type WorkspaceAccessResult } from "@/lib/workspace-access.functions";
import { withAbortableTimeout } from "@/lib/query-timeout";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_WORKSPACE_ACCESS,
} from "@/lib/local-visual-dashboard-fixture";

export type AppRole = "super_admin" | "owner" | "manager" | "staff";

/**
 * Presentation-only workspace role helper. The lookup happens server-side,
 * keyed to the authenticated identity, so a client RLS failure cannot be
 * misrepresented as an unlinked account. Server mutations still perform their
 * own authorization checks; this hook never grants authority.
 */
export function useRoles() {
  const getWorkspaceAccess = useServerFn(getMyWorkspaceAccess);
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const query = useQuery({
    queryKey: ["auth", "roles"],
    enabled: !isLocalVisualFixture,
    staleTime: 60_000,
    // Transient envelope failures must not blank the workspace rail.
    retry: 2,
    retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
    queryFn: ({ signal }): Promise<WorkspaceAccessResult> =>
      withAbortableTimeout(
        (s) => getWorkspaceAccess({ signal: s }),
        "Workspace access",
        12_000,
        signal,
      ),
  });

  const access = isLocalVisualFixture ? LOCAL_VISUAL_WORKSPACE_ACCESS : query.data;
  const accessStatus = access?.status;
  const accessUnavailable = accessStatus === "unavailable";
  const accessFirstRun = accessStatus === "first_run";
  const accessUnlinked = accessStatus === "unlinked";
  const roles = accessStatus === "ready" && access ? (access.roles as AppRole[]) : [];
  const hasRole = (r: AppRole) => roles.includes(r);
  const hasAnyRole = (rs: AppRole[]) => rs.some((r) => roles.includes(r));

  return {
    roles,
    loading: !isLocalVisualFixture && query.isLoading,
    error: isLocalVisualFixture ? null : query.error,
    accessStatus,
    accessUnavailable,
    accessFirstRun,
    accessUnlinked,
    retry: query.refetch,
    hasAccessData: query.data !== undefined || isLocalVisualFixture,
    hasRole,
    hasAnyRole,
    isSuperAdmin: hasRole("super_admin"),
    isOwner: hasRole("owner"),
    isStaff: hasRole("staff"),
    isManager: hasRole("manager"),
  };
}
