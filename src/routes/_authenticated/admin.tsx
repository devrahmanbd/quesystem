import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { createServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DashboardShell } from "@/components/dashboard-shell";

const checkIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "super_admin" });
    return { isAdmin: !!data };
  });

export const Route = createFileRoute("/_authenticated/admin")({ component: AdminPage });

function AdminPage() {
  const check = useServerFn(checkIsAdmin);
  const { data, isLoading } = useQuery({ queryKey: ["is-admin"], queryFn: () => check() });

  return (
    <DashboardShell>
      <div className="rounded-xl border border-border bg-card p-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Phase 5</p>
        <h1 className="mt-3 font-display text-3xl">Platform admin</h1>
        {isLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Checking access…</p>
        ) : data?.isAdmin ? (
          <p className="mt-3 text-sm text-muted-foreground">
            You're a super admin. Tenant management, suspension and usage stats land in Phase 5.
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            You don't have super admin access. This area lists all tenants once Phase 5 ships.
          </p>
        )}
      </div>
    </DashboardShell>
  );
}
