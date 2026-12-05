import { createFileRoute, Link } from "@tanstack/react-router";

/**
 * The old allowlist/analytics administration page has no governed authority.
 * Keep an explicit explanatory boundary rather than a stale, unsafe UI.
 */
export const Route = createFileRoute("/_authenticated/admin/embed")({
  component: LegacyEmbedAdministrationRetired,
});

function LegacyEmbedAdministrationRetired() {
  return (
    <main
      className="container-editorial max-w-2xl py-12"
      aria-labelledby="embed-admin-retired-title"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
        Retired administration surface
      </p>
      <h1 id="embed-admin-retired-title" className="mt-3 font-display text-3xl">
        Legacy embed allowlists are no longer available
      </h1>
      <p className="mt-4 max-w-prose text-sm leading-6 text-muted-foreground">
        Booking embeds now require a governed publication with explicit HTTPS origins, lifecycle
        controls, and a publication-specific frame policy. Legacy analytics remain disabled.
      </p>
      <Link
        to="/dashboard/embed"
        className="mt-6 inline-flex min-h-11 items-center rounded-md bg-foreground px-4 text-sm font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Open governed booking embeds
      </Link>
    </main>
  );
}
