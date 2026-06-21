import { createFileRoute } from "@tanstack/react-router";
import { DashboardShell } from "@/components/dashboard-shell";

export const Route = createFileRoute("/_authenticated/staff")({ component: StaffPage });

function StaffPage() {
  return (
    <DashboardShell>
      <div className="rounded-xl border border-border bg-card p-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Phase 3</p>
        <h1 className="mt-3 font-display text-3xl">Staff queue</h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
          Staff members will see their assigned bookings here. Coming in Phase 3 — reply "Phase 3" to build it.
        </p>
      </div>
    </DashboardShell>
  );
}
