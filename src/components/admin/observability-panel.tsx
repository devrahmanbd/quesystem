import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  getObservability,
  saveObservability,
  listPlatformErrors,
  getErrorMetrics,
} from "@/lib/observability.functions";
import { BackupHealthWidget } from "@/components/admin/backups-panel";

/** Mirrors settingsSchema in observability.functions.ts (and the
 * platform_observability Row, whose fields all match). */
type ObservabilityForm = {
  sentry_dsn?: string | null;
  sentry_org_slug?: string | null;
  sentry_project_slug?: string | null;
  sentry_environment?: string | null;
  sentry_traces_sample_rate?: number | null;
  grafana_url?: string | null;
  grafana_dashboard_url?: string | null;
  prometheus_url?: string | null;
  prometheus_pushgateway_url?: string | null;
  prometheus_scrape_token?: string | null;
  tracking_enabled?: boolean;
  gtm_container_id?: string | null;
};

export function ObservabilityPanel() {
  const qc = useQueryClient();
  const getFn = useServerFn(getObservability);
  const saveFn = useServerFn(saveObservability);
  const errorsFn = useServerFn(listPlatformErrors);
  const metricsFn = useServerFn(getErrorMetrics);

  const { data: settings } = useQuery({ queryKey: ["observability"], queryFn: () => getFn() });
  const { data: errors } = useQuery({ queryKey: ["platform-errors"], queryFn: () => errorsFn() });
  const { data: metrics } = useQuery({
    queryKey: ["platform-error-metrics"],
    queryFn: () => metricsFn(),
    refetchInterval: 30_000,
  });

  const [form, setForm] = useState<ObservabilityForm>({});
  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const save = useMutation({
    mutationFn: (data: ObservabilityForm) => saveFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["observability"] }),
  });

  const set = <K extends keyof ObservabilityForm>(k: K, v: ObservabilityForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const metricsUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/metrics`
      : "/api/public/metrics";

  return (
    <div className="space-y-8">
      <BackupHealthWidget />
      {/* Metrics summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Errors (24h)" value={metrics?.total ?? 0} accent="text-signature-coral" />
        <Card title="Critical" value={metrics?.byLevel?.error ?? 0} />
        <Card title="Warnings" value={metrics?.byLevel?.warning ?? 0} />
      </div>

      {/* Sentry */}
      <Section title="Sentry" subtitle="Error tracking & performance">
        <Grid>
          <Field
            label="DSN"
            value={form.sentry_dsn ?? ""}
            onChange={(v) => set("sentry_dsn", v)}
            placeholder={
              (import.meta.env.VITE_SENTRY_DSN as string | undefined) ||
              "https://xxx@oXXX.ingest.sentry.io/XXX"
            }
          />
          <Field
            label="Environment"
            value={form.sentry_environment ?? ""}
            onChange={(v) => set("sentry_environment", v)}
            placeholder="production"
          />
          <Field
            label="Org slug"
            value={form.sentry_org_slug ?? ""}
            onChange={(v) => set("sentry_org_slug", v)}
          />
          <Field
            label="Project slug"
            value={form.sentry_project_slug ?? ""}
            onChange={(v) => set("sentry_project_slug", v)}
          />
          <Field
            label="Traces sample rate"
            type="number"
            value={String(form.sentry_traces_sample_rate ?? 0.1)}
            onChange={(v) => set("sentry_traces_sample_rate", Number(v))}
          />
        </Grid>
        {form.sentry_org_slug && form.sentry_project_slug && (
          <a
            className="mt-3 inline-block text-sm text-signature-coral underline"
            href={`https://sentry.io/organizations/${form.sentry_org_slug}/issues/?project=${form.sentry_project_slug}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Sentry issues ↗
          </a>
        )}
      </Section>

      {/* Grafana */}
      <Section title="Grafana" subtitle="Dashboards & visualization">
        <Grid>
          <Field
            label="Grafana URL"
            value={form.grafana_url ?? ""}
            onChange={(v) => set("grafana_url", v)}
            placeholder="https://grafana.example.com"
          />
          <Field
            label="Embed dashboard URL"
            value={form.grafana_dashboard_url ?? ""}
            onChange={(v) => set("grafana_dashboard_url", v)}
            placeholder="https://.../d-solo/...?panelId=1"
          />
        </Grid>
        {form.grafana_dashboard_url && (
          <div className="mt-4 overflow-hidden rounded-xl border border-border">
            <iframe
              src={form.grafana_dashboard_url}
              className="h-[400px] w-full"
              title="Grafana dashboard"
            />
          </div>
        )}
      </Section>

      {/* Prometheus */}
      <Section title="Prometheus" subtitle="Metrics scrape endpoint">
        <Grid>
          <Field
            label="Prometheus URL"
            value={form.prometheus_url ?? ""}
            onChange={(v) => set("prometheus_url", v)}
            placeholder="https://prometheus.example.com"
          />
          <Field
            label="Pushgateway URL"
            value={form.prometheus_pushgateway_url ?? ""}
            onChange={(v) => set("prometheus_pushgateway_url", v)}
          />
          <Field
            label="Scrape bearer token"
            value={form.prometheus_scrape_token ?? ""}
            onChange={(v) => set("prometheus_scrape_token", v)}
            placeholder="leave empty for public"
          />
        </Grid>
        <div className="mt-4 rounded-lg border border-border bg-muted/30 p-4 text-sm">
          <p className="font-medium">Scrape endpoint</p>
          <code className="mt-1 block break-all text-xs text-muted-foreground">{metricsUrl}</code>
          <p className="mt-2 text-xs text-muted-foreground">
            Add to <code>prometheus.yml</code> as a target. If a token is set, include
            <code> Authorization: Bearer &lt;token&gt;</code>.
          </p>
        </div>
      </Section>

      {/* Google Tag Manager */}
      <Section
        title="Google Tag Manager"
        subtitle="Inject GTM site-wide for analytics & marketing tags"
      >
        <Grid>
          <Field
            label="GTM Container ID"
            value={form.gtm_container_id ?? ""}
            onChange={(v) => set("gtm_container_id", v)}
            placeholder="GTM-XXXXXXX"
          />
        </Grid>
        <p className="mt-2 text-xs text-muted-foreground">
          Loads on every page once saved. Leave empty to disable.
        </p>
      </Section>

      {/* Tracking toggle */}
      <Section title="Tracking" subtitle="Capture client-side errors and page views">
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.tracking_enabled}
            onChange={(e) => set("tracking_enabled", e.target.checked)}
          />
          Enable platform-wide tracking
        </label>
      </Section>

      <div className="flex gap-3">
        <button
          onClick={() => save.mutate(form)}
          disabled={save.isPending}
          className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          {save.isPending ? "Saving…" : "Save settings"}
        </button>
        {save.isSuccess && <span className="self-center text-sm text-emerald-600">Saved</span>}
      </div>

      {/* Recent errors */}
      <Section title="Recent errors" subtitle="Last 100 events">
        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Level</th>
                <th className="p-3">Source</th>
                <th className="p-3">Message</th>
                <th className="p-3">URL</th>
              </tr>
            </thead>
            <tbody>
              {(errors ?? []).map((e) => (
                <tr key={e.id} className="border-t border-border align-top">
                  <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(e.occurred_at).toLocaleString()}
                  </td>
                  <td className="p-3">
                    <LevelBadge level={e.level} />
                  </td>
                  <td className="p-3 text-xs">{e.source}</td>
                  <td className="p-3 text-xs max-w-md truncate" title={e.message}>
                    {e.message}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground max-w-xs truncate">
                    {e.url ?? "—"}
                  </td>
                </tr>
              ))}
              {(errors ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-sm text-muted-foreground">
                    No errors recorded
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function Card({ title, value, accent }: { title: string; value: number; accent?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{title}</p>
      <p className={`mt-2 font-display text-3xl ${accent ?? ""}`}>{value}</p>
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="mb-4">
        <h2 className="font-display text-lg">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
      />
    </label>
  );
}

function LevelBadge({ level }: { level: string }) {
  const cls =
    level === "error"
      ? "bg-red-100 text-red-700"
      : level === "warning"
        ? "bg-amber-100 text-amber-700"
        : "bg-slate-100 text-slate-700";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{level}</span>;
}
