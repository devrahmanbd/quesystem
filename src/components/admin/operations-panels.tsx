/** Wave 4: Observability & Incidents, Infrastructure, Backups & DR. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createIncident,
  getBackupsDr,
  getInfrastructureHealth,
  getOperationsHealth,
  listIncidentNotes,
  listIncidents,
  updateIncident,
} from "@/lib/control-operations.functions";
import { Field, Notice, SectionCard, btnCls, fmtDate, inputCls, primaryBtnCls } from "./admin-ui";

export function OperationsHealthPanel() {
  const healthFn = useServerFn(getOperationsHealth);
  const { data } = useQuery({ queryKey: ["control-operations-health"], queryFn: () => healthFn() });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Platform errors (24h)" section={data?.errors}>
          {(e) => (
            <div className="space-y-2 text-sm">
              <p>{e.total24h} error(s) in the last 24h.</p>
              <ul className="space-y-1">
                {e.recent.slice(0, 10).map((r) => (
                  <li key={r.id}>
                    {fmtDate(r.occurred_at)} · {r.level} · {r.source} · {r.message.slice(0, 100)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Email / notification delivery (24h)" section={data?.email}>
          {(e) => (
            <p className="text-sm">
              {e.failed24h} failed of {e.total24h} recorded sends.
            </p>
          )}
        </SectionCard>
        <SectionCard title="Security events (24h)" section={data?.security}>
          {(s) => (
            <p className="text-sm">
              {s.total24h} event(s), {s.critical24h} critical.
            </p>
          )}
        </SectionCard>
        <SectionCard title="Grafana / GlitchTip links (super-admin only)" section={data?.links}>
          {(l) =>
            !l.configured ? (
              <p className="text-sm text-muted-foreground">
                Observability links are not configured.
              </p>
            ) : (
              <ul className="space-y-1 text-sm">
                {l.grafanaDashboardUrl && (
                  <li>
                    <a
                      className="underline"
                      href={l.grafanaDashboardUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Grafana dashboard
                    </a>
                  </li>
                )}
                {l.grafanaUrl && (
                  <li>
                    <a className="underline" href={l.grafanaUrl} target="_blank" rel="noreferrer">
                      Grafana
                    </a>
                  </li>
                )}
                <li>
                  GlitchTip/Sentry: {l.hasSentryDsn ? "configured" : "not configured"}
                  {l.sentryOrgSlug ? ` · org ${l.sentryOrgSlug}` : ""}
                  {l.sentryProjectSlug ? ` · project ${l.sentryProjectSlug}` : ""}
                  {l.sentryEnvironment ? ` · ${l.sentryEnvironment}` : ""}
                </li>
                <li>
                  Prometheus: {l.hasPrometheus ? "configured" : "not configured"} · scrape token:{" "}
                  {l.hasScrapeToken ? "present (never shown)" : "absent"}
                </li>
              </ul>
            )
          }
        </SectionCard>
        <SectionCard title="Host metrics" section={data?.hostMetrics}>
          {() => null}
        </SectionCard>
        <SectionCard title="API latency" section={data?.apiLatency}>
          {() => null}
        </SectionCard>
      </div>
      <p className="text-xs text-muted-foreground">{data?.logsNote}</p>
      <IncidentsPanel />
    </div>
  );
}

function IncidentsPanel() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<"all" | "open" | "investigating" | "resolved" | "closed">(
    "all",
  );
  const listFn = useServerFn(listIncidents);
  const { data } = useQuery({
    queryKey: ["control-incidents", status],
    queryFn: () => listFn({ data: { status } }),
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["control-incidents"] });
  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <div className="flex gap-2">
        <select
          aria-label="Incident status filter"
          className={inputCls}
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          {["all", "open", "investigating", "resolved", "closed"].map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All incidents" : s}
            </option>
          ))}
        </select>
      </div>
      <SectionCard title="Incidents" section={data}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No incidents recorded.</p>
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <IncidentRow key={r.id} incident={r} onDone={invalidate} onNotice={setNotice} />
              ))}
            </ul>
          )
        }
      </SectionCard>
      <CreateIncidentForm onDone={invalidate} onNotice={setNotice} />
    </div>
  );
}

function IncidentRow({
  incident,
  onDone,
  onNotice,
}: {
  incident: {
    id: string;
    title: string;
    severity: string;
    status: string;
    source: string;
    resolution: string | null;
    created_at: string;
  };
  onDone: () => void;
  onNotice: (t: string) => void;
}) {
  const id = incident.id;
  const [showHistory, setShowHistory] = useState(false);
  const updateFn = useServerFn(updateIncident);
  const notesFn = useServerFn(listIncidentNotes);
  const { data: notes } = useQuery({
    queryKey: ["control-incident-notes", id],
    queryFn: () => notesFn({ data: { incidentId: id } }),
    enabled: showHistory,
  });
  const mutate = useMutation({
    mutationFn: (status: "open" | "investigating" | "resolved" | "closed") => {
      const note = prompt(`Note for moving incident to ${status} (history is append-only):`) ?? "";
      return updateFn({ data: { incidentId: id, status, note } });
    },
    onSuccess: () => {
      onNotice("Incident updated; history recorded.");
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Update failed"),
  });
  return (
    <li className="rounded-lg border border-border p-3 text-sm">
      <p className="font-medium">
        {incident.title} · {incident.severity} · {incident.status}
      </p>
      <p className="text-xs text-muted-foreground">
        Opened {fmtDate(incident.created_at)} · source {incident.source}
        {incident.resolution ? ` · resolution: ${incident.resolution}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {(["investigating", "resolved", "closed", "open"] as const)
          .filter((s) => s !== incident.status)
          .map((s) => (
            <button
              key={s}
              className={btnCls}
              disabled={mutate.isPending}
              onClick={() => mutate.mutate(s)}
            >
              {s}
            </button>
          ))}
        <button className={btnCls} onClick={() => setShowHistory(!showHistory)}>
          {showHistory ? "Hide history" : "History"}
        </button>
      </div>
      {showHistory && (
        <SectionCard title="Resolution history" section={notes}>
          {(rows) => (
            <ul className="space-y-1">
              {rows.map((n) => (
                <li key={n.id}>
                  {fmtDate(n.created_at)} · {n.status_from ?? "—"} → {n.status_to ?? "—"} · {n.body}
                </li>
              ))}
              {rows.length === 0 && <li className="text-muted-foreground">No notes yet.</li>}
            </ul>
          )}
        </SectionCard>
      )}
    </li>
  );
}

function CreateIncidentForm({
  onDone,
  onNotice,
}: {
  onDone: () => void;
  onNotice: (t: string) => void;
}) {
  const createFn = useServerFn(createIncident);
  const [form, setForm] = useState({ title: "", severity: "medium", source: "manual", note: "" });
  const mutate = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          title: form.title,
          severity: form.severity as never,
          source: form.source as never,
          note: form.note || undefined,
        },
      }),
    onSuccess: () => {
      onNotice("Incident opened.");
      onDone();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Create failed"),
  });
  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        mutate.mutate();
      }}
    >
      <h3 className="font-display text-lg sm:col-span-2">Open incident</h3>
      <Field label="Title">
        <input
          className={`${inputCls} w-full`}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          required
          minLength={3}
        />
      </Field>
      <Field label="Severity">
        <select
          className={`${inputCls} w-full`}
          value={form.severity}
          onChange={(e) => setForm({ ...form, severity: e.target.value })}
        >
          {["critical", "high", "medium", "low"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Source">
        <select
          className={`${inputCls} w-full`}
          value={form.source}
          onChange={(e) => setForm({ ...form, source: e.target.value })}
        >
          {["manual", "platform_error", "alert", "security_event"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Opening note">
        <input
          className={`${inputCls} w-full`}
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
      </Field>
      <div>
        <button className={primaryBtnCls} disabled={mutate.isPending}>
          Open incident
        </button>
      </div>
    </form>
  );
}

export function InfrastructurePanel() {
  const infraFn = useServerFn(getInfrastructureHealth);
  const { data } = useQuery({ queryKey: ["control-infrastructure"], queryFn: () => infraFn() });
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{data?.note}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Database signal" section={data?.dbSignal}>
          {(d) => (
            <p className="text-sm">
              Reachable · probe {d.probeMs}ms · {d.tenantCount} tenants.
            </p>
          )}
        </SectionCard>
        <SectionCard title="Containers & services" section={data?.containers}>
          {() => null}
        </SectionCard>
        <SectionCard title="Job queues" section={data?.queues}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No queued jobs recorded.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {rows.map((r) => (
                  <li key={r.queue}>
                    {r.queue}: {r.pending} pending · {r.failed} failed · {r.completed} completed
                    (recent 1,000)
                  </li>
                ))}
              </ul>
            )
          }
        </SectionCard>
        <SectionCard title="Integrations" section={data?.integrations}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No integration health records.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {rows.slice(0, 20).map((r, i) => (
                  <li key={i}>
                    {r.provider}: {r.status} · last check {fmtDate(r.last_check_at)} · freshness{" "}
                    {r.freshness}
                    {r.degradation_message ? ` · ${r.degradation_message}` : ""}
                  </li>
                ))}
              </ul>
            )
          }
        </SectionCard>
        <SectionCard title="System updates (recorded)" section={data?.updates}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No system updates recorded.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {rows.map((r) => (
                  <li key={r.id}>
                    {fmtDate(r.created_at)} · {r.kind} · {r.target_tag} · {r.status}
                    {r.error ? ` · ${r.error}` : ""}
                  </li>
                ))}
              </ul>
            )
          }
        </SectionCard>
      </div>
    </div>
  );
}

export function BackupsDrPanel() {
  const backupsFn = useServerFn(getBackupsDr);
  const { data } = useQuery({ queryKey: ["control-backups-dr"], queryFn: () => backupsFn() });
  return (
    <div className="space-y-4">
      <SectionCard title="Backup evidence & freshness" section={data?.runs}>
        {(r) => (
          <div className="space-y-3 text-sm">
            <p>
              Freshness: <strong>{r.freshness.state}</strong>
              {r.freshness.ageHours !== null
                ? ` · latest successful backup ${Math.round(r.freshness.ageHours)}h old`
                : " · no successful backup recorded"}
            </p>
            <ul className="space-y-1">
              {r.runs.map((run) => (
                <li key={run.id}>
                  {fmtDate(run.created_at)} · {run.stamp} · {run.status} ·{" "}
                  {(Number(run.bytes) / 1_048_576).toFixed(1)} MB
                  {run.error_message ? ` · ${run.error_message}` : ""}
                </li>
              ))}
              {r.runs.length === 0 && (
                <li className="text-muted-foreground">No backup runs recorded in the database.</li>
              )}
            </ul>
          </div>
        )}
      </SectionCard>
      <div className="rounded-xl border border-border bg-card p-4 text-sm">
        <h3 className="font-display text-lg">WAL & point-in-time recovery</h3>
        <p className="mt-1 text-muted-foreground">{data?.walNote}</p>
        <p className="mt-2 text-muted-foreground">{data?.drNote}</p>
        <p className="mt-2">
          <a className="underline" href="/dashboard/reliability">
            Reliability console (recovery evidence)
          </a>
        </p>
      </div>
    </div>
  );
}
