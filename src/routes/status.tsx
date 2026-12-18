import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { keywordsFor } from "@/lib/seo-keywords";
import { runHealthCheck } from "@/lib/health-check";

const STATUS_ORIGIN = "https://que.qubickle.com";

export const Route = createFileRoute("/status")({
  loader: async () => runHealthCheck(),
  head: () => {
    const keywords = keywordsFor("/status").join(", ");
    const url = `${STATUS_ORIGIN}/status`;
    return {
      meta: [
        { title: "QUE Platform Status" },
        {
          name: "description",
          content:
            "Current status of the QUE platform, checked live against the database on every load.",
        },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
        { property: "og:title", content: "System status — QUE" },
        {
          property: "og:description",
          content: "Current platform status, checked live against the database.",
        },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary" },
        { name: "twitter:title", content: "QUE Platform Status" },
        {
          name: "twitter:description",
          content: "Current platform status, checked live against the database.",
        },
      ],
      links: [
        { rel: "stylesheet", href: marketingCss },
        { rel: "canonical", href: url },
      ],
    };
  },
  component: StatusPage,
});

function StatusPage() {
  const health = Route.useLoaderData();
  const isOk = health.db === "ok";
  return (
    <main className="que-marketing-page">
      <PublicSiteNav />
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div
          className={
            isOk
              ? "inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
              : "inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400"
          }
        >
          <span className="relative flex h-2.5 w-2.5">
            {isOk && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={
                isOk
                  ? "relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500"
                  : "relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500"
              }
            />
          </span>
          {isOk ? "Operational" : "Degraded"}
        </div>

        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Live Platform Status
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-muted">
          This page runs the same database check as{" "}
          <code className="rounded-md border border-hairline bg-surface-1 px-2 py-0.5 font-mono text-xs text-ink font-semibold">
            /api/public/healthz
          </code>{" "}
          on every load. Last checked{" "}
          <time dateTime={health.ts} className="font-mono text-sm">
            {health.ts}
          </time>
          {isOk ? (
            <> — the database answered in {health.db_ms} ms.</>
          ) : (
            <> — the database check failed, so the platform is degraded.</>
          )}
        </p>

        <div className="mt-8 rounded-2xl border border-hairline bg-surface-1 p-2 sm:p-4 shadow-sm">
          <ul className="divide-y divide-hairline">
            <li className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 transition-colors hover:bg-surface-2/40 rounded-xl">
              <div>
                <div className="font-display font-semibold text-ink text-base">
                  Platform database
                </div>
                <div className="text-xs text-ink-muted mt-0.5">
                  Live check: one read from the plans table, the same check{" "}
                  <code className="font-mono">/api/public/healthz</code> runs.
                </div>
              </div>
              <span
                className={
                  isOk
                    ? "inline-flex shrink-0 items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                    : "inline-flex shrink-0 items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400"
                }
              >
                <span
                  className={
                    isOk
                      ? "h-2 w-2 rounded-full bg-emerald-500"
                      : "h-2 w-2 rounded-full bg-amber-500"
                  }
                />
                {isOk ? "Operational" : "Degraded"}
              </span>
            </li>
          </ul>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-ink-muted">
          Per-subsystem status (API, dashboard, bookings, payments, notifications, CMS) is not
          monitored yet. This page reports only the database check until subsystem monitoring
          exists.
        </p>
      </div>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}
