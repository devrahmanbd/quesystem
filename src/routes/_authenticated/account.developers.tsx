/**
 * Phase 21: API Dashboard — /account/developers
 *
 * Allows company admins/managers to:
 * - Create new scoped API keys (returns raw key once)
 * - Revoke keys
 * - List keys with usage telemetry
 */
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { TeamShell } from "@/components/team-shell";
import { Check, ClipboardList, Lock, Plus, ShieldCheck, Trash2 } from "@/components/icons";
import { usePersonaScope } from "@/hooks/use-persona";
import { useRoles } from "@/hooks/use-roles";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireCompanyAccess } from "@/lib/company-access";
import { createApiKey, revokeApiKey, listApiKeys, getApiKeyUsage } from "@/lib/api-keys.server";

export const Route = createFileRoute("/_authenticated/account/developers")({
  component: DeveloperKeysPage,
  head: () => ({
    meta: [
      { title: "Developer keys — QUE" },
      {
        name: "description",
        content: "Create and revoke company-scoped API keys in QUE.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

// --- Server Functions ---

const listKeysFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return listApiKeys(data.companyId);
  });

const createKeyFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator(
    (data: { companyId: string; name: string; scopes: string[]; environment: "live" | "test" }) =>
      data,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return createApiKey(data);
  });

const revokeKeyFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { keyId: string; companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return revokeApiKey(data.keyId, data.companyId);
  });

const getUsageFn = createServerFn()
  .middleware([requireSupabaseAuth])
  .validator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireCompanyAccess(supabase, userId, data.companyId);
    return getApiKeyUsage(data.companyId);
  });

// --- Exports for client use ---
export { listKeysFn, createKeyFn, revokeKeyFn, getUsageFn };

const scopeOptions = [
  "bookings:read",
  "bookings:write",
  "customers:read",
  "customers:write",
  "event_types:read",
  "event_types:write",
  "schedules:read",
  "schedules:write",
  "availability:read",
  "webhooks:manage",
] as const;

type ListedKey = Awaited<ReturnType<typeof listKeysFn>>[number];

function formatTimestamp(value: string | null) {
  if (!value) return "Not used yet";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Usage time unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function DeveloperKeysPage() {
  return (
    <TeamShell>
      <DeveloperKeysScreen />
    </TeamShell>
  );
}

function DeveloperKeysScreen() {
  const queryClient = useQueryClient();
  const { envelope } = usePersonaScope();
  const { isOwner, isSuperAdmin, loading: rolesLoading } = useRoles();
  const listKeys = useServerFn(listKeysFn);
  const createKey = useServerFn(createKeyFn);
  const revokeKey = useServerFn(revokeKeyFn);
  const getUsage = useServerFn(getUsageFn);
  const companyId = envelope?.companyId ?? null;
  const isManager = isOwner || isSuperAdmin;
  const [creationOpen, setCreationOpen] = useState(false);
  const [name, setName] = useState("");
  const [environment, setEnvironment] = useState<"live" | "test">("test");
  const [scopes, setScopes] = useState<string[]>(["bookings:read"]);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const keysQuery = useQuery({
    queryKey: ["developer-api-keys", companyId],
    queryFn: () => listKeys({ data: { companyId: companyId! } }),
    enabled: Boolean(companyId && isManager),
    staleTime: 30_000,
    retry: 1,
  });
  const usageQuery = useQuery({
    queryKey: ["developer-api-key-usage", companyId],
    queryFn: () => getUsage({ data: { companyId: companyId! } }),
    enabled: Boolean(companyId && isManager),
    staleTime: 30_000,
    retry: 1,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createKey({ data: { companyId: companyId!, name: name.trim(), scopes, environment } }),
    onSuccess: (key) => {
      setCreatedSecret(key.raw);
      setCopied(false);
      setName("");
      setScopes(["bookings:read"]);
      setCreationOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["developer-api-keys", companyId] });
      void queryClient.invalidateQueries({ queryKey: ["developer-api-key-usage", companyId] });
      toast.success("API key created. Copy it now; QUE will not show it again.");
    },
    onError: () =>
      toast.error("We couldn't create that API key. Check its name and scopes, then try again."),
  });

  const revokeMutation = useMutation({
    mutationFn: (keyId: string) => revokeKey({ data: { keyId, companyId: companyId! } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error("That key could not be revoked. Refresh the list and try again.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["developer-api-keys", companyId] });
      void queryClient.invalidateQueries({ queryKey: ["developer-api-key-usage", companyId] });
      toast.success("API key revoked.");
    },
    onError: () => toast.error("We couldn't revoke that API key. Try again."),
  });

  function toggleScope(scope: string) {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    );
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || scopes.length === 0 || !companyId) return;
    createMutation.mutate();
  }

  async function copyCreatedSecret() {
    if (!createdSecret) return;
    try {
      await navigator.clipboard.writeText(createdSecret);
      setCopied(true);
      toast.success("API key copied to clipboard.");
    } catch {
      toast.error(
        "Clipboard access is unavailable. Copy the key manually before leaving this page.",
      );
    }
  }

  if (rolesLoading || !envelope) {
    return <DeveloperKeysLoading />;
  }

  if (!isManager) {
    return (
      <section className="developer-keys" aria-labelledby="developer-keys-heading">
        <p className="developer-keys__eyebrow">Developer access</p>
        <h1 id="developer-keys-heading">API keys are managed by a workspace owner.</h1>
        <p className="developer-keys__intro">
          Ask an owner to create or revoke a scoped key for this workspace. This page does not
          reveal key values after they are created.
        </p>
      </section>
    );
  }

  return (
    <section className="developer-keys" aria-labelledby="developer-keys-heading">
      <div className="developer-keys__heading">
        <div>
          <p className="developer-keys__eyebrow">Developer access</p>
          <h1 id="developer-keys-heading">Scoped API keys, with a clear audit trail.</h1>
          <p className="developer-keys__intro">
            Control the credentials that connect {envelope.companyName ?? "this workspace"} to its
            approved booking workflows. Key values are shown exactly once when they are created.
          </p>
        </div>
        <button
          type="button"
          className="developer-keys__create"
          onClick={() => {
            setCreatedSecret(null);
            setCreationOpen((open) => !open);
          }}
          aria-expanded={creationOpen}
          aria-controls="developer-key-create-form"
        >
          <Plus className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          Create key
        </button>
      </div>

      {createdSecret && (
        <aside className="developer-keys__secret" role="status" aria-labelledby="created-key-title">
          <div className="developer-keys__secret-icon" aria-hidden="true">
            <Lock className="h-5 w-5" strokeWidth={1.9} />
          </div>
          <div className="min-w-0 flex-1">
            <p id="created-key-title" className="font-semibold">
              Copy this key now.
            </p>
            <p>This is the only time QUE will display the full value.</p>
            <code>{createdSecret}</code>
          </div>
          <button
            type="button"
            className="developer-keys__copy"
            onClick={() => void copyCreatedSecret()}
          >
            {copied ? (
              <Check className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <ClipboardList className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </aside>
      )}

      {creationOpen && (
        <form
          id="developer-key-create-form"
          className="developer-keys__form"
          onSubmit={submitCreate}
        >
          <div className="developer-keys__form-heading">
            <div>
              <p className="developer-keys__eyebrow">New credential</p>
              <h2>Keep access as narrow as the workflow allows.</h2>
            </div>
            <ShieldCheck className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <label>
            <span>Name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Production booking sync"
              maxLength={120}
              required
            />
          </label>
          <fieldset>
            <legend>Environment</legend>
            <div className="developer-keys__environment">
              {(["test", "live"] as const).map((option) => (
                <label key={option} className={environment === option ? "is-selected" : undefined}>
                  <input
                    type="radio"
                    name="environment"
                    checked={environment === option}
                    onChange={() => setEnvironment(option)}
                  />
                  <span>{option === "test" ? "Test key" : "Live key"}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Scopes</legend>
            <p className="developer-keys__hint">
              Select only the capabilities this integration needs.
            </p>
            <div className="developer-keys__scopes">
              {scopeOptions.map((scope) => (
                <label key={scope}>
                  <input
                    type="checkbox"
                    checked={scopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                  />
                  <span>{scope}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="developer-keys__form-actions">
            <button type="button" onClick={() => setCreationOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || !name.trim() || scopes.length === 0}
            >
              {createMutation.isPending ? "Creating…" : "Create scoped key"}
            </button>
          </div>
        </form>
      )}

      <div className="developer-keys__metrics" aria-label="API key usage summary">
        <Metric
          label="Active keys"
          value={usageQuery.data?.active}
          pending={usageQuery.isLoading}
        />
        <Metric
          label="Test keys"
          value={usageQuery.data?.byEnvironment.test}
          pending={usageQuery.isLoading}
        />
        <Metric
          label="Used in 24h"
          value={usageQuery.data?.recentlyUsed}
          pending={usageQuery.isLoading}
        />
      </div>

      <section className="developer-keys__list" aria-labelledby="existing-keys-heading">
        <div className="developer-keys__list-heading">
          <div>
            <p className="developer-keys__eyebrow">Current credentials</p>
            <h2 id="existing-keys-heading">Keys and last recorded use</h2>
          </div>
          {keysQuery.isFetching && <span className="developer-keys__refreshing">Refreshing</span>}
        </div>
        {keysQuery.isLoading ? (
          <p className="developer-keys__empty">Loading the authorized key inventory…</p>
        ) : keysQuery.isError ? (
          <p className="developer-keys__empty" role="alert">
            The key inventory could not load. Refresh the page and try again.
          </p>
        ) : (keysQuery.data?.length ?? 0) === 0 ? (
          <p className="developer-keys__empty">
            No API keys yet. Create a narrow-scoped test key before connecting a workflow.
          </p>
        ) : (
          <ul>
            {(keysQuery.data ?? []).map((key) => (
              <ApiKeyRow
                key={key.id}
                item={key}
                revoking={revokeMutation.isPending}
                onRevoke={() => {
                  if (window.confirm(`Revoke “${key.name}”? This cannot be undone.`))
                    revokeMutation.mutate(key.id);
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function Metric({
  label,
  value,
  pending,
}: {
  label: string;
  value: number | undefined;
  pending: boolean;
}) {
  return (
    <div>
      <span>{label}</span>
      <strong>{pending ? "—" : (value ?? 0)}</strong>
    </div>
  );
}

function ApiKeyRow({
  item,
  revoking,
  onRevoke,
}: {
  item: ListedKey;
  revoking: boolean;
  onRevoke: () => void;
}) {
  return (
    <li>
      <div className="developer-keys__key-name">
        <span className={`developer-keys__environment-pill is-${item.environment}`}>
          {item.environment}
        </span>
        <strong>{item.name}</strong>
        <span className={`developer-keys__status is-${item.status}`}>{item.status}</span>
      </div>
      <p>{item.scopes.join(" · ")}</p>
      <span className="developer-keys__used">
        {formatTimestamp(item.lastUsedAt)}
        {item.lastUsedEndpoint ? ` · ${item.lastUsedEndpoint}` : ""}
      </span>
      {item.status === "active" && (
        <button
          type="button"
          onClick={onRevoke}
          disabled={revoking}
          aria-label={`Revoke ${item.name}`}
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" /> Revoke
        </button>
      )}
    </li>
  );
}

function DeveloperKeysLoading() {
  return (
    <section className="developer-keys" aria-busy="true" aria-live="polite">
      <p className="developer-keys__eyebrow">Developer access</p>
      <h1>Loading access controls…</h1>
      <p className="developer-keys__intro">
        QUE is confirming your workspace access before showing credential controls.
      </p>
    </section>
  );
}
