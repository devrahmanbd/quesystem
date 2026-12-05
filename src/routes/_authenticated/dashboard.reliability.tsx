import { createFileRoute } from "@tanstack/react-router";
/**
 * Phase 9 design reminder: a restrained, evidence-first reliability console.
 * It makes missing or stale recovery evidence visible and cannot run backups,
 * restore data, update WAL, start drills, configure storage, or send alerts.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import {
  DR_READ_ONLY_DISCLOSURE,
  type GovernedDrDrill,
  type GovernedDrHealthRow,
} from "@/lib/governed-dr-health";
import { getGovernedDrHealth, listGovernedDrDrills } from "@/lib/governed-dr-health.functions";
import {
  LOCAL_VISUAL_GOVERNED_DR_HEALTH,
  isLocalVisualDashboardFixture,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/reliability")({
  component: GovernedReliabilityPage,
});

function formatElapsed(seconds: number | null) {
  if (seconds === null) return "Not recorded";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Time unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function stateClass(state: "compliant" | "breach" | "unknown" | "unavailable") {
  if (state === "compliant")
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100";
  if (state === "breach") return "border-destructive/40 bg-destructive/5 text-foreground";
  return "border-amber-500/40 bg-amber-500/10 text-foreground";
}

function EvidenceCell({ label, state, detail }: { label: string; state: string; detail: string }) {
  return (
    <div className="rounded-xl border border-border bg-background/70 p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-medium">{titleCase(state)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function TierEvidenceRow({ row }: { row: GovernedDrHealthRow }) {
  return (
    <li className="border-t border-border py-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 className="font-display text-xl">{row.tier.replace("_", " ").toUpperCase()}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            RPO target {formatElapsed(row.rpo_target_seconds)} · RTO target{" "}
            {formatElapsed(row.rto_target_seconds)}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${stateClass(row.overall_state)}`}
        >
          {titleCase(row.overall_state)}
        </span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <EvidenceCell
          label="Backup evidence"
          state={row.backup_evidence_state}
          detail={
            row.last_backup_age_seconds === null
              ? "No backup time is available."
              : `Last evidence ${formatElapsed(row.last_backup_age_seconds)} ago.`
          }
        />
        <EvidenceCell
          label="WAL evidence"
          state={row.wal_evidence_state}
          detail={
            row.wal_gap_seconds === null
              ? "No usable WAL evidence is available."
              : `Archive gap ${formatElapsed(row.wal_gap_seconds)}.`
          }
        />
        <EvidenceCell
          label="Drill evidence"
          state={row.drill_evidence_state}
          detail={
            row.last_verified_drill_at
              ? `Verified ${formatDate(row.last_verified_drill_at)}.`
              : "No verified drill is recorded."
          }
        />
      </div>
    </li>
  );
}

function DrillRow({ drill }: { drill: GovernedDrDrill }) {
  return (
    <li className="grid gap-2 border-t border-border py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div>
        <p className="font-medium">
          {drill.tier.replace("_", " ").toUpperCase()} · {titleCase(drill.drill_type)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDate(drill.completed_at)} · Duration {formatElapsed(drill.duration_seconds)}
        </p>
      </div>
      <p className="text-sm text-muted-foreground sm:text-right">
        {titleCase(drill.status)} ·{" "}
        {drill.rto_compliant === null
          ? "RTO not assessed"
          : drill.rto_compliant
            ? "RTO met"
            : "RTO missed"}
      </p>
    </li>
  );
}

function GovernedReliabilityPage() {
  return isLocalVisualDashboardFixture() ? (
    <GovernedReliabilityFixture />
  ) : (
    <GovernedReliabilityDataPage />
  );
}

function GovernedReliabilityDataPage() {
  const getHealth = useServerFn(getGovernedDrHealth);
  const listDrills = useServerFn(listGovernedDrDrills);
  const { has } = usePermissions();
  const canRead = has("reliability.view");
  const healthQuery = useQuery({
    queryKey: ["governed-dr-health"],
    queryFn: () => getHealth(),
    enabled: canRead,
  });
  const drillsQuery = useQuery({
    queryKey: ["governed-dr-drills"],
    queryFn: () => listDrills({ data: { limit: 12 } }),
    enabled: canRead,
  });

  if (!canRead) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Reliability evidence
        </p>
        <h1 className="mt-2 font-display text-2xl">Recovery health is restricted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This evidence is limited to platform administrators. Route visibility never substitutes
          for the database role check.
        </p>
      </section>
    );
  }

  if (healthQuery.isLoading)
    return <p className="text-sm text-muted-foreground">Loading recovery evidence…</p>;

  const health = healthQuery.data;
  const tiers = health?.tiers ?? [];
  const drills = drillsQuery.data ?? [];
  const overall = health?.overallState ?? "unavailable";
  const refresh = () => {
    void healthQuery.refetch();
    void drillsQuery.refetch();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
            Reliability evidence
          </p>
          <h1 className="mt-1 font-display text-3xl tracking-tight">
            Recovery health, without control
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{DR_READ_ONLY_DISCLOSURE}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={refresh}
          disabled={healthQuery.isFetching || drillsQuery.isFetching}
        >
          {healthQuery.isFetching || drillsQuery.isFetching ? "Refreshing…" : "Refresh evidence"}
        </Button>
      </header>

      <aside className={`rounded-2xl border p-5 ${stateClass(overall)}`}>
        <h2 className="font-display text-xl">{titleCase(overall)} recovery evidence</h2>
        <p className="mt-2 text-sm opacity-85">
          {overall === "compliant"
            ? "Current backup and WAL evidence meet the displayed RPO targets. This is not a restore guarantee."
            : overall === "breach"
              ? "At least one displayed backup or WAL evidence target is outside its target. No remediation was started."
              : "Recovery readiness cannot be treated as healthy until complete, current evidence is available. No action was started."}
        </p>
      </aside>

      <section
        aria-labelledby="reliability-tiers-heading"
        className="rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 id="reliability-tiers-heading" className="font-display text-2xl">
              Evidence by service tier
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Aggregate evidence only; no backup target, storage path, WAL segment, or credential is
              displayed.
            </p>
          </div>
          {health?.tiers[0]?.observed_at ? (
            <p className="text-xs text-muted-foreground">
              Observed {formatDate(health.tiers[0].observed_at)}
            </p>
          ) : null}
        </div>
        {healthQuery.isError ? (
          <div className="mt-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">Recovery evidence could not be verified.</p>
            <p className="mt-1 text-muted-foreground">
              No healthy state is assumed. Refresh to retry the redacted read.
            </p>
          </div>
        ) : tiers.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-border p-7 text-center">
            <h3 className="font-display text-lg">No recovery evidence is available</h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
              This page cannot create evidence or start a backup, restore, drill, WAL update, or
              alert.
            </p>
          </div>
        ) : (
          <ul className="mt-5">
            {tiers.map((row) => (
              <TierEvidenceRow key={row.tier} row={row} />
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="reliability-drills-heading"
        className="rounded-2xl border border-border bg-card p-5 shadow-sm"
      >
        <h2 id="reliability-drills-heading" className="font-display text-2xl">
          Recent recorded drills
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This history is read-only and does not start, repeat, or change a drill.
        </p>
        {drillsQuery.isError ? (
          <p className="mt-5 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            Drill evidence is unavailable. No successful drill is inferred.
          </p>
        ) : drills.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
            No redacted drill evidence is recorded.
          </p>
        ) : (
          <ul className="mt-5">
            {drills.map((drill) => (
              <DrillRow key={drill.id} drill={drill} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function GovernedReliabilityFixture() {
  const { tiers, drills, overallState } = LOCAL_VISUAL_GOVERNED_DR_HEALTH;
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10" data-testid="governed-dr-health-fixture">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Reliability evidence
        </p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">
          Recovery health, without control
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Local fixture only. It contains aggregate, redacted evidence and no operational
          identifiers or controls.
        </p>
      </header>
      <aside className={`rounded-2xl border p-5 ${stateClass(overallState)}`}>
        <h2 className="font-display text-xl">Unknown recovery evidence</h2>
        <p className="mt-2 text-sm opacity-85">
          Missing or stale evidence is visible. This fixture cannot start a backup, restore, drill,
          WAL update, or alert.
        </p>
      </aside>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-display text-2xl">Evidence by service tier</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Preview values are aggregate only and deliberately include unknown and stale states.
        </p>
        <ul className="mt-5">
          {tiers.map((row) => (
            <TierEvidenceRow key={row.tier} row={row} />
          ))}
        </ul>
      </section>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-display text-2xl">Recent recorded drills</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          No drill can be started, repeated, or modified from this fixture.
        </p>
        <ul className="mt-5">
          {drills.map((drill) => (
            <DrillRow key={drill.id} drill={drill} />
          ))}
        </ul>
      </section>
    </div>
  );
}
