import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "super_admin" | "owner" | "staff";

/**
 * Client-side RBAC helper. Reads `user_roles` for the current session.
 * Server-side mutations still re-check via `has_role` RPC — this is only
 * for hiding UI affordances the user can't act on.
 */
export function useRoles() {
  const query = useQuery({
    queryKey: ["auth", "roles"],
    staleTime: 60_000,
    queryFn: async (): Promise<AppRole[]> => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return [];
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", uid);
      if (error) return [];
      return (data ?? []).map((r) => r.role as AppRole);
    },
  });

  const roles = query.data ?? [];
  const hasRole = (r: AppRole) => roles.includes(r);
  const hasAnyRole = (rs: AppRole[]) => rs.some((r) => roles.includes(r));

  return {
    roles,
    loading: query.isLoading,
    hasRole,
    hasAnyRole,
    isSuperAdmin: hasRole("super_admin"),
    isOwner: hasRole("owner"),
    isStaff: hasRole("staff"),
  };
}
