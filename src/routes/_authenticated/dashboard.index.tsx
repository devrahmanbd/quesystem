import { CompanyLocalDateSchema } from "@/lib/availability-contract";
import { createFileRoute, useRouter } from "@tanstack/react-router";

import { useRoles } from "@/hooks/use-roles";
import { CircleAlert, RefreshCw } from "@/components/icons";
import { BusinessHome } from "@/components/business-home";
import { DecisionDeck } from "@/components/decision-deck";
import { OwnerWorkspaceRunway } from "@/components/owner-workspace-runway";
import { StaffFlowView } from "@/components/staff-flow-view";
import { WorkspaceAccessEmpty } from "@/components/workspace-operational-home";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  validateSearch: (search: Record<string, unknown>): { view?: "schedule"; day?: string } => {
    if (search.view !== "schedule") return {};
    const day = CompanyLocalDateSchema.safeParse(search.day);
    return day.success ? { view: "schedule", day: day.data } : { view: "schedule" };
  },
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Home — Que Workspace" },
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
 * decision, a chronological run sheet, and the Workline as context. The deck
 * owns its complete resilient data contract, including company resolution and
 * partial-degradation behavior. Do not add a second pulse gate here: a
 * secondary query must not hide the primary owner surface.
 */
function OwnerDashboard() {
  const { view, day } = Route.useSearch();
  return view === "schedule" ? <DecisionDeck key={day ?? "today"} companyName={null} initialDay={day} /> : <BusinessHome />;
}

function FirstWorkspace({ onCreated }: { onCreated: () => void }) {
  return <OwnerWorkspaceRunway onCreated={onCreated} />;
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
