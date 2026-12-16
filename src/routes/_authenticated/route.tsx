import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
  Link,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import {
  hasCapabilityRequirement,
  isCapabilityRequirementDiscoverable,
  isRegistryProtectedNamespace,
  routePolicyForPath,
} from "@/lib/capability-registry";
import { authenticatedRobotsDirectives } from "@/lib/public-seo";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated")({
  // Phase 3.4: one inherited head policy — every authenticated surface
  // carries `noindex, nofollow, noarchive` on BOTH the robots and the
  // googlebot meta so workspace content can never be indexed, even if a
  // new page is mounted outside the permission guard.
  head: () => {
    const { robots, googlebot } = authenticatedRobotsDirectives();
    return {
      meta: [
        { name: "robots", content: robots },
        { name: "googlebot", content: googlebot },
      ],
    };
  },
  ssr: false,
  beforeLoad: async () => {
    // Signal QUE test seam: Vite replaces DEV with false in production, so this
    // can only admit the explicit local visual fixture on a development server.
    // It intentionally supplies no server identity and every fixture mutation
    // control stays disabled at its consuming component.
    if (isLocalVisualDashboardFixture()) {
      return { user: { id: "local-visual-fixture" } };
    }
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      // Server: keep the thrown redirect (this route is ssr:false, so the
      // server never renders its component; the redirect is the honest
      // response for a document request it would otherwise have to serve).
      if (typeof window === "undefined") throw redirect({ to: "/auth" });
      // Client: do NOT throw here. On the initial document load this
      // beforeLoad runs before hydration commits, and an anonymous session
      // fails locally in microseconds — a redirect thrown at that point
      // changes the matched route before React hydrates, so the first
      // client render (/auth, with its own head) is hydrated against the
      // server document for the protected route: React hydration error
      // #418 and a full client-side tree regeneration. Returning a null
      // user instead lets the first render match the server shell;
      // GuardedOutlet then performs the /auth redirect from an effect,
      // after hydration, as an ordinary navigation.
      return { user: null };
    }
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
  const { user } = Route.useRouteContext();
  const localVisualFixture = isLocalVisualDashboardFixture();
  const policy = routePolicyForPath(pathname);
  const hasCapabilityPolicy = policy?.kind === "capability";
  const { permissions, loading, error, isSuperAdmin, mfaRequired, retry } = usePermissions({
    enabled: hasCapabilityPolicy,
  });

  // The registry is a fail-closed route-discovery boundary. It does not grant
  // access: every data read and mutation remains independently enforced by
  // server functions and Postgres RLS.
  // The explicit visual fixture is compiled out of production and carries no
  // mutable data. It bypasses only route presentation gating so local browser
  // tests can verify a gated surface without manufacturing an authority claim.
  if (localVisualFixture) return <Outlet />;
  // Anonymous (client-side): beforeLoad returned a null user instead of
  // throwing a redirect, so hydration could match the server shell. Send
  // the visitor to /auth now, from an effect — never render the Outlet
  // (child routes must not mount for an anonymous session).
  if (!user) return <AuthRedirect />;
  if (isRegistryProtectedNamespace(pathname) && !policy) {
    return <AccessDenied requirement="registered capability" />;
  }
  if (!policy || policy.kind !== "capability") return <Outlet />;
  const { requirement, mode } = policy;
  if (!isCapabilityRequirementDiscoverable(requirement, mode)) {
    return <CapabilityUnavailable />;
  }
  if (isSuperAdmin) return <Outlet />;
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
  if (mfaRequired) return <MfaStepUpRequired />;
  if (error) return <PermissionsResolutionError onRetry={() => void retry()} />;
  const ok = hasCapabilityRequirement(permissions, requirement, mode);
  if (ok) return <Outlet />;

  return (
    <AccessDenied
      requirement={typeof requirement === "string" ? requirement : requirement.join(" / ")}
    />
  );
}

function AuthRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: "/auth", replace: true });
  }, [navigate]);
  // The same loading shell the permission guard uses: the first client
  // render is this shell (matching the server's ssr:false shell), and the
  // redirect happens after hydration as an ordinary navigation.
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

function CapabilityUnavailable() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Unavailable
        </p>
        <h1 className="mt-4 font-display text-3xl">This workspace surface is not released</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Its source route is intentionally held behind lifecycle and operations gates. No customer
          data or mutations have been loaded here.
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

function AccessDenied({ requirement }: { requirement: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">403</p>
        <h1 className="mt-4 font-display text-3xl">You don't have access</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Ask your account owner to grant you the{" "}
          <code className="rounded bg-muted px-1.5 py-0.5">{requirement}</code> permission.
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

function MfaStepUpRequired() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Two-factor step-up required
        </p>
        <h1 className="mt-4 font-display text-3xl">Verify your authenticator to continue</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Super admin access requires two-factor step-up. Enroll or verify your authenticator in
          dashboard security settings, then return here. No workspace data has been shown.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href="/dashboard/security"
            className="inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Open security settings
          </a>
          <Link
            to="/dashboard"
            className="inline-flex rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function PermissionsResolutionError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Workspace permissions unavailable
        </p>
        <h1 className="mt-4 font-display text-3xl">We couldn't verify this workspace page</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          No workspace data has been shown. Try again in a moment; if the problem continues, return
          to your dashboard or contact your account owner.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Try again
          </button>
          <Link
            to="/dashboard"
            className="inline-flex rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
