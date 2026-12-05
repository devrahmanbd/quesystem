/**
 * QUE Agent — explicitly staged shell.
 *
 * Contract 1.0.0 (2026-11-22 workspace redesign). There is NO agent: no
 * provider key, no live inference, no agent action capability, no autonomous
 * actions, no approvals queue, no activity history. This page shows that
 * state plainly — the designed execution lifecycle, the three missing
 * pieces, and what enabling would require — and offers no chat input, no
 * task list, and no fake run. A chat box here would pretend an agent is
 * listening; there is nothing listening.
 *
 * Owner-only surface (the staged section is owner-only in the rail); staff
 * reaching the URL directly get the role notice, not the content.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useRoles } from "@/hooks/use-roles";
import { WorkspaceModuleHeader } from "@/components/workspace-module-header";

export const Route = createFileRoute("/_authenticated/dashboard/agent")({
  component: AgentPage,
  head: () => ({
    meta: [
      { title: "QUE Agent — Staged — Que Workspace" },
      {
        name: "description",
        content: "QUE Agent is staged, not live: no agent, no provider key, no autonomous actions.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

const LIFECYCLE = [
  "Analyzing",
  "Preparing",
  "Awaiting approval",
  "Executing",
  "Completed",
  "Failed",
] as const;

function AgentPage() {
  const { isOwner, isSuperAdmin, loading } = useRoles();
  const isManager = isOwner || isSuperAdmin;

  return (
    <section className="space-y-6" aria-label="QUE Agent">
      <WorkspaceModuleHeader
        eyebrow="QUE Agent — Staged"
        title="QUE Agent"
        description="There is no agent running. This page is the honest preview of the agent experience the product definition stages as ecosystem expansion — what it would do, what it would need, and what is missing today."
      />

      {loading ? (
        <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading agent state">
          <div className="workspace-skeleton h-24 w-full" />
          <div className="workspace-skeleton h-24 w-full" />
        </div>
      ) : !isManager ? (
        <div className="workspace-module-state" role="status">
          <h2 className="workspace-module-state__title">QUE Agent is an owner surface</h2>
          <p className="workspace-module-state__body">
            Agent configuration and approvals belong to the workspace owner. Staff work from Today —
            their own day, their own appointments.
          </p>
        </div>
      ) : (
        <>
          <div className="workspace-module-state" role="status">
            <h2 className="workspace-module-state__title">No agent is running</h2>
            <p className="workspace-module-state__body">
              Nothing is analyzing, preparing, executing, or awaiting approval. There are no tasks,
              no recommendations, no approval requests, and no activity history — because nothing is
              executing. Three pieces are missing, and each one is a real blocker:
            </p>
            <ul className="workspace-module-state__list">
              <li>
                <strong>No provider key.</strong> The LiteLLM gateway is alive on staging, but no
                real provider key exists anywhere, so live inference is unproven — the gateway
                cannot infer.
              </li>
              <li>
                <strong>No agent action capability.</strong> There is no agent booking tool, so an
                agent could not book, confirm, or reschedule anything even if it could think.
              </li>
              <li>
                <strong>No approval or audit surface for agent actions.</strong> Autonomous actions
                need pre-authorized scope plus approval for consequential steps, with activity
                visible, auditable, and recoverable. None of that is wired to an agent.
              </li>
            </ul>
          </div>

          <div className="workspace-module-state">
            <h2 className="workspace-module-state__title">The designed execution lifecycle</h2>
            <p className="workspace-module-state__body">
              When an agent exists, every run will move through these states — and a run will never
              appear completed while it is still processing. Today every state reads the same: no
              runs yet.
            </p>
            <ol className="workspace-agent-lifecycle">
              {LIFECYCLE.map((state) => (
                <li key={state} className="workspace-agent-lifecycle__step">
                  <span className="workspace-agent-lifecycle__name">{state}</span>
                  <span className="workspace-agent-lifecycle__state">No runs yet</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="workspace-module-note" role="note">
            <p>What enabling the agent would require, in order:</p>
            <p>
              1. A real provider key, configured securely for the LiteLLM gateway. 2. An agent
              booking tool with tenant-scoped permissions. 3. An approval policy for consequential
              actions, with audit and recovery. 4. The owner explicitly re-staging the agent into
              the product — the scope call that has not been made.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
