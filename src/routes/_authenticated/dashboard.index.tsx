import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { getOwnerWorkspacePulse } from "@/lib/workspace-pulse.functions";

import { useRoles } from "@/hooks/use-roles";
import { CircleAlert, RefreshCw } from "@/components/icons";
import { DecisionDeck } from "@/components/decision-deck";
import { OwnerWorkspaceRunway } from "@/components/owner-workspace-runway";
import { StaffFlowView } from "@/components/staff-flow-view";
import { WorkspaceAccessEmpty } from "@/components/workspace-operational-home";
import { useWorkspaceHealth } from "@/components/workspace-health";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Today — Que Workspace" },
      {
        name: "description",
        content: "View your next appointments and the work that needs attention in Que Workspace.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function Dashboard() {
  const router = useRouter();
  const {
    isOwner,
    isSuperAdmin,
    isStaff,
    loading,
    error,
    accessFirstRun,
    accessUnlinked,
    accessUnavailable,
    retry,
  } = useRoles();
  const handleWorkspaceCreated = () => {
    void router.invalidate();
  };

  if (loading) return <DashboardLoading />;
  if (error || accessUnavailable)
    return <WorkspaceAccessResolutionError onRetry={() => void retry()} />;
  if (accessFirstRun) return <FirstWorkspace onCreated={handleWorkspaceCreated} />;
  if (accessUnlinked) return <WorkspaceAccessEmpty />;
  if (isOwner || isSuperAdmin) return <OwnerDashboard />;
  if (isStaff) return <StaffDashboard />;
  return <FirstWorkspace onCreated={handleWorkspaceCreated} />;
}

function WorkspaceAccessResolutionError({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="workspace-home workspace-home--error" role="alert" aria-live="assertive">
      <div className="workspace-deck workspace-deck--error">
        <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="workspace-decision__title">Workspace access could not be verified</p>
          <p className="workspace-decision__why">
            QUE could not confirm your workspace assignment right now. No workspace data has been
            shown. Try again in a moment; if the problem continues, contact your account owner.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="workspace-button workspace-button--secondary whitespace-nowrap"
        >
          <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
          Try again
        </button>
      </div>
    </section>
  );
}

/**
 * Phase 5.1: the owner home leads with the Decision Deck — one lead
 * decision, a chronological run sheet, and the Workline as context. The
 * legacy pulse query stays: the deck itself derives its decision from the
 * deck endpoint, and the pulse remains the source for the company name
 * displayed in the heading. The two caches are intentionally separate.
 */
function OwnerDashboard() {
  const getPulse = useServerFn(getOwnerWorkspacePulse);
  const { observeFailure } = useWorkspaceHealth();
  const {
    data: pulse,
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["owner-workspace-pulse"],
    queryFn: () => getPulse(),
    staleTime: 30_000,
    retry: 1,
  });
  useEffect(() => {
    if (error) observeFailure("getOwnerWorkspacePulse", error);
  }, [error, observeFailure]);

  if (isLoading) return <DashboardLoading />;
  if (error) return <OwnerPulseError onRetry={() => void refetch()} />;
  if (!pulse) return <FirstWorkspace onCreated={() => void refetch()} />;
  return <DecisionDeck companyName={pulse.company?.name ?? null} />;
}

function FirstWorkspace({ onCreated }: { onCreated: () => void }) {
  return <OwnerWorkspaceRunway onCreated={onCreated} />;
}

/**
 * The route-level identity query is separate from the Decision Deck query. If
 * it fails, do not throw through the authenticated boundary: that would turn a
 * recoverable dependency outage into a blank route and hide the deck's own
 * deliberate degraded-state contract. Keep the copy operational, disclose
 * that today's decision surface is unavailable, and expose one local retry.
 */
function OwnerPulseError({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="workspace-home workspace-home--error" role="alert" aria-live="assertive">
      <div className="workspace-deck workspace-deck--error">
        <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="workspace-decision__title">Your workspace overview could not load</p>
          <p className="workspace-decision__why">
            Today&apos;s decision surface is temporarily unavailable. No unverified workspace data
            is shown.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="workspace-button workspace-button--secondary whitespace-nowrap"
        >
          <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
          Try again
        </button>
      </div>
    </section>
  );
}

/**
 * Phase 5.2: the staff home leads with the Flow View — one lead (the next
 * appointment and its preparation state), a personal chronological queue,
 * availability status, and the Workline as operational context. The flow
 * view owns its own query; the route does not carry a staff pulse query
 * anymore, because the deck's twin lives entirely in the component and
 * observes its own failures through the shared health contract.
 */
function StaffDashboard() {
  return <StaffFlowView />;
}

function DashboardLoading() {
  return (
    <section
      className="workspace-home"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading your workspace overview"
    >
      <div className="space-y-3">
        <div className="workspace-skeleton h-3 w-28" />
        <div className="workspace-skeleton h-11 w-[min(22rem,80vw)]" />
        <div className="workspace-skeleton h-4 w-[min(28rem,88vw)]" />
      </div>
      <div className="workspace-home__grid">
        <div className="workspace-skeleton min-h-96 rounded-2xl" />
        <div className="workspace-skeleton min-h-72 rounded-2xl" />
      </div>
    </section>
  );
}
