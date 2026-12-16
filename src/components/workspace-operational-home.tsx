import { UsersRound } from "@/components/icons";

export function WorkspaceAccessEmpty() {
  return (
    <section
      className="workspace-panel mx-auto max-w-xl text-center"
      aria-labelledby="workspace-access-title"
    >
      <span className="workspace-empty-state__icon mx-auto" aria-hidden="true">
        <UsersRound size={20} strokeWidth={1.8} />
      </span>
      <p className="workspace-eyebrow mt-4">Workspace access</p>
      <h1
        id="workspace-access-title"
        className="workspace-display mt-2 text-2xl font-bold text-[var(--que-ink)]"
      >
        Your workspace is not ready yet
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm text-[var(--que-ink-muted)]">
        Ask your account owner to link your account to a workspace, then return here to manage your
        assigned work.
      </p>
    </section>
  );
}
