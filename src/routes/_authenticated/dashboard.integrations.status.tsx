// @ts-nocheck
/**
 * Phase 7 integration status: calendar observability and unrelated payment
 * configuration only. Communication credentials and webhook delivery controls
 * remain unavailable until their governed delivery slice is independently proven.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useState } from "react";

import { DashboardShell } from "@/components/dashboard-shell";
import { disconnectStaffCalendar, getIntegrationStatus } from "@/lib/integrations.functions";
import {
  getTenantAiSettingsFn,
  listTenantGatewayModelsFn,
  removeTenantByoKeyFn,
  saveTenantByoKeyFn,
  setTenantChatModelFn,
} from "@/lib/ai/gateway.functions";

export const Route = createFileRoute("/_authenticated/dashboard/integrations/status")({
  head: () => ({ meta: [{ title: "Integration status — Que" }] }),
  component: StatusPage,
});

function timeAgo(iso: string | null) {
  if (!iso) return "Never";
  const seconds = Math.round((Date.now() - Number(new Date(iso))) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

function StatusBadge({ status, error }: { status?: string | null; error?: string | null }) {
  const healthy = !error && ["idle", "ok", "success"].includes(status ?? "");
  const className = error
    ? "bg-red-500/15 text-red-300 ring-red-500/30"
    : healthy
      ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
      : "bg-amber-500/15 text-amber-300 ring-amber-500/30";
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ring-1 ${className}`}
    >
      {error ? "Error" : (status ?? "—")}
    </span>
  );
}

function StatusPage() {
  const getStatus = useServerFn(getIntegrationStatus);
  const disconnect = useServerFn(disconnectStaffCalendar);
  const queryClient = useQueryClient();
  const statusQuery = useQuery({
    queryKey: ["integration-status"],
    queryFn: () => getStatus(),
    refetchInterval: 30_000,
  });
  const disconnectMutation = useMutation({
    mutationFn: (id: string) => disconnect({ data: { id } }),
    onSuccess: () => {
      toast.success("Calendar disconnected");
      void queryClient.invalidateQueries({ queryKey: ["integration-status"] });
    },
    onError: (error: Error) => toast.error(error.message || "Calendar disconnect failed"),
  });

  if (statusQuery.isLoading)
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading integration status…</p>
      </DashboardShell>
    );
  const data = statusQuery.data;
  if (!data?.companyId) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">
          You need to own or join a workspace to view integration status.{" "}
          <Link to="/dashboard" className="underline">
            Back
          </Link>
        </p>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Integrations
          </p>
          <h1 className="mt-2 font-display text-3xl">Calendar status</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            View calendar and feed sync state. Communication credentials, webhooks, message
            delivery, and provider tests are intentionally unavailable.
          </p>
          <Link
            to="/dashboard/integrations"
            className="mt-3 inline-block text-xs underline text-muted-foreground"
          >
            ← Integrations directory
          </Link>
        </header>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Calendar connections
          </h2>
          {data.calendars.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No calendars connected.{" "}
              <Link
                className="underline"
                to="/dashboard/calendar"
                search={{ connected: undefined }}
              >
                Calendar settings
              </Link>
              .
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[42rem] text-sm">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3">Provider</th>
                    <th className="p-3">Account</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Last sync</th>
                    <th className="p-3">Events</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {data.calendars.map((calendar: any) => (
                    <tr key={calendar.id} className="border-t border-border">
                      <td className="p-3 capitalize">{calendar.provider}</td>
                      <td className="p-3 text-muted-foreground">{calendar.google_email ?? "—"}</td>
                      <td className="p-3">
                        <StatusBadge
                          status={calendar.sync_status}
                          error={calendar.last_sync_error}
                        />
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {timeAgo(calendar.last_sync_at)}
                      </td>
                      <td className="p-3">{calendar.last_sync_event_count}</td>
                      <td className="p-3 text-right">
                        {data.canManage ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm("Disconnect this calendar?"))
                                disconnectMutation.mutate(calendar.id);
                            }}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Disconnect
                          </button>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">view only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            External calendar feeds
          </h2>
          {data.feeds.length === 0 ? (
            <p className="text-sm text-muted-foreground">No feeds added.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[38rem] text-sm">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3">Label</th>
                    <th className="p-3">Kind</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Last sync</th>
                    <th className="p-3">Events</th>
                  </tr>
                </thead>
                <tbody>
                  {data.feeds.map((feed: any) => (
                    <tr key={feed.id} className="border-t border-border">
                      <td className="p-3">{feed.label}</td>
                      <td className="p-3 text-muted-foreground uppercase">{feed.kind}</td>
                      <td className="p-3">
                        <StatusBadge status={feed.sync_status} error={feed.last_sync_error} />
                      </td>
                      <td className="p-3 text-muted-foreground">{timeAgo(feed.last_sync_at)}</td>
                      <td className="p-3">{feed.last_sync_event_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <AiProviderSection />
      </div>
    </DashboardShell>
  );
}

const BYO_MODEL_HINTS: Record<string, string> = {
  openrouter: "OpenRouter model id, e.g. openai/gpt-4o-mini",
  openai: "OpenAI model id, e.g. gpt-4o-mini",
  anthropic: "Anthropic model id, e.g. claude-sonnet-4-5",
  custom: "Model id served by your endpoint",
};

function AiProviderSection() {
  const getSettings = useServerFn(getTenantAiSettingsFn);
  const listModels = useServerFn(listTenantGatewayModelsFn);
  const saveByo = useServerFn(saveTenantByoKeyFn);
  const removeByo = useServerFn(removeTenantByoKeyFn);
  const setModel = useServerFn(setTenantChatModelFn);
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: ["tenant-ai-settings"],
    queryFn: () => getSettings(),
    refetchInterval: 30_000,
  });
  const modelsQuery = useQuery({
    queryKey: ["tenant-gateway-models"],
    queryFn: () => listModels(),
  });
  const [byo, setByo] = useState({
    provider: "openrouter",
    apiKey: "",
    model: "",
    baseUrl: "",
  });
  const [chatModel, setChatModel] = useState<string | null>(null);
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["tenant-ai-settings"] });
    void queryClient.invalidateQueries({ queryKey: ["tenant-gateway-models"] });
  };
  const saveByoMut = useMutation({
    mutationFn: () =>
      saveByo({
        data: {
          provider: byo.provider as "openrouter" | "openai" | "anthropic" | "custom",
          apiKey: byo.apiKey,
          model: byo.model.trim(),
          baseUrl: byo.baseUrl.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success("Bring-your-own key saved");
      setByo({ provider: "openrouter", apiKey: "", model: "", baseUrl: "" });
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Save failed"),
  });
  const removeByoMut = useMutation({
    mutationFn: () => removeByo(),
    onSuccess: () => {
      toast.success("Bring-your-own key removed");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Remove failed"),
  });
  const modelMut = useMutation({
    mutationFn: (value: string | null) => setModel({ data: { chatModel: value } }),
    onSuccess: () => {
      toast.success("Chat model saved");
      setChatModel(null);
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Save failed"),
  });

  if (settingsQuery.isLoading)
    return <p className="text-sm text-muted-foreground">Loading AI settings…</p>;
  const settings = settingsQuery.data;
  if (!settings?.companyId) return null;
  const models: string[] = modelsQuery.data?.models ?? [];
  const selectedModel = chatModel ?? (settings.chatModelOverridden ? settings.chatModel : "");

  return (
    <section>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        AI provider
      </h2>
      <div className="space-y-3 rounded-xl border border-border p-4 text-sm">
        <p className="text-muted-foreground">
          {settings.byoProvider ? (
            <>
              Bring your own key is active (
              <span className="capitalize">{settings.byoProvider}</span>). The support agent chats
              through your provider key.
            </>
          ) : (
            <>
              QUE-provided AI
              {settings.keyPrefix ? (
                <>
                  {" "}
                  with a credit grant (key{" "}
                  <span className="font-mono text-xs">{settings.keyPrefix}</span>)
                </>
              ) : null}
              . The support agent chats through the platform default models.
            </>
          )}
        </p>
        <div className="space-y-1 text-xs text-muted-foreground">
          <div>
            Chat model: <span className="font-mono text-foreground">{settings.chatModel}</span>
          </div>
          <div>
            Embedding model:{" "}
            <span className="font-mono text-foreground">{settings.embeddingModel}</span>
          </div>
          {settings.creditBudget != null && (
            <div>
              Credit budget: ${settings.creditBudget}
              {settings.spend != null ? <> · spent: ${settings.spend}</> : null}
            </div>
          )}
          {!settings.gatewayConfigured && (
            <div>
              No AI gateway is configured for this deployment; the agent uses direct OpenRouter.
            </div>
          )}
        </div>

        {settings.canManage && (
          <>
            <div className="space-y-2 border-t border-border pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Bring your own key
              </h3>
              <p className="text-xs text-muted-foreground">
                Your provider key is stored in the AI gateway only, never in QUE. Saving replaces
                any previous bring-your-own key.
              </p>
              <div className="flex flex-wrap gap-2">
                <select
                  className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                  value={byo.provider}
                  onChange={(e) => setByo({ ...byo, provider: e.target.value })}
                >
                  <option value="openrouter">OpenRouter</option>
                  <option value="openai">OpenAI (ChatGPT)</option>
                  <option value="anthropic">Anthropic (Claude)</option>
                  <option value="custom">Custom (OpenAI-compatible)</option>
                </select>
                <input
                  type="password"
                  className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                  placeholder="Provider API key"
                  value={byo.apiKey}
                  onChange={(e) => setByo({ ...byo, apiKey: e.target.value })}
                />
                <input
                  className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                  placeholder={BYO_MODEL_HINTS[byo.provider]}
                  value={byo.model}
                  onChange={(e) => setByo({ ...byo, model: e.target.value })}
                />
                {byo.provider === "custom" && (
                  <input
                    className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                    placeholder="Base URL, e.g. https://api.example.com/v1"
                    value={byo.baseUrl}
                    onChange={(e) => setByo({ ...byo, baseUrl: e.target.value })}
                  />
                )}
                <button
                  type="button"
                  className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
                  disabled={
                    saveByoMut.isPending ||
                    !byo.apiKey ||
                    !byo.model.trim() ||
                    (byo.provider === "custom" && !byo.baseUrl.trim())
                  }
                  onClick={() => saveByoMut.mutate()}
                >
                  {saveByoMut.isPending ? "Saving…" : "Save bring-your-own key"}
                </button>
                {settings.byoProvider && (
                  <button
                    type="button"
                    className="rounded border border-border px-3 py-1.5 text-xs text-destructive disabled:opacity-50"
                    disabled={removeByoMut.isPending}
                    onClick={() => removeByoMut.mutate()}
                  >
                    Remove bring-your-own key
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                QUE-provided chat model
              </h3>
              {settings.byoProvider ? (
                <p className="text-xs text-muted-foreground">
                  Remove your bring-your-own key first: while BYO is active the chat model is your
                  BYO deployment.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <select
                    className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                    value={selectedModel}
                    onChange={(e) => setChatModel(e.target.value)}
                  >
                    <option value="">Platform default</option>
                    {models.map((m: string) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
                    disabled={modelMut.isPending}
                    onClick={() => modelMut.mutate(selectedModel || null)}
                  >
                    {modelMut.isPending ? "Saving…" : "Save chat model"}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
