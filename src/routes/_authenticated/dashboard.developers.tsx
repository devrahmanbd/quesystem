// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 8 design reminder: this is a restrained operational ledger, not a
 * developer platform. It offers tenant-governed, test-only credential evidence
 * and makes the disabled external-integration boundary impossible to miss.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import { getMyCompany } from "@/lib/companies.functions";
import {
  type GovernedDeveloperKey,
  GOVERNED_DEVELOPER_KEY_DISABLED_MESSAGE,
  GOVERNED_DEVELOPER_KEY_STATUS_LABELS,
} from "@/lib/governed-developer-keys";
import {
  issueGovernedDeveloperKey,
  listGovernedDeveloperKeys,
  revokeGovernedDeveloperKey,
} from "@/lib/governed-developer-keys.functions";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_GOVERNED_DEVELOPER_KEYS,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/developers")({
  component: GovernedDeveloperKeysPage,
});

function formatDate(value: string | null) {
  if (!value) return "Not revoked";
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Time unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function KeyRow({
  developerKey,
  onRevoke,
  busy,
  fixture = false,
}: {
  developerKey: GovernedDeveloperKey;
  onRevoke?: (key: GovernedDeveloperKey) => void;
  busy?: boolean;
  fixture?: boolean;
}) {
  const isIssuanceDisabled = developerKey.status === "issuance_disabled";
  return (
    <li className="grid gap-4 border-t border-border py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{developerKey.label}</p>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {GOVERNED_DEVELOPER_KEY_STATUS_LABELS[developerKey.status]}
          </span>
          <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {developerKey.environment}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {isIssuanceDisabled
            ? GOVERNED_DEVELOPER_KEY_DISABLED_MESSAGE
            : "This credential was revoked by an authorized operator."}
        </p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          Prefix only: {developerKey.key_prefix}••••••••
        </p>
      </div>
      <div className="flex items-center gap-3 sm:flex-col sm:items-end">
        <div className="text-xs text-muted-foreground sm:text-right">
          <p>Created {formatDate(developerKey.created_at)}</p>
          <p className="mt-1">
            {formatDate(developerKey.revoked_at)} · Revision {developerKey.operation_version}
          </p>
        </div>
        {isIssuanceDisabled && !fixture && onRevoke ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onRevoke(developerKey)}
            disabled={busy}
          >
            {busy ? "Revoking…" : "Revoke record"}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function GovernedDeveloperKeysPage() {
  return isLocalVisualDashboardFixture() ? (
    <GovernedDeveloperKeysFixture />
  ) : (
    <GovernedDeveloperKeysDataPage />
  );
}

function GovernedDeveloperKeysDataPage() {
  const getMine = useServerFn(getMyCompany);
  const listKeys = useServerFn(listGovernedDeveloperKeys);
  const issueKey = useServerFn(issueGovernedDeveloperKey);
  const revokeKey = useServerFn(revokeGovernedDeveloperKey);
  const { has } = usePermissions();
  const canManage = has("developer_keys.manage");
  const [label, setLabel] = useState("");
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [isIssuing, setIsIssuing] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const companyQuery = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });
  const company = companyQuery.data;
  const keysQuery = useQuery({
    queryKey: ["governed-developer-keys", company?.id],
    queryFn: () => listKeys({ data: { companyId: company!.id } }),
    enabled: Boolean(company?.id && canManage),
  });

  async function handleIssue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company) return;
    setOperationError(null);
    setIssuedSecret(null);
    setIsIssuing(true);
    try {
      const issued = await issueKey({ data: { companyId: company.id, label } });
      setIssuedSecret(issued.secret);
      setLabel("");
      await keysQuery.refetch();
    } catch (error) {
      setOperationError(
        error instanceof Error ? error.message : "Credential issuance could not be verified.",
      );
    } finally {
      setIsIssuing(false);
    }
  }

  async function handleRevoke(developerKey: GovernedDeveloperKey) {
    if (!company) return;
    setOperationError(null);
    setRevokingId(developerKey.id);
    try {
      await revokeKey({
        data: {
          companyId: company.id,
          developerKeyId: developerKey.id,
          expectedVersion: developerKey.operation_version,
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

  if (companyQuery.isLoading)
    return <p className="text-sm text-muted-foreground">Loading workspace credential policy…</p>;
  if (!company) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-display text-2xl">A workspace is required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create or join a workspace before reviewing governed developer credentials.
        </p>
      </section>
    );
  }
  if (!canManage) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Developer credentials
        </p>
        <h1 className="mt-2 font-display text-2xl">Credential management is restricted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An owner can grant the tenant-scoped <code>developer_keys.manage</code> capability to an
          authorized operator. Route visibility never substitutes for database enforcement.
        </p>
      </section>
    );
  }

  const keys = keysQuery.data ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
            Developer credentials
          </p>
          <h1 className="mt-1 font-display text-3xl tracking-tight">
            Lifecycle evidence, not API access
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Issue and revoke a tenant-scoped, test-only credential record. The public API, webhooks,
            SDK, MCP, and automation remain unavailable.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void keysQuery.refetch()}
          disabled={keysQuery.isFetching}
        >
          {keysQuery.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </header>
      <aside className="rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-display text-xl">Current platform boundary</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Every credential is created in{" "}
          <strong className="font-semibold text-foreground">Issued — API disabled</strong> state. No
          issued value can authenticate a route, call a provider, execute a webhook, invoke an SDK
          or MCP server, or start a worker, queue, retry, or cron action.
        </p>
      </aside>
      {issuedSecret ? (
        <section
          className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-5"
          aria-live="polite"
        >
          <h2 className="font-display text-xl">Copy this disabled test credential now</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            It is shown once and is not recoverable from QUE. It remains unable to authenticate
            anything while this phase is gated.
          </p>
          <code className="mt-4 block overflow-x-auto rounded-lg bg-background p-3 text-sm text-foreground">
            {issuedSecret}
          </code>
          <Button
            className="mt-4"
            type="button"
            variant="outline"
            onClick={() => setIssuedSecret(null)}
          >
            I have stored it safely
          </Button>
        </section>
      ) : null}
      {operationError ? (
        <section
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
          role="alert"
        >
          <p className="font-medium">Credential state could not be verified.</p>
          <p className="mt-1 text-muted-foreground">{operationError}</p>
        </section>
      ) : null}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-display text-2xl">Record a disabled test credential</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use a specific operator label. This action records an immutable issuance event but does
          not enable developer access.
        </p>
        <form onSubmit={handleIssue} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="governed-key-label">
            Credential label
          </label>
          <input
            id="governed-key-label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            required
            minLength={3}
            maxLength={80}
            pattern="[A-Za-z0-9][A-Za-z0-9 ._/-]*[A-Za-z0-9]"
            placeholder="e.g. Local integration review"
            className="min-h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
          />
          <Button type="submit" disabled={isIssuing}>
            {isIssuing ? "Recording…" : "Record disabled credential"}
          </Button>
        </form>
      </section>
      <section
        className="rounded-2xl border border-border bg-card p-5 shadow-sm"
        aria-labelledby="governed-key-history-heading"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="governed-key-history-heading" className="font-display text-2xl">
              Credential state
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Up to 100 redacted lifecycle records for this workspace.
            </p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">{keys.length}</span>
        </div>
        {keysQuery.isError ? (
          <div className="mt-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">Credential records could not be verified.</p>
            <p className="mt-1 text-muted-foreground">
              No developer access is assumed. Refresh to recover from a transient workspace or
              policy error.
            </p>
          </div>
        ) : keys.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-border p-7 text-center">
            <h3 className="font-display text-lg">No governed credentials yet</h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
              After the approved database migration, recording a credential will create a redacted
              test-only lifecycle record. It will not activate an API, integration, or automation.
            </p>
          </div>
        ) : (
          <ul className="mt-5">
            {keys.map((developerKey) => (
              <KeyRow
                key={developerKey.id}
                developerKey={developerKey}
                busy={revokingId === developerKey.id}
                onRevoke={handleRevoke}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function GovernedDeveloperKeysFixture() {
  return (
    <div
      className="mx-auto max-w-4xl space-y-6 pb-10"
      data-testid="governed-developer-keys-fixture"
    >
      <header className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Developer credentials
        </p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">
          Lifecycle evidence, not API access
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Local fixture only. It has no identity, secret, digest, endpoint, provider, webhook
          target, or mutable action.
        </p>
      </header>
      <aside className="rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-display text-xl">External access remains disabled</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This preview contains redacted test-only state. No public API, SDK, MCP, webhook, queue,
          cron, retry, or automation can be used.
        </p>
      </aside>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Credential state</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Preview records are non-mutating and redacted.
            </p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">
            {LOCAL_VISUAL_GOVERNED_DEVELOPER_KEYS.length}
          </span>
        </div>
        <ul className="mt-5">
          {LOCAL_VISUAL_GOVERNED_DEVELOPER_KEYS.map((developerKey) => (
            <KeyRow key={developerKey.id} developerKey={developerKey} fixture />
          ))}
        </ul>
      </section>
    </div>
  );
}
