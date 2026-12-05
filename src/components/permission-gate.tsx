/** Permission gate component (moved out of use-permissions so that
 * hook file only exports the hook). */
import { usePermissions } from "@/hooks/use-permissions";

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
