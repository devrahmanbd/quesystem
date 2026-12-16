import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useMemo } from "react";
import {
  listPermissions,
  listRolePermissions,
  setRolePermission,
} from "@/lib/permissions.functions";
import { checkIsAdmin } from "@/lib/admin.functions";
import { toast } from "sonner";

/*
 * Platform role-permission matrix. The trailing underscore in
 * `admin_.permissions` is load-bearing: it escapes the legacy
 * `admin.tsx` parent, whose beforeLoad redirects every authenticated
 * user to /root (the platform console). Nested as `admin.permissions`
 * this page was unreachable for everyone, including AAL2 super admins,
 * even though listRolePermissions/setRolePermission are live
 * super-admin + requireAal2 functions with no /root equivalent.
 * The URL is unchanged: /admin/permissions.
 */
export const Route = createFileRoute("/_authenticated/admin_/permissions")({
  component: PermissionsAdmin,
});

const EDITABLE_ROLES = ["owner", "staff"] as const;

function PermissionsAdmin() {
  const checkAdminFn = useServerFn(checkIsAdmin);
  const access = useQuery({ queryKey: ["is-admin"], queryFn: () => checkAdminFn() });
  // Same gate as the /root console: super_admin role + admin email
  // whitelist + AAL2 (checkIsAdmin). The data functions additionally
  // enforce has_role + requireAal2 server-side.
  const isSuperAdmin = access.data?.isAdmin === true;
  const loading = access.isLoading;
  const qc = useQueryClient();
  const listPermsFn = useServerFn(listPermissions);
  const listRpFn = useServerFn(listRolePermissions);
  const setRpFn = useServerFn(setRolePermission);

  const perms = useQuery({
    queryKey: ["permissions"],
    queryFn: () => listPermsFn(),
    enabled: isSuperAdmin,
  });
  const rp = useQuery({
    queryKey: ["role-permissions"],
    queryFn: () => listRpFn(),
    enabled: isSuperAdmin,
  });

  const lookup = useMemo(() => {
    const m = new Map<string, Set<string>>();
    (rp.data ?? []).forEach((r) => {
      if (!m.has(r.role)) m.set(r.role, new Set());
      m.get(r.role)!.add(r.permission_key);
    });
    return m;
  }, [rp.data]);

  const toggle = useMutation({
    mutationFn: async (v: { role: "owner" | "staff"; permission_key: string; granted: boolean }) =>
      setRpFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["role-permissions"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (loading)
    return (
      <DashboardShell>
        <p>Loading…</p>
      </DashboardShell>
    );
  if (!isSuperAdmin) {
    return (
      <DashboardShell>
        <p className="text-destructive">
          {access.data?.mfaRequired
            ? "Super admin access requires two-factor step-up. Enroll or verify your authenticator in dashboard security settings, then return here."
            : "Super admin only."}
        </p>
        {access.data?.mfaRequired && (
          <a className="mt-4 inline-block underline" href="/dashboard/security">
            Open security settings
          </a>
        )}
      </DashboardShell>
    );
  }

  const grouped: Record<string, typeof perms.data> = {};
  (perms.data ?? []).forEach((p) => {
    (grouped[p.category] ||= []).push(p);
  });

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-3xl font-bold">Role permissions</h1>
          <p className="text-muted-foreground">
            Adjust what each built-in role can do. Super admin always has every permission.
          </p>
        </header>

        {Object.entries(grouped).map(([cat, list]) => (
          <Card key={cat}>
            <CardHeader>
              <CardTitle className="capitalize">{cat}</CardTitle>
            </CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2">Permission</th>
                    {EDITABLE_ROLES.map((r) => (
                      <th key={r} className="w-24 py-2 text-center capitalize">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(list ?? []).map((p) => (
                    <tr key={p.key} className="border-b last:border-0">
                      <td className="py-2">
                        <div className="font-mono text-xs">{p.key}</div>
                        <div className="text-xs text-muted-foreground">{p.description}</div>
                      </td>
                      {EDITABLE_ROLES.map((r) => {
                        const checked = lookup.get(r)?.has(p.key) ?? false;
                        return (
                          <td key={r} className="text-center">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                toggle.mutate({
                                  role: r,
                                  permission_key: p.key,
                                  granted: v === true,
                                })
                              }
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ))}
      </div>
    </DashboardShell>
  );
}
