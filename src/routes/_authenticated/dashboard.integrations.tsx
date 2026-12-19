import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getIntegrationCatalogue } from "@/lib/integrations.functions";
import type { IntegrationEntry, IntegrationStatus } from "@/lib/integration-catalogue";

export const Route = createFileRoute("/_authenticated/dashboard/integrations")({
  head: () => ({ meta: [{ title: "Integrations — Que" }] }),
  component: IntegrationsPage,
});

/**
 * Truthful catalogue (audit 2026-12-19): statuses come from real
 * workspace/platform configuration via getIntegrationCatalogue, or say
 * "Not available yet" for capabilities that do not ship in beta.
 * Nothing here is hardcoded "live".
 */
const CATEGORIES = [
  "Calendar",
  "Conferencing",
  "Payments",
  "CRM",
  "Email & messaging",
  "Automation",
  "Identity",
  "Analytics",
] as const;

const STATUS_STYLE: Record<IntegrationStatus, string> = {
  connected: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  on: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  not_connected: "bg-slate-500/15 text-slate-700 ring-slate-500/30 dark:text-slate-300",
  off: "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
  not_available: "bg-slate-500/15 text-slate-700 ring-slate-500/30 dark:text-slate-300",
  platform: "bg-slate-500/15 text-slate-700 ring-slate-500/30 dark:text-slate-300",
};

function IntegrationsPage() {
  const catalogueFn = useServerFn(getIntegrationCatalogue);
  const query = useQuery({
    queryKey: ["integration-catalogue"],
    queryFn: () => catalogueFn(),
    staleTime: 30_000,
  });
  const entries: IntegrationEntry[] = query.data?.entries ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Integrations
          </p>
          <h1 className="mt-2 font-display text-3xl">Connections and channels</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            What is actually connected for this workspace, what is switched on, and what is not
            available yet in beta. Statuses are read from your workspace and platform configuration
            — an integration is only shown as connected or on when it really is.
          </p>
        </div>
        <Link
          to="/dashboard/integrations/status"
          className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium hover:border-foreground/40"
        >
          View calendar status →
        </Link>
      </div>

      {query.isPending ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading integration status…
        </p>
      ) : query.isError ? (
        <div className="rounded-xl border border-border bg-card p-5" role="alert">
          <p className="text-sm text-muted-foreground">
            Integration status could not be loaded, so no connection state is shown rather than
            guessed.
          </p>
          <button
            type="button"
            className="mt-3 min-h-11 text-sm font-medium underline"
            onClick={() => void query.refetch()}
          >
            Try again
          </button>
        </div>
      ) : (
        CATEGORIES.map((cat) => {
          const items = entries.filter((i) => i.category === cat);
          if (!items.length) return null;
          return (
            <section key={cat} aria-labelledby={`cat-${cat}`}>
              <h2
                id={`cat-${cat}`}
                className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground"
              >
                {cat}
              </h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {items.map((it) => {
                  const inner = (
                    <article className="group flex h-full flex-col justify-between rounded-xl border border-border bg-card p-4 transition hover:border-foreground/40">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-base">{it.name}</h3>
                          <span
                            className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ring-1 ${STATUS_STYLE[it.status]}`}
                          >
                            {it.statusLabel}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">{it.detail}</p>
                      </div>
                      {it.to ? (
                        <span className="mt-4 text-xs font-medium text-primary group-hover:underline">
                          Open settings →
                        </span>
                      ) : null}
                    </article>
                  );
                  if (it.to)
                    return (
                      <Link key={it.name} to={it.to as "/dashboard"}>
                        {inner}
                      </Link>
                    );
                  return <div key={it.name}>{inner}</div>;
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
