import { createFileRoute, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import dashboardFixesCss from "../../styles/dashboard-fixes.css?url";
import { useRoles } from "@/hooks/use-roles";
import { TeamShell } from "@/components/team-shell";
import { WorkspaceErrorState } from "@/components/workspace-error-state";
import { IntentPrefetcher } from "@/components/intent-prefetcher";
import { WorkspaceShellProvider } from "@/components/workspace-shell-context";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardLayout,
  pendingComponent: DashboardPending,
  // Phase C: show the skeleton immediately — holding the previous page
  // at the new URL for ~5s was the stale-page flash defect.
  pendingMs: 0,
  errorComponent: ({ error, reset }) => (
    <WorkspaceErrorState
      error={error instanceof Error ? error : new Error("Workspace route failed")}
      reset={reset}
    />
  ),
  head: () => ({
    meta: [
      { title: "Workspace — Que" },
      {
        name: "description",
        content: "Manage appointments, availability, and customer work in your Que workspace.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "googlebot", content: "noindex, nofollow, noarchive" },
    ],
    // Phase C dashboard fixes (responsive decision card, workline wrap,
    // calendar grid): a separate stylesheet, never added to styles.css.
    links: [
      {
        rel: "stylesheet",
        href: dashboardFixesCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
  }),
});

const staffEntry = {
  "/dashboard/bookings": "/staff/bookings",
  "/dashboard/calendar": "/staff/calendar",
  "/dashboard/services": "/staff/services",
} as const;

function DashboardLayout() {
  const localVisualFixture = isLocalVisualDashboardFixture();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const destination = Object.hasOwn(staffEntry, pathname)
    ? staffEntry[pathname as keyof typeof staffEntry]
    : undefined;
  const roles = useRoles();

  if (destination && !localVisualFixture) {
    if (roles.loading) return <DashboardPending />;
    if (roles.error || roles.accessUnavailable) {
      return (
        <WorkspaceErrorState
          error={roles.error ?? new Error("Workspace access is unavailable.")}
          reset={() => void roles.retry()}
        />
      );
    }
    if (roles.isStaff && !roles.isOwner && !roles.isSuperAdmin && !roles.isManager) {
      return <Navigate to={destination} replace />;
    }
  }

  // The fixture route is a DEV-only, static visual specimen. It mounts the
  // real shared shell using only the explicit local fixture envelopes exposed
  // by its hooks, so browser tests can validate responsive navigation without
  // querying an account service. Production builds compile the fixture guard
  // to false, so no production route can bypass authenticated shell authority.
  if (localVisualFixture) {
    return (
      <WorkspaceShellProvider>
        <TeamShell>
          <Outlet />
          <IntentPrefetcher />
        </TeamShell>
      </WorkspaceShellProvider>
    );
  }

  return (
    <WorkspaceShellProvider>
      <TeamShell>
        <Outlet />
        {/*
         * Phase 7.1: the intent prefetcher renders the closed set of
         * likely-next-route anchors so the router's `defaultPreload: "intent"`
         * can warm their chunks on hover/focus. It mounts after the outlet so
         * it never delays first paint or shifts layout (sr-only).
         */}
        <IntentPrefetcher />
      </TeamShell>
    </WorkspaceShellProvider>
  );
}

function DashboardPending() {
  return (
    <WorkspaceShellProvider>
      <TeamShell>
        <section
          className="grid gap-6"
          role="status"
          aria-busy="true"
          aria-live="polite"
          aria-label="Loading workspace"
        >
          <div className="space-y-3">
            <div className="workspace-skeleton h-4 w-24" />
            <div className="workspace-skeleton h-9 w-[min(20rem,72vw)]" />
            <div className="workspace-skeleton h-4 w-[min(28rem,88vw)]" />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="workspace-skeleton h-64 lg:col-span-2" />
            <div className="workspace-skeleton h-64" />
          </div>
        </section>
      </TeamShell>
    </WorkspaceShellProvider>
  );
}
