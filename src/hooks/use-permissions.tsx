import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyPermissions } from "@/lib/permissions.functions";
import { useCallback } from "react";

export function usePermissions() {
  const fn = useServerFn(getMyPermissions);
  const { data, isLoading } = useQuery({
    queryKey: ["my-permissions"],
    queryFn: () => fn(),
    staleTime: 60_000,
  });
  const perms = data?.permissions ?? [];
  const isSuperAdmin = data?.isSuperAdmin ?? false;
  const has = useCallback(
    (key: string) => isSuperAdmin || perms.includes(key),
    [isSuperAdmin, perms],
  );
  const hasAny = useCallback((keys: string[]) => keys.some(has), [has]);
  const hasAll = useCallback((keys: string[]) => keys.every(has), [has]);
  return { permissions: perms, isSuperAdmin, has, hasAny, hasAll, loading: isLoading };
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
