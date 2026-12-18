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
import {
  classifyAuthGuard,
  sanitizeReturnTo,
  type AuthGuardState,
} from "@/lib/workspace-reliability";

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
  beforeLoad: async ({ location }) => {
    // Signal QUE test seam: Vite replaces DEV with false in production, so this
    // can only admit the explicit local visual fixture on a development server.
    // It intentionally supplies no server identity and every fixture mutation
    // control stays disabled at its consuming component.
    if (isLocalVisualDashboardFixture()) {
      return { user: { id: "local-visual-fixture" }, authState: "authenticated" as AuthGuardState };
    }
    // Local session read only: getUser() is a network call on every
    // navigation, so a slow/starved auth backend previously hung the guard
    // and then presented as a sign-out. The stored session is enough to
    // enter the shell; every server function still enforces identity, and
    // an expired/revoked token fails there, not by blanking navigation.
    // Bounded so a token-refresh stall cannot hang the route either.
    let timedOut = false;
    const sessionResult = await Promise.race([
      supabase.auth.getSession().catch((error: unknown) => ({ data: { session: null }, error })),
      new Promise<null>((resolve) =>
        setTimeout(() => {
          timedOut = true;
          resolve(null);
        }, 4_000),
      ),
    ]);
    const sessionUser =
      sessionResult && "data" in sessionResult ? sessionResult.data.session?.user : undefined;
    const errorStatus =
      sessionResult && "error" in sessionResult
        ? ((sessionResult.error as { status?: number } | null)?.status ?? null)
        : null;
    const authState = classifyAuthGuard({
      hasSessionUser: Boolean(sessionUser),
      errorStatus: sessionUser ? null : errorStatus,
      timedOut: timedOut && !sessionUser,
    });
    if (authState === "authenticated" && sessionUser) {
      return { user: sessionUser, authState };
    }
    if (typeof window === "undefined") {
      // Server: keep the thrown redirect (ssr:false shell), carrying the
      // deep link so sign-in can return to it. Transient failures also land
      // on /auth server-side, where the local session check re-runs.
      const returnTo = sanitizeReturnTo(location.href);
      throw redirect({ to: "/auth", search: { returnTo } });
    }
    // Client: do NOT throw here (hydration #418, see git history). Returning
    // a null user lets the first render match the server shell; GuardedOutlet
    // redirects anonymous visitors (with return-to) or shows a retry state
    // for transient failures — never an apparent sign-out.
    return { user: null, authState };
  },
  component: GuardedOutlet,
  errorComponent: DashboardError,
});

function DashboardError({ error }: { error: unknown }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Something broke
        </p>
        <h1 className="mt-4 font-display text-3xl">We couldn't load this page</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {error instanceof Error ? error.message : "Unexpected error."}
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
  const { user, authState } = Route.useRouteContext() as {
    user: { id: string } | null;
    authState?: AuthGuardState;
  };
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
  if (!user) {
    return authState === "transient" ? <AuthTransientRetry /> : <AuthRedirect />;
  }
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

function AuthTransientRetry() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-background px-4 text-center"
      role="alert"
    >
      <div className="max-w-md">
        <h1 className="font-display text-3xl">We couldn't verify your session</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This looks like a connection problem, not a sign-out. Your workspace is still here — try
          again in a moment.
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

function AuthRedirect() {
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.location.href });
  useEffect(() => {
    const returnTo = sanitizeReturnTo(href);
    void navigate({
      to: "/auth",
      search: { returnTo },
      replace: true,
    });
  }, [navigate, href]);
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
  useEffect(() => {
    void import("@/lib/sentry-init").then(({ captureClientError }) =>
      captureClientError(
        new Error("Workspace permissions unavailable: could not verify workspace page"),
        {
          boundary: "workspace_permissions_resolution",
        },
      ),
    );
  }, []);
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
