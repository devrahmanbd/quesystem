import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useRoles } from "@/hooks/use-roles";
import { toast } from "sonner";
import {
  type AuditLogRow,
  enqueueUpdate,
  enqueueBackup,
  enqueueRestore,
  enqueueRollback,
  type BackupRunRow,
  type GithubRelease,
  listBackups,
  listDeployAudit,
  listGithubReleases,
  listUpdates,
  preflightDeploy,
  type PreflightResult,
  type SystemUpdateRow,
} from "@/lib/system-updates.functions";
import { DeployProgressPanel } from "@/components/deploy-progress-panel";
import { Checkbox } from "@/components/ui/checkbox";
import { ExternalLink, RefreshCw } from "../../components/icons";

export const Route = createFileRoute("/_authenticated/admin/system")({
  component: SystemUpdatesPage,
});

type BadgeVariant = "default" | "destructive" | "secondary" | "outline";

function jobStatusVariant(status?: string): BadgeVariant {
  if (status === "success" || status === "rolled_back" || status === "ok") return "default";
  if (status === "failed") return "destructive";
  return "secondary";
}

function auditMetadata(metadata: AuditLogRow["metadata"]) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return { tag: "—", status: "—" };
  }

  const tag = typeof metadata.tag === "string" ? metadata.tag : "—";
  const status = typeof metadata.status === "string" ? metadata.status : "—";
  return { tag, status };
}

function SystemUpdatesPage() {
  const { isSuperAdmin, loading } = useRoles();
  const qc = useQueryClient();
  const listFn = useServerFn(listUpdates);
  const enqueueFn = useServerFn(enqueueUpdate);
  const rollbackFn = useServerFn(enqueueRollback);
  const backupFn = useServerFn(enqueueBackup);
  const restoreFn = useServerFn(enqueueRestore);
  const listBackupsFn = useServerFn(listBackups);
  const listAuditFn = useServerFn(listDeployAudit);
  const listReleasesFn = useServerFn(listGithubReleases);
  const preflightFn = useServerFn(preflightDeploy);
  const [tag, setTag] = useState("");
  const [rbTag, setRbTag] = useState("");
  const [restoreSrc, setRestoreSrc] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [ackBackup, setAckBackup] = useState(false);
  const [ackRemoteSync, setAckRemoteSync] = useState(false);
  const [ackPreflight, setAckPreflight] = useState(false);
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [jobId, track] = useState<string | null>(null);

  const updates = useQuery({
    queryKey: ["system-updates"],
    queryFn: () => listFn(),
    enabled: isSuperAdmin,
    refetchInterval: 5000,
  });

  const releases = useQuery({
    queryKey: ["github-releases"],
    queryFn: () => listReleasesFn(),
    enabled: isSuperAdmin,
    staleTime: 60_000,
  });

  const backups = useQuery({
    queryKey: ["system-backups"],
    queryFn: () => listBackupsFn(),
    enabled: isSuperAdmin,
    refetchInterval: 10000,
  });

  const latestBackup = (backups.data ?? [])[0];

  const audit = useQuery({
    queryKey: ["system-audit"],
    queryFn: () => listAuditFn(),
    enabled: isSuperAdmin,
    refetchInterval: 15000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["system-updates"] });
    qc.invalidateQueries({ queryKey: ["system-backups"] });
    qc.invalidateQueries({ queryKey: ["system-audit"] });
  };

  const deploy = useMutation({
    mutationFn: (t: string) => enqueueFn({ data: { tag: t } }),
    onSuccess: (row: SystemUpdateRow) => {
      track(row.id);
      toast.success("Deploy queued (pre-deploy backup runs first)");
      setTag("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed"),
  });

  const rollback = useMutation({
    mutationFn: (t: string) => rollbackFn({ data: t ? { tag: t } : {} }),
    onSuccess: (row: SystemUpdateRow) => {
      track(row.id);
      toast.success("Rollback queued");
      setRbTag("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed"),
  });

  const backup = useMutation({
    mutationFn: () => backupFn({ data: { label: "manual" } }),
    onSuccess: (row: SystemUpdateRow) => {
      track(row.id);
      toast.success("Backup queued");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed"),
  });

  const restore = useMutation({
    mutationFn: (src: string) => restoreFn({ data: { source: src } }),
    onSuccess: (row: SystemUpdateRow) => {
      track(row.id);
      toast.success("Restore queued");
      setRestoreSrc("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message ?? "Failed"),
  });

  const dryRun = useMutation({
    mutationFn: (t: string) => preflightFn({ data: { tag: t } }),
    onSuccess: (r: PreflightResult) => {
      setPreflight(r);
      setAckPreflight(false);
      if (r.ok) toast.success("Preflight passed");
      else toast.error("Preflight found issues");
    },
    onError: (e: Error) => toast.error(e.message ?? "Preflight failed"),
  });

  if (loading)
    return (
      <DashboardShell>
        <div className="p-6">Loading…</div>
      </DashboardShell>
    );
  if (!isSuperAdmin)
    return (
      <DashboardShell>
        <div className="p-6">Super-admin only.</div>
      </DashboardShell>
    );

  return (
    <DashboardShell>
      <div className="p-6 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-semibold">System Updates</h1>
          <p className="text-sm text-muted-foreground">
            Queue an atomic release. A host worker pulls the tag, builds, health-checks, then swaps
            the symlink.
          </p>
        </div>

        <Card className="border-amber-300">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Deploy release tag</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() => releases.refetch()}
                disabled={releases.isFetching}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 mr-1 ${releases.isFetching ? "animate-spin" : ""}`}
                />
                Pull releases
              </Button>
            </div>
            <div className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-1">
              <p className="font-semibold">⚠ Production deploy — preflight</p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>
                  A pre-deploy DB snapshot runs automatically (S3 + FTP + OneDrive, SHA-256
                  verified). Deploy aborts if it fails.
                </li>
                <li>
                  The new release is built and health-checked on a side port before traffic moves.
                </li>
                <li>
                  On build/migration/health failure, the symlink auto-rolls back within seconds.
                </li>
                <li>
                  Type <code className="font-mono">DEPLOY</code> and tick both reminders below to
                  confirm.
                </li>
              </ul>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Release tag</label>
              {releases.data?.error ? (
                <p className="text-xs text-amber-300">{releases.data.error}</p>
              ) : null}
              {releases.data?.releases?.length ? (
                <select
                  className="w-full h-9 rounded-md border bg-background px-2 text-sm"
                  value={tag}
                  onChange={(e) => {
                    setTag(e.target.value);
                    setPreflight(null);
                    setAckPreflight(false);
                  }}
                >
                  <option value="">— pick a release —</option>
                  {releases.data.releases.map((r: GithubRelease) => (
                    <option key={r.tag} value={r.tag}>
                      {r.tag} {r.prerelease ? "(pre)" : ""} {r.draft ? "(draft)" : ""} ·{" "}
                      {r.published_at ? new Date(r.published_at).toLocaleDateString() : "—"}
                    </option>
                  ))}
                </select>
              ) : null}
              <div className="flex items-center gap-2">
                <Input
                  placeholder="or type tag e.g. v1.2.3"
                  value={tag}
                  onChange={(e) => {
                    setTag(e.target.value);
                    setPreflight(null);
                    setAckPreflight(false);
                  }}
                />
                {tag && releases.data?.releases?.find((r) => r.tag === tag) ? (
                  <a
                    href={releases.data.releases.find((r) => r.tag === tag)!.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                  >
                    notes <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            </div>

            <div className="rounded-md border bg-muted/40 p-3 space-y-2">
              <p className="text-xs font-semibold">Before you deploy</p>
              <label className="flex items-start gap-2 text-xs">
                <Checkbox checked={ackBackup} onCheckedChange={(v) => setAckBackup(v === true)} />
                <span>
                  I've taken (or just triggered) a fresh backup and verified the latest entry below
                  is <strong>success</strong>.
                  {latestBackup ? (
                    <span className="ml-1 text-muted-foreground">
                      Latest: {latestBackup.status} ·{" "}
                      {new Date(latestBackup.created_at).toLocaleString()}
                    </span>
                  ) : (
                    <span className="ml-1 text-amber-300">No backup recorded yet.</span>
                  )}
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs">
                <Checkbox
                  checked={ackRemoteSync}
                  onCheckedChange={(v) => setAckRemoteSync(v === true)}
                />
                <span>
                  I've synced the backup to the remote server / offsite storage (S3 / rclone /
                  OneDrive) and confirmed it's reachable.
                </span>
              </label>
            </div>

            <div className="rounded-md border bg-muted/40 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">Dry-run preflight</p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!tag || dryRun.isPending}
                  onClick={() => dryRun.mutate(tag)}
                >
                  {dryRun.isPending ? "Checking…" : "Run dry-run"}
                </Button>
              </div>
              {preflight ? (
                <div className="space-y-1">
                  {preflight.checks.map((c) => (
                    <div key={c.key} className="flex items-start gap-2 text-xs">
                      <span className={c.ok ? "text-emerald-600" : "text-destructive"}>
                        {c.ok ? "✓" : "✗"}
                      </span>
                      <div className="flex-1">
                        <span className="font-medium">{c.label}</span>
                        <span className="text-muted-foreground"> — {c.detail}</span>
                      </div>
                    </div>
                  ))}
                  {preflight.ok ? (
                    <label className="flex items-start gap-2 text-xs pt-1">
                      <Checkbox
                        checked={ackPreflight}
                        onCheckedChange={(v) => setAckPreflight(v === true)}
                      />
                      <span>I reviewed the preflight results and want to proceed.</span>
                    </label>
                  ) : (
                    <p className="text-xs text-destructive">
                      Resolve the failing checks above, then re-run dry-run.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Validates the release tag, server connectivity, recent backup, and that no other
                  deploy is in flight. Required before Deploy is enabled.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                placeholder='type "DEPLOY" to confirm'
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
              <Button
                disabled={
                  !tag ||
                  confirmText !== "DEPLOY" ||
                  !ackBackup ||
                  !ackRemoteSync ||
                  !preflight?.ok ||
                  !ackPreflight ||
                  deploy.isPending
                }
                onClick={() => {
                  if (confirmText !== "DEPLOY") return;
                  deploy.mutate(tag);
                  setConfirmText("");
                  setAckBackup(false);
                  setAckRemoteSync(false);
                  setAckPreflight(false);
                  setPreflight(null);
                }}
              >
                {deploy.isPending ? "Queuing…" : "Deploy"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <DeployProgressPanel jobId={jobId} />

        <Card>
          <CardHeader>
            <CardTitle>Rollback</CardTitle>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Input
              placeholder="(blank = previous release)"
              value={rbTag}
              onChange={(e) => setRbTag(e.target.value)}
            />
            <Button
              variant="destructive"
              disabled={rollback.isPending}
              onClick={() => rollback.mutate(rbTag)}
            >
              {rollback.isPending ? "Queuing…" : "Rollback"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent jobs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(updates.data ?? []).map((u: SystemUpdateRow) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => track(u.id)}
                  className="w-full flex items-center justify-between border rounded-md p-3 text-sm hover:bg-muted/50 text-left"
                >
                  <div className="flex flex-col">
                    <span className="font-mono">{u.target_tag}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(u.created_at).toLocaleString()}
                    </span>
                  </div>
                  <Badge variant={jobStatusVariant(u.status)}>{u.status}</Badge>
                </button>
              ))}
              {updates.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">No deploys yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Backup now</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button disabled={backup.isPending} onClick={() => backup.mutate()}>
              {backup.isPending ? "Queuing…" : "Run backup"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Each deploy already runs a pre-deploy snapshot automatically.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Restore from snapshot</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder="/var/backups/que/...sql.gz  or  s3://bucket/...sql.gz"
                value={restoreSrc}
                onChange={(e) => setRestoreSrc(e.target.value)}
              />
              <Button
                variant="destructive"
                disabled={!restoreSrc || restore.isPending}
                onClick={() => restore.mutate(restoreSrc)}
              >
                {restore.isPending ? "Queuing…" : "Restore"}
              </Button>
            </div>
            <div className="space-y-1 text-sm">
              {(backups.data ?? []).slice(0, 8).map((b: BackupRunRow) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() =>
                    setRestoreSrc(b.object_key ?? `/var/backups/que/${b.stamp}.sql.gz`)
                  }
                  className="w-full flex items-center justify-between border rounded-md px-3 py-2 text-left hover:bg-muted/50"
                >
                  <span className="font-mono text-xs truncate">{b.object_key ?? b.stamp}</span>
                  <Badge variant={jobStatusVariant(b.status)}>{b.status}</Badge>
                </button>
              ))}
              {backups.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">No backups recorded yet.</p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Audit trail</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1 text-sm">
              {(audit.data ?? []).map((a: AuditLogRow) => {
                const meta = auditMetadata(a.metadata);
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between border rounded-md px-3 py-2"
                  >
                    <div className="flex flex-col">
                      <span className="font-mono text-xs">{a.action}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(a.created_at).toLocaleString()} · {meta.tag}
                        {a.actor_id ? ` · by ${String(a.actor_id).slice(0, 8)}` : ""}
                      </span>
                    </div>
                    <Badge variant={jobStatusVariant(meta.status)}>{meta.status}</Badge>
                  </div>
                );
              })}
              {audit.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No deploy/backup/restore actions recorded yet.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
