import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getJob } from "@/lib/system-updates.functions";

const STAGES = ["backup", "build", "migrate", "health", "swap", "rollback"] as const;
type Stage = (typeof STAGES)[number];

const stateColor: Record<string, "default" | "destructive" | "secondary" | "outline"> = {
  ok: "default",
  failed: "destructive",
  running: "secondary",
  skipped: "outline",
  pending: "outline",
};

export function DeployProgressPanel({ jobId }: { jobId: string | null }) {
  const getJobFn = useServerFn(getJob);
  const logRef = useRef<HTMLPreElement | null>(null);

  const q = useQuery({
    queryKey: ["system-update-job", jobId],
    queryFn: () => getJobFn({ data: { id: jobId! } }),
    enabled: !!jobId,
    // Poll quickly while running, slow down once terminal.
    refetchInterval: (q) => {
      const s = (q.state.data as any)?.status;
      return s === "queued" || s === "running" ? 1500 : false;
    },
  });

  // auto-scroll log to bottom on update
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [q.data?.log]);

  if (!jobId) return null;
  const job: any = q.data ?? {};
  const progress: Record<string, string> = job.progress ?? {};

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          <span>Live progress</span>
          <span className="font-mono text-xs text-muted-foreground">{job.target_tag}</span>
          <Badge variant={
            job.status === "success" || job.status === "rolled_back" ? "default" :
            job.status === "failed" ? "destructive" : "secondary"
          }>{job.status ?? "…"}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {STAGES.map((s) => {
            const state = progress[s] ?? "pending";
            if (s === "rollback" && state === "pending") return null;
            return (
              <Badge key={s} variant={stateColor[state] ?? "outline"} className="capitalize">
                {s}: {state}
              </Badge>
            );
          })}
        </div>
        <pre
          ref={logRef}
          className="max-h-72 overflow-auto rounded-md bg-zinc-950 p-3 text-[11px] leading-snug text-zinc-100 font-mono whitespace-pre-wrap"
        >
{job.log || "Waiting for worker to claim the job…"}
        </pre>
        {job.error && (
          <p className="text-xs text-destructive">Error: {job.error}</p>
        )}
      </CardContent>
    </Card>
  );
}

export function useTrackedJob() {
  const [jobId, setJobId] = useState<string | null>(null);
  return { jobId, track: (id: string) => setJobId(id) };
}
