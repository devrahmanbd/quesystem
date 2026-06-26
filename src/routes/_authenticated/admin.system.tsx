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
  enqueueUpdate,
  listUpdates,
  enqueueRollback,
  enqueueBackup,
  enqueueRestore,
  listBackups,
  listDeployAudit,
} from "@/lib/system-updates.functions";
import { DeployProgressPanel, useTrackedJob } from "@/components/deploy-progress-panel";

export const Route = createFileRoute("/_authenticated/admin/system")({
  component: SystemUpdatesPage,
});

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
  const [tag, setTag] = useState("");
  const [rbTag, setRbTag] = useState("");
  const [restoreSrc, setRestoreSrc] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const { jobId, track } = useTrackedJob();

  const updates = useQuery({
    queryKey: ["system-updates"],
    queryFn: () => listFn(),
    enabled: isSuperAdmin,
    refetchInterval: 5000,
  });

  const backups = useQuery({
    queryKey: ["system-backups"],
    queryFn: () => listBackupsFn(),
    enabled: isSuperAdmin,
    refetchInterval: 10000,
  });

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
    onSuccess: (row: any) => { track(row.id); toast.success("Deploy queued (pre-deploy backup runs first)"); setTag(""); invalidate(); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const rollback = useMutation({
    mutationFn: (t: string) => rollbackFn({ data: t ? { tag: t } : {} }),
    onSuccess: (row: any) => { track(row.id); toast.success("Rollback queued"); setRbTag(""); invalidate(); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const backup = useMutation({
    mutationFn: () => backupFn({ data: { label: "manual" } }),
    onSuccess: (row: any) => { track(row.id); toast.success("Backup queued"); invalidate(); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const restore = useMutation({
    mutationFn: (src: string) => restoreFn({ data: { source: src } }),
    onSuccess: (row: any) => { track(row.id); toast.success("Restore queued"); setRestoreSrc(""); invalidate(); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });


  if (loading) return <DashboardShell><div className="p-6">Loading…</div></DashboardShell>;
  if (!isSuperAdmin)
    return <DashboardShell><div className="p-6">Super-admin only.</div></DashboardShell>;

  return (
    <DashboardShell>
      <div className="p-6 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-semibold">System Updates</h1>
          <p className="text-sm text-muted-foreground">
            Queue an atomic release. A host worker pulls the tag, builds, health-checks, then swaps the symlink.
          </p>
        </div>

        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle>Deploy release tag</CardTitle>
            <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">⚠ Production deploy — read before proceeding</p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>A full DB snapshot (S3 + FTP + OneDrive, SHA-256 verified) runs first. Deploy aborts if it fails.</li>
                <li>The new release is built and health-checked on a side port before any traffic is moved.</li>
                <li>If the build, migrations, or post-swap health checks fail, the symlink auto-rolls back to the previous release within seconds.</li>
                <li>Type <code className="font-mono">DEPLOY</code> below to confirm.</li>
              </ul>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Input placeholder="v1.2.3" value={tag} onChange={(e) => setTag(e.target.value)} />
            <Input placeholder='type "DEPLOY"' value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
            <Button
              disabled={!tag || confirmText !== "DEPLOY" || deploy.isPending}
              onClick={() => {
                if (confirmText !== "DEPLOY") return;
                deploy.mutate(tag);
                setConfirmText("");
              }}
            >
              {deploy.isPending ? "Queuing…" : "Deploy"}
            </Button>
          </CardContent>
        </Card>

        <DeployProgressPanel jobId={jobId} />


        <Card>
          <CardHeader><CardTitle>Rollback</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <Input placeholder="(blank = previous release)" value={rbTag} onChange={(e) => setRbTag(e.target.value)} />
            <Button variant="destructive" disabled={rollback.isPending} onClick={() => rollback.mutate(rbTag)}>
              {rollback.isPending ? "Queuing…" : "Rollback"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent jobs</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {(updates.data ?? []).map((u: any) => (
                <button key={u.id} type="button" onClick={() => track(u.id)}
                  className="w-full flex items-center justify-between border rounded-md p-3 text-sm hover:bg-muted/50 text-left">
                  <div className="flex flex-col">
                    <span className="font-mono">{u.target_tag}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(u.created_at).toLocaleString()}
                    </span>
                  </div>
                  <Badge variant={
                    u.status === "success" || u.status === "rolled_back" ? "default" :
                    u.status === "failed" ? "destructive" :
                    "secondary"
                  }>{u.status}</Badge>
                </button>
              ))}
              {updates.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">No deploys yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Backup now</CardTitle></CardHeader>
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
          <CardHeader><CardTitle>Restore from snapshot</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder="/var/backups/que/...sql.gz  or  s3://bucket/...sql.gz"
                value={restoreSrc}
                onChange={(e) => setRestoreSrc(e.target.value)}
              />
              <Button variant="destructive" disabled={!restoreSrc || restore.isPending}
                onClick={() => restore.mutate(restoreSrc)}>
                {restore.isPending ? "Queuing…" : "Restore"}
              </Button>
            </div>
            <div className="space-y-1 text-sm">
              {(backups.data ?? []).slice(0, 8).map((b: any) => (
                <button key={b.id} type="button"
                  onClick={() => setRestoreSrc(b.object_key ?? `/var/backups/que/${b.stamp}.sql.gz`)}
                  className="w-full flex items-center justify-between border rounded-md px-3 py-2 text-left hover:bg-muted/50">
                  <span className="font-mono text-xs truncate">{b.object_key ?? b.stamp}</span>
                  <Badge variant={b.status === "ok" ? "default" : b.status === "partial" ? "secondary" : "destructive"}>
                    {b.status}
                  </Badge>
                </button>
              ))}
              {backups.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">No backups recorded yet.</p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Audit trail</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-1 text-sm">
              {(audit.data ?? []).map((a: any) => (
                <div key={a.id} className="flex items-center justify-between border rounded-md px-3 py-2">
                  <div className="flex flex-col">
                    <span className="font-mono text-xs">{a.action}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(a.created_at).toLocaleString()} · {a.metadata?.tag ?? "—"}
                      {a.actor_id ? ` · by ${String(a.actor_id).slice(0, 8)}` : ""}
                    </span>
                  </div>
                  <Badge variant={
                    a.metadata?.status === "success" || a.metadata?.status === "rolled_back" ? "default" :
                    a.metadata?.status === "failed" ? "destructive" : "secondary"
                  }>{a.metadata?.status ?? "—"}</Badge>
                </div>
              ))}
              {audit.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">No deploy/backup/restore actions recorded yet.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

    </DashboardShell>
  );
}
