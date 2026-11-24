/**
 * MCP control centre — explicitly staged shell.
 *
 * Contract 1.0.0 (2026-11-22 workspace redesign). There is NO live MCP
 * endpoint: the MCP server code exists (19 tools, auth, rate-limit, tests)
 * but is unbuilt (no dist/), undeployed, and nothing is listening; all 19
 * handlers proxy to API v1, which is retired. This page shows that state,
 * what re-pointing and hosting would require, and the one real control that
 * exists today: the governed developer keys, which can be listed and revoked
 * here. Those keys are test-only and API-disabled — they cannot authenticate
 * an MCP connection or anything else — and the page says so.
 *
 * Owner-only surface (the staged section is owner-only in the rail); staff
 * reaching the URL directly get the role notice, not the content.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { usePermissions } from "@/hooks/use-permissions";
import { useRoles } from "@/hooks/use-roles";
import { getMyCompany } from "@/lib/companies.functions";
import {
  listGovernedDeveloperKeys,
  revokeGovernedDeveloperKey,
} from "@/lib/governed-developer-keys.functions";
import type { GovernedDeveloperKey } from "@/lib/governed-developer-keys";
import { WorkspaceModuleHeader } from "@/components/workspace-module-header";

export const Route = createFileRoute("/_authenticated/dashboard/mcp")({
  component: McpPage,
  head: () => ({
    meta: [
      { title: "MCP control centre — Staged — Que Workspace" },
      {
        name: "description",
        content: "MCP is staged, not live: no endpoint, no listener, no connection.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function formatDate(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(parsed);
}

function McpPage() {
  const { isOwner, isSuperAdmin, loading: rolesLoading } = useRoles();
  const isManager = isOwner || isSuperAdmin;
  const getMine = useServerFn(getMyCompany);
  const listKeys = useServerFn(listGovernedDeveloperKeys);
  const revokeKey = useServerFn(revokeGovernedDeveloperKey);
  const { has } = usePermissions();
  const canManageKeys = has("developer_keys.manage");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  const companyQuery = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });
  const company = companyQuery.data;
  const keysQuery = useQuery({
    queryKey: ["governed-developer-keys", company?.id],
    queryFn: () => listKeys({ data: { companyId: company!.id } }),
    enabled: Boolean(company?.id && canManageKeys),
  });

  async function handleRevoke(key: GovernedDeveloperKey) {
    if (!company) return;
    setOperationError(null);
    setRevokingId(key.id);
    try {
      await revokeKey({
        data: {
          companyId: company.id,
          developerKeyId: key.id,
          expectedVersion: key.operation_version,
        },
      });
      await keysQuery.refetch();
    } catch (error) {
      setOperationError(
        error instanceof Error ? error.message : "Credential revocation could not be verified.",
      );
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <section className="space-y-6" aria-label="MCP control centre">
      <WorkspaceModuleHeader
        eyebrow="MCP — Staged"
        title="MCP control centre"
        description="Model Context Protocol access for authorized external agents — as a staged shell, not a live service. Nothing here is connected, and no connection is shown as live."
      />

      {rolesLoading ? (
        <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading MCP state">
          <div className="workspace-skeleton h-24 w-full" />
          <div className="workspace-skeleton h-24 w-full" />
        </div>
      ) : !isManager ? (
        <div className="workspace-module-state" role="status">
          <h2 className="workspace-module-state__title">MCP is an owner surface</h2>
          <p className="workspace-module-state__body">
            External-agent access belongs to the workspace owner. Staff work from Today — their
            own day, their own appointments.
          </p>
        </div>
      ) : (
        <>
          <div className="workspace-module-state" role="status">
            <h2 className="workspace-module-state__title">No MCP endpoint is live</h2>
            <p className="workspace-module-state__body">
              The MCP server code exists — 19 tools, auth, rate-limit, tests — but it is unbuilt
              (no compiled output), undeployed, and nothing is listening. All 19 tool handlers
              proxy to API v1, which is retired, so there is no live API surface for them to
              call. Connection status, usage, scopes, and tool permissions are therefore all
              empty: there is no connection to report on, and this page will not draw one.
            </p>
            <p className="workspace-module-state__body">
              What a live MCP would require: a live API surface for the tools to call (or a
              re-point), a build, a host, and an owner decision to stage MCP into the product.
            </p>
          </div>

          <div className="workspace-module-state">
            <h2 className="workspace-module-state__title">Governed developer keys</h2>
            <p className="workspace-module-state__body">
              The one real control in this area. MCP has no separate credential — API access is
              governed by these tenant-scoped developer keys. Every key is test-only and
              API-disabled: no issued value can authenticate a route, call a provider, invoke
              an MCP server, or start any automation. Revoking a key is immediate and permanent
              for that key.
            </p>
            {!canManageKeys ? (
              <p className="workspace-module-state__body" role="status">
                Key management needs the <code>developer_keys.manage</code> capability. An owner
                can grant it to an authorized operator.
              </p>
            ) : keysQuery.isPending ? (
              <p className="workspace-module-state__body" role="status" aria-busy="true">
                Loading keys…
              </p>
            ) : keysQuery.isError ? (
              <p className="workspace-module-state__body" role="alert">
                Keys could not be loaded. No key state is shown.
              </p>
            ) : (keysQuery.data ?? []).length === 0 ? (
              <p className="workspace-module-state__body" role="status">
                No developer keys exist for this workspace. Keys are issued from the Developers
                page; they arrive API-disabled and stay that way while MCP is staged.
              </p>
            ) : (
              <ul className="workspace-mcp-keys">
                {(keysQuery.data ?? []).map((key) => (
                  <li key={key.id} className="workspace-mcp-keys__row">
                    <span className="workspace-mcp-keys__identity">
                      <span className="workspace-mcp-keys__label">{key.label}</span>
                      <span className="workspace-mcp-keys__meta">
                        {key.key_prefix}… · test environment · created{" "}
                        {formatDate(key.created_at)}
                      </span>
                    </span>
                    <span className="workspace-mcp-keys__status">
                      {key.status === "revoked" ? "Revoked" : "Issued — API disabled"}
                    </span>
                    {key.status !== "revoked" ? (
                      <button
                        type="button"
                        className="workspace-module-state__action workspace-module-state__action--secondary"
                        disabled={revokingId === key.id}
                        onClick={() => void handleRevoke(key)}
                      >
                        {revokingId === key.id ? "Revoking…" : "Revoke"}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {operationError ? (
              <p className="workspace-module-state__body" role="alert">
                {operationError}
              </p>
            ) : null}
          </div>

          <div className="workspace-module-note" role="note">
            <p>No audit trail exists for MCP yet — there are no connections to audit.</p>
            <p>
              When MCP goes live, this page will show clients, scopes, tool permissions,
              connection status, usage, and revocation history from real data. Until then it
              shows the absence, not a simulation.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
