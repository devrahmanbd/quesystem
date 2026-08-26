import { type ReactNode } from "react";
import { TrialBanner } from "@/components/trial-banner";
import { TeamShell } from "@/components/team-shell";
import { useWorkspaceShell } from "@/components/workspace-shell-context";
import { WorkspaceShellProvider } from "@/components/workspace-shell-context";

/*
 * Cloud Ledger design reminder: every authenticated operational route uses
 * the same calm, capability-led workspace chrome. Children of TeamShell stay
 * content-only; standalone administrative surfaces compose the canonical
 * shell instead of reviving a second, flat dashboard navigation system.
 */

export function DashboardShell({ children }: { children: ReactNode }) {
  const insideWorkspaceShell = useWorkspaceShell();

  if (insideWorkspaceShell) {
    return (
      <>
        <TrialBanner />
        <section className="container-editorial py-6 sm:py-8 lg:py-10">{children}</section>
      </>
    );
  }

  return (
    <WorkspaceShellProvider>
      <TeamShell>
        <TrialBanner />
        <section className="container-editorial py-6 sm:py-8 lg:py-10">{children}</section>
      </TeamShell>
    </WorkspaceShellProvider>
  );
}
