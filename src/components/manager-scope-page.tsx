import type { ReactNode } from "react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { TeamShell } from "@/components/team-shell";
import { getMyManagerScopes } from "@/lib/manager-workspace.functions";

export type ManagerWorkspaceScope = Awaited<ReturnType<typeof getMyManagerScopes>>[number];

export function ManagerScopePage({
  title,
  children,
  companyId,
}: {
  title: string;
  companyId?: string;
  children: (scope: ManagerWorkspaceScope) => ReactNode;
}) {
  const read = useServerFn(getMyManagerScopes);
  const scopes = useQuery({ queryKey: ["manager-scopes"], queryFn: () => read() });
  const [company, setCompany] = useState(companyId ?? "");
  const scope = scopes.data?.find((item) => item.company_id === company) ?? scopes.data?.[0];
  return (
    <TeamShell>
      <section className="min-w-0 space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
          <div>
            <h1 className="workspace-page-title">{title}</h1>
            {scope && (
              <p className="text-sm text-muted-foreground">
                {scope.location_name ?? scope.company_name}
              </p>
            )}
          </div>
          {(scopes.data?.length ?? 0) > 1 && (
            <label className="grid gap-1 text-sm">
              Workspace
              <select
                className="rounded-md border border-border bg-card px-2 py-1"
                value={scope?.company_id}
                onChange={(event) => setCompany(event.currentTarget.value)}
              >
                {scopes.data?.map((item) => (
                  <option key={item.company_id} value={item.company_id}>
                    {item.company_name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        {scopes.isPending && <p role="status">Loading manager access…</p>}
        {scopes.isError && (
          <div role="alert">
            <p>Manager access could not be loaded.</p>
            <button
              type="button"
              className="workspace-panel__link"
              onClick={() => void scopes.refetch()}
            >
              Try again
            </button>
          </div>
        )}
        {scopes.isSuccess && !scope && (
          <p>There is no active Manager assignment on this account.</p>
        )}
        {scope && children(scope)}
      </section>
    </TeamShell>
  );
}
