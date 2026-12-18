/** Wave 2 extraction from root.tsx (behaviour preserved): platform settings + AI gateway panels. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  listPlatformSettings,
  upsertPlatformSetting,
  deletePlatformSetting,
  seedPlatformSettings,
  testAiProviderConnection,
} from "@/lib/platform-settings.functions";
import {
  addGatewayModelFn,
  deleteGatewayModelFn,
  getGatewayConsoleState,
  grantCompanyCreditFn,
  revokeCompanyKeyFn,
  setCompanyAiModelsFn,
} from "@/lib/ai/gateway.functions";

export function SettingsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listPlatformSettings);
  const save = useServerFn(upsertPlatformSetting);
  const remove = useServerFn(deletePlatformSetting);
  const seed = useServerFn(seedPlatformSettings);
  const seedMut = useMutation({
    mutationFn: () => seed(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      alert(`Seeded ${r?.inserted ?? 0} new keys.`);
    },
  });
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => list(),
    refetchInterval: 10_000,
  });
  const saveMut = useMutation({
    mutationFn: (input: {
      key: string;
      value: string;
      is_secret?: boolean;
      category?: string;
      description?: string;
    }) => save({ data: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-settings"] }),
  });
  const delMut = useMutation({
    mutationFn: (key: string) => remove({ data: { key } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-settings"] }),
  });

  const [draft, setDraft] = useState<Record<string, string>>({});
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [newRow, setNewRow] = useState({
    key: "",
    value: "",
    category: "general",
    is_secret: false,
    description: "",
  });

  const testAi = useServerFn(testAiProviderConnection);
  const [aiTestResult, setAiTestResult] = useState<
    Awaited<ReturnType<typeof testAi>> | { ok: false; error: string } | null
  >(null);
  const testAiMut = useMutation({
    mutationFn: () => testAi(),
    onSuccess: (res) => setAiTestResult(res),
    onError: (err) =>
      setAiTestResult({ ok: false, error: err instanceof Error ? err.message : "Failed" }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading settings…</p>;

  const groups = items.reduce<Record<string, (typeof items)[number][]>>((acc, it) => {
    (acc[it.category] ||= []).push(it);
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <p className="max-w-2xl">
          Edit runtime configuration. Values are read by the server with a 10-second cache, so
          changes propagate within seconds without a redeploy. Secret values are masked; type a new
          value and Save to overwrite. Infra keys (database, Supabase, service role) stay in the
          deployment environment.
        </p>
        <button
          type="button"
          className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
          disabled={seedMut.isPending}
          onClick={() => seedMut.mutate()}
        >
          {seedMut.isPending ? "Seeding…" : "Seed default keys"}
        </button>
      </div>

      {/* Track 2: AI Autonomous Agent Configuration & Connection Health Probe */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg">AI Provider & Autonomous Agent Status</h3>
            <p className="text-xs text-muted-foreground">
              Routed through the LiteLLM gateway when configured (Claude, ChatGPT, OpenRouter,
              QUE-provided credits, bring-your-own keys); otherwise direct OpenRouter. The probe
              reports the active path.
            </p>
          </div>
          <button
            type="button"
            className="rounded bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
            disabled={testAiMut.isPending}
            onClick={() => {
              setAiTestResult(null);
              testAiMut.mutate();
            }}
          >
            {testAiMut.isPending ? "Testing Connection…" : "Test AI Connection"}
          </button>
        </div>

        {aiTestResult && (
          <div
            className={`rounded-lg border p-3 text-xs ${
              aiTestResult.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {aiTestResult.ok ? (
              <div className="space-y-1">
                <div className="font-semibold flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />
                  Connection Successful!{" "}
                  {aiTestResult.provider === "gateway" ? "LiteLLM gateway" : "Direct OpenRouter"} is
                  active.
                </div>
                <div>
                  Chat Model: <span className="font-mono">{aiTestResult.chatModel}</span> (
                  {aiTestResult.chatLatencyMs}ms)
                </div>
                <div>
                  Embedding Model: <span className="font-mono">{aiTestResult.embeddingModel}</span>{" "}
                  ({aiTestResult.embeddingLatencyMs}ms)
                </div>
                {aiTestResult.sampleResponse && (
                  <div className="text-[11px] opacity-80">
                    Sample reply: {aiTestResult.sampleResponse}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <div className="font-semibold flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-destructive inline-block" />
                  Connection Failed
                </div>
                <div className="font-mono text-[11px]">{aiTestResult.error}</div>
              </div>
            )}
          </div>
        )}
      </div>

      <GatewayPanel />

      {Object.entries(groups).map(([cat, rows]) => (
        <div key={cat} className="space-y-2">
          <h3 className="font-display text-lg capitalize">{cat}</h3>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Key</th>
                  <th className="px-3 py-2">Value</th>
                  <th className="px-3 py-2 w-40">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((it) => {
                  const isSecret = it.is_secret;
                  const showReveal = reveal[it.key];
                  const current =
                    draft[it.key] ?? (isSecret && !showReveal ? "" : (it.value ?? ""));
                  return (
                    <tr key={it.key} className="border-t border-border">
                      <td className="px-3 py-2 align-top">
                        <div className="font-mono text-xs">{it.key}</div>
                        {it.description && (
                          <div className="mt-1 text-xs text-muted-foreground">{it.description}</div>
                        )}
                        {isSecret && (
                          <span className="mt-1 inline-block rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] uppercase text-amber-600">
                            secret
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type={isSecret && !showReveal ? "password" : "text"}
                          className="w-full rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                          placeholder={
                            isSecret && it.has_value ? "•••••••• (set — type to replace)" : ""
                          }
                          value={current}
                          onChange={(e) => setDraft((d) => ({ ...d, [it.key]: e.target.value }))}
                        />
                      </td>
                      <td className="px-3 py-2 align-top">
                        <div className="flex flex-wrap gap-1">
                          {isSecret && (
                            <button
                              type="button"
                              className="rounded border border-border px-2 py-1 text-xs"
                              onClick={() => setReveal((r) => ({ ...r, [it.key]: !r[it.key] }))}
                            >
                              {showReveal ? "Hide" : "Show"}
                            </button>
                          )}
                          <button
                            type="button"
                            className="rounded bg-foreground px-2 py-1 text-xs text-background disabled:opacity-50"
                            disabled={draft[it.key] === undefined || saveMut.isPending}
                            onClick={() => {
                              saveMut.mutate({ key: it.key, value: draft[it.key] ?? "" });
                              setDraft((d) => {
                                const n = { ...d };
                                delete n[it.key];
                                return n;
                              });
                            }}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="rounded border border-border px-2 py-1 text-xs text-destructive"
                            onClick={() => {
                              if (confirm(`Delete ${it.key}?`)) delMut.mutate(it.key);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-display text-lg">Add new setting</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
            placeholder="KEY_NAME"
            value={newRow.key}
            onChange={(e) => setNewRow({ ...newRow, key: e.target.value.toUpperCase() })}
          />
          <input
            className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
            placeholder="Value"
            value={newRow.value}
            onChange={(e) => setNewRow({ ...newRow, value: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-2 py-1.5 text-xs"
            placeholder="Category"
            value={newRow.category}
            onChange={(e) => setNewRow({ ...newRow, category: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-2 py-1.5 text-xs"
            placeholder="Description"
            value={newRow.description}
            onChange={(e) => setNewRow({ ...newRow, description: e.target.value })}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={newRow.is_secret}
              onChange={(e) => setNewRow({ ...newRow, is_secret: e.target.checked })}
            />{" "}
            Secret value (mask)
          </label>
        </div>
        <button
          className="mt-3 rounded bg-foreground px-3 py-1.5 text-sm text-background disabled:opacity-50"
          disabled={!newRow.key || saveMut.isPending}
          onClick={() => {
            saveMut.mutate(newRow);
            setNewRow({
              key: "",
              value: "",
              category: "general",
              is_secret: false,
              description: "",
            });
          }}
        >
          Add setting
        </button>
      </div>
    </div>
  );
}

function GatewayPanel() {
  const qc = useQueryClient();
  const getState = useServerFn(getGatewayConsoleState);
  const addModel = useServerFn(addGatewayModelFn);
  const delModel = useServerFn(deleteGatewayModelFn);
  const grant = useServerFn(grantCompanyCreditFn);
  const revoke = useServerFn(revokeCompanyKeyFn);
  const setModels = useServerFn(setCompanyAiModelsFn);
  const { data: state, isLoading } = useQuery({
    queryKey: ["gateway-console-state"],
    queryFn: () => getState(),
    refetchInterval: 30_000,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [modelForm, setModelForm] = useState({
    modelName: "",
    providerModel: "",
    apiKey: "",
    apiBase: "",
    customProvider: "",
  });
  const [grantForm, setGrantForm] = useState({ companyId: "", budgetUsd: "" });
  const [overrideForm, setOverrideForm] = useState({
    companyId: "",
    chatModel: "",
    embeddingModel: "",
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["gateway-console-state"] });
  const addMut = useMutation({
    mutationFn: (input: {
      modelName: string;
      providerModel: string;
      apiKey: string;
      apiBase?: string | null;
      customProvider?: string | null;
    }) => addModel({ data: input }),
    onSuccess: (r) => {
      setNotice(`Model ${r?.modelName} added to the gateway.`);
      setModelForm({
        modelName: "",
        providerModel: "",
        apiKey: "",
        apiBase: "",
        customProvider: "",
      });
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Add model failed" : "Add model failed"),
  });
  const delMut = useMutation({
    mutationFn: (modelId: string) => delModel({ data: { modelId } }),
    onSuccess: () => {
      setNotice("Model deleted from the gateway.");
      invalidate();
    },
    onError: (err) =>
      setNotice(
        err instanceof Error ? err.message || "Delete model failed" : "Delete model failed",
      ),
  });
  const grantMut = useMutation({
    mutationFn: (input: { companyId: string; budgetUsd: number }) => grant({ data: input }),
    onSuccess: (r) => {
      setNotice(
        `Credit granted: $${r?.budgetUsd} budget${r?.previousKeyOrphaned ? " (previous undecryptable key could not be revoked; it stays orphaned in the gateway)" : ""}.`,
      );
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Grant failed" : "Grant failed"),
  });
  const revokeMut = useMutation({
    mutationFn: (companyId: string) => revoke({ data: { companyId } }),
    onSuccess: () => {
      setNotice("Company key revoked.");
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Revoke failed" : "Revoke failed"),
  });
  const modelsMut = useMutation({
    mutationFn: (input: {
      companyId: string;
      chatModel: string | null;
      embeddingModel: string | null;
    }) => setModels({ data: input }),
    onSuccess: () => {
      setNotice("Company models saved.");
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Save failed" : "Save failed"),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading gateway state…</p>;

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div>
        <h3 className="font-display text-lg">LiteLLM Gateway &amp; AI Credits</h3>
        <p className="text-xs text-muted-foreground">
          {state?.gatewayConfigured
            ? state.live
              ? "Gateway is live. Provider models below are served through it; per-company credit grants create LiteLLM virtual keys with budgets."
              : "Gateway is configured (AI_GATEWAY_URL) but unreachable. Check the gateway deployment."
            : "No gateway configured (AI_GATEWAY_URL unset): QUE uses direct OpenRouter. Set the gateway URL in the deployment environment to enable routing, credits, and bring-your-own keys."}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Platform defaults — chat: <span className="font-mono">{state?.platformChatModel}</span> ·
          embedding: <span className="font-mono">{state?.platformEmbeddingModel}</span>
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">{notice}</div>
      )}

      {state?.gatewayConfigured && state.live && (
        <>
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Gateway models</h4>
            {state.models.length === 0 ? (
              <p className="text-xs text-muted-foreground">No deployments. Add one below.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Provider model</th>
                      <th className="px-3 py-2">API base</th>
                      <th className="px-3 py-2 w-24">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.models.map((m) => (
                      <tr key={m.id} className="border-t border-border">
                        <td className="px-3 py-2 font-mono text-xs">{m.name}</td>
                        <td className="px-3 py-2 font-mono text-xs">{m.providerModel}</td>
                        <td className="px-3 py-2 font-mono text-xs">{m.apiBase ?? "—"}</td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            className="rounded border border-border px-2 py-1 text-xs text-destructive"
                            onClick={() => {
                              if (confirm(`Delete gateway model ${m.name}?`)) delMut.mutate(m.id);
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Model name (e.g. gpt-4o-mini)"
                value={modelForm.modelName}
                onChange={(e) => setModelForm({ ...modelForm, modelName: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Provider model (e.g. openai/gpt-4o-mini)"
                value={modelForm.providerModel}
                onChange={(e) => setModelForm({ ...modelForm, providerModel: e.target.value })}
              />
              <input
                type="password"
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Provider API key"
                value={modelForm.apiKey}
                onChange={(e) => setModelForm({ ...modelForm, apiKey: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="API base (optional, custom endpoints)"
                value={modelForm.apiBase}
                onChange={(e) => setModelForm({ ...modelForm, apiBase: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Provider (optional, e.g. anthropic)"
                value={modelForm.customProvider}
                onChange={(e) => setModelForm({ ...modelForm, customProvider: e.target.value })}
              />
              <button
                type="button"
                className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                disabled={
                  addMut.isPending ||
                  !modelForm.modelName ||
                  !modelForm.providerModel ||
                  !modelForm.apiKey
                }
                onClick={() =>
                  addMut.mutate({
                    modelName: modelForm.modelName.trim(),
                    providerModel: modelForm.providerModel.trim(),
                    apiKey: modelForm.apiKey,
                    apiBase: modelForm.apiBase.trim() || null,
                    customProvider: modelForm.customProvider.trim() || null,
                  })
                }
              >
                {addMut.isPending ? "Adding…" : "Add model"}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Provider keys are stored in the gateway only, never in QUE. The gateway model name is
              what companies request; keep it identical to the provider model id when the deployment
              is the platform default.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-medium">Per-company credits &amp; models</h4>
            {state.grants.length === 0 ? (
              <p className="text-xs text-muted-foreground">No companies yet.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Company</th>
                      <th className="px-3 py-2">Key</th>
                      <th className="px-3 py-2">Budget (USD)</th>
                      <th className="px-3 py-2">Spent (USD)</th>
                      <th className="px-3 py-2">Chat model</th>
                      <th className="px-3 py-2">Embedding model</th>
                      <th className="px-3 py-2">BYO</th>
                      <th className="px-3 py-2 w-28">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.grants.map((g) => (
                      <tr key={g.companyId} className="border-t border-border">
                        <td className="px-3 py-2">{g.companyName ?? g.companyId.slice(0, 8)}</td>
                        <td className="px-3 py-2 font-mono text-xs">{g.keyPrefix ?? "—"}</td>
                        <td className="px-3 py-2">{g.creditBudget ?? "—"}</td>
                        <td className="px-3 py-2">{g.spend ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-xs">{g.chatModel ?? "default"}</td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {g.embeddingModel ?? "default"}
                        </td>
                        <td className="px-3 py-2 text-xs">{g.byoProvider ?? "—"}</td>
                        <td className="px-3 py-2">
                          {g.keyPrefix && (
                            <button
                              type="button"
                              className="rounded border border-border px-2 py-1 text-xs text-destructive"
                              onClick={() => {
                                if (
                                  confirm(
                                    `Revoke the AI key for ${g.companyName ?? g.companyId.slice(0, 8)}?`,
                                  )
                                )
                                  revokeMut.mutate(g.companyId);
                              }}
                            >
                              Revoke key
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <select
                className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                value={grantForm.companyId}
                onChange={(e) => setGrantForm({ ...grantForm, companyId: e.target.value })}
              >
                <option value="">Select company…</option>
                {state.grants.map((g) => (
                  <option key={g.companyId} value={g.companyId}>
                    {g.companyName ?? g.companyId.slice(0, 8)}
                  </option>
                ))}
              </select>
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Budget USD"
                inputMode="decimal"
                value={grantForm.budgetUsd}
                onChange={(e) => setGrantForm({ ...grantForm, budgetUsd: e.target.value })}
              />
              <button
                type="button"
                className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                disabled={
                  grantMut.isPending || !grantForm.companyId || !(Number(grantForm.budgetUsd) > 0)
                }
                onClick={() =>
                  grantMut.mutate({
                    companyId: grantForm.companyId,
                    budgetUsd: Number(grantForm.budgetUsd),
                  })
                }
              >
                {grantMut.isPending ? "Granting…" : "Grant / update budget"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <select
                className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                value={overrideForm.companyId}
                onChange={(e) =>
                  setOverrideForm({
                    ...overrideForm,
                    companyId: e.target.value,
                  })
                }
              >
                <option value="">Select company…</option>
                {state.grants.map((g) => (
                  <option key={g.companyId} value={g.companyId}>
                    {g.companyName ?? g.companyId.slice(0, 8)}
                  </option>
                ))}
              </select>
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Chat model (empty = platform default)"
                value={overrideForm.chatModel}
                onChange={(e) => setOverrideForm({ ...overrideForm, chatModel: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Embedding model (empty = platform default)"
                value={overrideForm.embeddingModel}
                onChange={(e) =>
                  setOverrideForm({
                    ...overrideForm,
                    embeddingModel: e.target.value,
                  })
                }
              />
              <button
                type="button"
                className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
                disabled={modelsMut.isPending || !overrideForm.companyId}
                onClick={() =>
                  modelsMut.mutate({
                    companyId: overrideForm.companyId,
                    chatModel: overrideForm.chatModel.trim() || null,
                    embeddingModel: overrideForm.embeddingModel.trim() || null,
                  })
                }
              >
                {modelsMut.isPending ? "Saving…" : "Save company models"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
