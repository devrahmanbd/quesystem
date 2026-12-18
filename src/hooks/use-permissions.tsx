import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyPermissions } from "@/lib/permissions.functions";
import { withAbortableTimeout } from "@/lib/query-timeout";
import { useCallback, useMemo } from "react";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_OWNER_PERMISSIONS,
} from "@/lib/local-visual-dashboard-fixture";

export function usePermissions({ enabled = true }: { enabled?: boolean } = {}) {
  const fn = useServerFn(getMyPermissions);
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["my-permissions"],
    enabled: enabled && !isLocalVisualFixture,
    queryFn: ({ signal }) =>
      withAbortableTimeout((s) => fn({ signal: s }), "Workspace permissions", 12_000, signal),
    staleTime: 60_000,
    // Transient envelope failures (session just established, pool hiccup)
    // must not dead-end the owner on a 403/unavailable screen.
    retry: 2,
    retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
  });
  const perms = useMemo(
    () => (isLocalVisualFixture ? LOCAL_VISUAL_OWNER_PERMISSIONS : (data?.permissions ?? [])),
    [isLocalVisualFixture, data?.permissions],
  );
  // Preserve the authoritative server envelope. The fixture remains local-only
  // and uses its explicit permission list rather than inventing administrator status.
  const isSuperAdmin = data?.isSuperAdmin ?? false;
  // AAL1 super admin: Data API access is AAL2-gated at the database hook,
  // so no permission envelope exists until authenticator step-up.
  const mfaRequired = data?.mfaRequired ?? false;
  const has = useCallback(
    (key: string) => isSuperAdmin || perms.includes(key),
    [isSuperAdmin, perms],
  );
  const hasAny = useCallback((keys: string[]) => keys.some(has), [has]);
  const hasAll = useCallback((keys: string[]) => keys.every(has), [has]);
  return {
    permissions: perms,
    isSuperAdmin,
    mfaRequired,
    has,
    hasAny,
    hasAll,
    loading: enabled && !isLocalVisualFixture && isLoading,
    error: isLocalVisualFixture ? null : error,
    retry: refetch,
    hasPermissionData: isLocalVisualFixture || data !== undefined,
  };
}
