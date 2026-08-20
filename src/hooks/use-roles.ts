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
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", uid);
      if (error) return [];
      let roles = (data ?? []).map((r) => r.role as AppRole);
      // Derivation fallback: a user with no `user_roles` rows yet (fresh
      // signup) but who owns a company or belongs to one should still see
      // the matching dashboard surface instead of the dead-end "workspace
      // not ready" card. `user_roles` remains the authority source for
      // anything privileged; this only covers the bootstrap window until
      // the role grant lands. Server functions re-check authority through
      // `has_role` and explicit table ownership, so nothing elevated is
      // granted here.
      if (roles.length === 0) {
        const [{ data: owned }, { data: member }] = await Promise.all([
          supabase.from("companies").select("id").eq("owner_id", uid).maybeSingle(),
          supabase
            .from("company_members")
            .select("company_id")
            .eq("user_id", uid)
            .maybeSingle(),
        ]);
        if (owned?.id) roles = ["owner"];
        else if (member?.company_id) roles = ["staff"];
      }
      return roles;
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
