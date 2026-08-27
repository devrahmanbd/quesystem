import { Link, createFileRoute } from "@tanstack/react-router";
import { DashboardShell } from "@/components/dashboard-shell";

/**
 * Phase 9 design reminder: this legacy administrator route is a static
 * retirement surface. It cannot fetch evidence, poll, start drills, or offer
 * a recovery action; those reads live only in /dashboard/reliability.
 */
export const Route = createFileRoute("/_authenticated/admin/dr")({
  component: RetiredAdminDrPage,
});

function RetiredAdminDrPage() {
  return (
    <DashboardShell>
      <main className="mx-auto max-w-3xl space-y-5 p-6" aria-labelledby="retired-dr-title">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Retired administrator route
        </p>
        <h1 id="retired-dr-title" className="text-2xl font-semibold tracking-tight">
          Disaster-recovery control actions are not available here
        </h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Backup execution, restoration, WAL updates, drill creation, and alert delivery are outside
          the application boundary. The canonical reliability console is read-only and never treats
          missing evidence as healthy.
        </p>
        <Link
          to="/dashboard/reliability"
          className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 py-2 text-sm font-medium underline-offset-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View recovery evidence
        </Link>
      </main>
    </DashboardShell>
  );
}
