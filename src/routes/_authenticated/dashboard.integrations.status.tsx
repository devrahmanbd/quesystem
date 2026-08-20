import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  getIntegrationStatus,
  saveCompanySecrets,
  disconnectStaffCalendar,
  testIntegrationWebhook,
} from "@/lib/integrations.functions";

export const Route = createFileRoute("/_authenticated/dashboard/integrations/status")({
  head: () => ({ meta: [{ title: "Integration status — Que" }] }),
  component: StatusPage,
});

function timeAgo(iso: string | null) {
  if (!iso) return "Never";
  const s = Math.round((Date.now() - +new Date(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

function StatusBadge({ status, error }: { status?: string | null; error?: string | null }) {
  const ok = !error && (status === "idle" || status === "ok" || status === "success");
  const cls = error
    ? "bg-red-500/15 text-red-300 ring-red-500/30"
    : ok
      ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
      : "bg-amber-500/15 text-amber-300 ring-amber-500/30";
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ring-1 ${cls}`}
    >
      {error ? "Error" : (status ?? "—")}
    </span>
  );
}

function StatusPage() {
  const fetchStatus = useServerFn(getIntegrationStatus);
  const saveFn = useServerFn(saveCompanySecrets);
  const disconnectFn = useServerFn(disconnectStaffCalendar);
  const testFn = useServerFn(testIntegrationWebhook);
  const qc = useQueryClient();

  const testMut = useMutation({
    mutationFn: (id: string) => testFn({ data: { id } }),
    onSuccess: (r: any) => {
      if (r?.error) toast.error(`Test failed: ${r.error}`);
      else toast.success(`Test delivered (HTTP ${r?.status_code ?? "—"})`);
      qc.invalidateQueries({ queryKey: ["integration-status"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Test failed"),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["integration-status"],
    queryFn: () => fetchStatus(),
    refetchInterval: 30_000,
  });

  const saveMut = useMutation({
    mutationFn: (vars: Record<string, string>) => saveFn({ data: vars }),
    onSuccess: () => {
      toast.success("Credentials saved");
      qc.invalidateQueries({ queryKey: ["integration-status"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Save failed"),
  });

  const disconnectMut = useMutation({
    mutationFn: (id: string) => disconnectFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Calendar disconnected");
      qc.invalidateQueries({ queryKey: ["integration-status"] });
    },
  });

  const [form, setForm] = useState<Record<string, string>>({});
  const setField = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  if (isLoading) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading status…</p>
      </DashboardShell>
    );
  }
  if (!data?.companyId) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">
          You need to own a tenant to view integration status.{" "}
          <Link to="/dashboard" className="underline">
            Back
          </Link>
        </p>
      </DashboardShell>
    );
  }

  const masks = data.secrets ?? {};
  const fields: Array<{
    key: keyof typeof form;
    label: string;
    placeholder?: string;
    secret?: boolean;
  }> = [
    {
      key: "resend_api_key" as any,
      label: "Resend API key",
      placeholder: (masks as any).resend_api_key ?? "re_…",
      secret: true,
    },
    {
      key: "twilio_account_sid" as any,
      label: "Twilio Account SID",
      placeholder: (masks as any).twilio_account_sid ?? "AC…",
    },
    {
      key: "twilio_auth_token" as any,
      label: "Twilio Auth Token",
      placeholder: "••••",
      secret: true,
    },
    {
      key: "twilio_from_number" as any,
      label: "Twilio From Number",
      placeholder: (masks as any).twilio_from_number ?? "+15551234567",
    },
    {
      key: "ultramsg_instance_id" as any,
      label: "UltraMsg Instance ID",
      placeholder: (masks as any).ultramsg_instance_id ?? "instance123",
    },
    { key: "ultramsg_token" as any, label: "UltraMsg Token", placeholder: "••••", secret: true },
    {
      key: "stripe_secret_key" as any,
      label: "Stripe Secret Key",
      placeholder: (masks as any).stripe_secret_key ?? "sk_…",
      secret: true,
    },
    {
      key: "stripe_webhook_secret" as any,
      label: "Stripe Webhook Secret",
      placeholder: (masks as any).stripe_webhook_secret ?? "whsec_…",
      secret: true,
    },
  ];

  return (
    <DashboardShell>
      <div className="space-y-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Integrations
          </p>
          <h1 className="mt-2 font-display text-3xl">Status & credentials</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Live sync state for every connector, plus per-tenant credentials. Refreshes every 30s.
          </p>
          <Link
            to="/dashboard/integrations"
            className="mt-3 inline-block text-xs underline text-muted-foreground"
          >
            ← Integrations directory
          </Link>
        </div>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Calendar connections
          </h2>
          {data.calendars.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No calendars connected. Go to{" "}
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
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Provider</th>
                    <th className="p-3 text-left">Account</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3 text-left">Last sync</th>
                    <th className="p-3 text-left">Events</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {data.calendars.map((c: any) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="p-3 capitalize">{c.provider}</td>
                      <td className="p-3 text-muted-foreground">{c.google_email ?? "—"}</td>
                      <td className="p-3">
                        <StatusBadge status={c.sync_status} error={c.last_sync_error} />
                      </td>
                      <td className="p-3 text-muted-foreground">{timeAgo(c.last_sync_at)}</td>
                      <td className="p-3">{c.last_sync_event_count}</td>
                      <td className="p-3 text-right">
                        {data.canManage ? (
                          <button
                            onClick={() => {
                              if (confirm("Disconnect this calendar?")) disconnectMut.mutate(c.id);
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
                  {data.calendars.flatMap((c: any) =>
                    c.last_sync_error
                      ? [
                          <tr key={`${c.id}-err`} className="border-t border-border bg-red-500/10">
                            <td colSpan={6} className="p-3 text-xs text-red-300">
                              ⚠ {c.last_sync_error} — try reconnecting from Calendar settings.
                            </td>
                          </tr>,
                        ]
                      : [],
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            External calendar feeds (iCal / CalDAV)
          </h2>
          {data.feeds.length === 0 ? (
            <p className="text-sm text-muted-foreground">No feeds added.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Label</th>
                    <th className="p-3 text-left">Kind</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3 text-left">Last sync</th>
                    <th className="p-3 text-left">Events</th>
                  </tr>
                </thead>
                <tbody>
                  {data.feeds.map((f: any) => (
                    <tr key={f.id} className="border-t border-border">
                      <td className="p-3">{f.label}</td>
                      <td className="p-3 text-muted-foreground uppercase">{f.kind}</td>
                      <td className="p-3">
                        <StatusBadge status={f.sync_status} error={f.last_sync_error} />
                      </td>
                      <td className="p-3 text-muted-foreground">{timeAgo(f.last_sync_at)}</td>
                      <td className="p-3">{f.last_sync_event_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Outbound webhooks (Zapier / Make / n8n / CRM)
          </h2>
          {data.webhooks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No webhooks configured.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Name</th>
                    <th className="p-3 text-left">URL</th>
                    <th className="p-3 text-left">Last delivery</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {data.webhooks.map((h: any) => {
                    const ld = h.last_delivery;
                    const err =
                      ld?.error ||
                      (ld && ld.status_code && ld.status_code >= 400
                        ? `HTTP ${ld.status_code}`
                        : null);
                    return (
                      <tr key={h.id} className="border-t border-border">
                        <td className="p-3">
                          {h.name}{" "}
                          {!h.enabled && (
                            <span className="ml-1 text-[10px] text-muted-foreground">(off)</span>
                          )}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground truncate max-w-[280px]">
                          {h.url}
                        </td>
                        <td className="p-3 text-muted-foreground">
                          {ld ? timeAgo(ld.created_at) : "Never"}
                        </td>
                        <td className="p-3">
                          <StatusBadge
                            status={ld?.delivered_at ? "delivered" : ld ? "pending" : "—"}
                            error={err}
                          />
                        </td>
                        <td className="p-3 text-right">
                          {data.canManage ? (
                            <button
                              onClick={() => testMut.mutate(h.id)}
                              disabled={testMut.isPending}
                              className="text-xs underline disabled:opacity-50"
                            >
                              {testMut.isPending && testMut.variables === h.id
                                ? "Sending…"
                                : "Test"}
                            </button>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">view only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Per-tenant credentials
          </h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Stored encrypted at rest and scoped to your tenant. Leave a field blank to keep the
            current value.
            {data.secrets?.updated_at && <> Last updated {timeAgo(data.secrets.updated_at)}.</>}
            {!data.canManage && <> Only tenant admins can edit credentials.</>}
          </p>
          <fieldset disabled={!data.canManage} className="contents">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const payload: Record<string, string> = {};
                for (const [k, v] of Object.entries(form)) if (v.trim()) payload[k] = v.trim();
                if (!Object.keys(payload).length) return toast.message("Nothing to save");
                saveMut.mutate(payload);
                setForm({});
              }}
              className="grid gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-2"
            >
              {fields.map((f) => (
                <label key={String(f.key)} className="block text-sm">
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">
                    {f.label}
                  </span>
                  <input
                    type={f.secret ? "password" : "text"}
                    autoComplete="off"
                    placeholder={f.placeholder}
                    value={form[f.key as string] ?? ""}
                    onChange={(e) => setField(f.key as string, e.target.value)}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                  />
                </label>
              ))}
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saveMut.isPending}
                  className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
                >
                  {saveMut.isPending ? "Saving…" : "Save credentials"}
                </button>
              </div>
            </form>
          </fieldset>
        </section>
      </div>
    </DashboardShell>
  );
}
