import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyPermissions } from "@/lib/permissions.functions";
import { withQueryTimeout } from "@/lib/query-timeout";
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
    queryFn: () => withQueryTimeout(fn(), "Workspace permissions", 12_000),
    staleTime: 60_000,
    retry: false,
  });
  const perms = useMemo(
    () => (isLocalVisualFixture ? LOCAL_VISUAL_OWNER_PERMISSIONS : (data?.permissions ?? [])),
    [isLocalVisualFixture, data?.permissions],
  );
  // Preserve the authoritative server envelope. The fixture remains local-only
  // and uses its explicit permission list rather than inventing administrator status.
  const isSuperAdmin = data?.isSuperAdmin ?? false;
  const has = useCallback(
    (key: string) => isSuperAdmin || perms.includes(key),
    [isSuperAdmin, perms],
  );
  const hasAny = useCallback((keys: string[]) => keys.some(has), [has]);
  const hasAll = useCallback((keys: string[]) => keys.every(has), [has]);
  return {
    permissions: perms,
    isSuperAdmin,
    has,
    hasAny,
    hasAll,
    loading: enabled && !isLocalVisualFixture && isLoading,
    error: isLocalVisualFixture ? null : error,
    retry: refetch,
  };
}

export function Gate({
  permission,
  children,
  fallback = null,
}: {
  permission: string | string[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { has, hasAny, loading } = usePermissions();
  if (loading) return null;
  const ok = Array.isArray(permission) ? hasAny(permission) : has(permission);
  return <>{ok ? children : fallback}</>;
}
