import { createFileRoute, Outlet, redirect, useRouterState, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { permissionForPath } from "@/lib/route-permissions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: GuardedOutlet,
  errorComponent: DashboardError,
});

function DashboardError({ error }: { error: Error }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Something broke
        </p>
        <h1 className="mt-4 font-display text-3xl">We couldn't load this page</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {error?.message ?? "Unexpected error."}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

function GuardedOutlet() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const required = permissionForPath(pathname);
  const { has, hasAny, loading, isSuperAdmin } = usePermissions();

  if (!required || isSuperAdmin) return <Outlet />;
  if (loading) {
    return (
      <div
        data-testid="dashboard-guard-loading"
        className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        Loading workspace…
      </div>
    );
  }
  const ok = Array.isArray(required) ? hasAny(required) : has(required);
  if (ok) return <Outlet />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">403</p>
        <h1 className="mt-4 font-display text-3xl">You don't have access</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Ask your account owner to grant you the{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">
            {Array.isArray(required) ? required.join(" / ") : required}
          </code>{" "}
          permission.
        </p>
        <Link
          to="/dashboard"
          className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
