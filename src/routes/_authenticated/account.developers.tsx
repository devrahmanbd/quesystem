import { createFileRoute, Link } from "@tanstack/react-router";

/** Phase 8 design reminder: legacy personal API-key management is retired; governed tenant credentials live only in the canonical dashboard console. */
export const Route = createFileRoute("/_authenticated/account/developers")({
  component: RetiredDeveloperSettings,
});

function RetiredDeveloperSettings() {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
        Developer settings
      </p>
      <h1 className="mt-2 font-display text-2xl">Legacy API-key settings are retired</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Personal API-key management no longer creates or activates credentials. Authorized workspace
        operators can review the gated, test-only developer-key lifecycle in the canonical console.
      </p>
      <Link
        to="/dashboard/developers"
        className="mt-5 inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline"
      >
        Open governed developer credentials
      </Link>
    </section>
  );
}
