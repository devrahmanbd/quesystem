import { createFileRoute } from "@tanstack/react-router";
import { Route as IndexRoute, MarketingHome } from "./index";

const landingLoader = IndexRoute.options.loader || (() => null);
const indexHead = IndexRoute.options.head || (() => ({}));
/** Alias head: identical to the homepage (canonical already points at
 *  "/") except robots is noindex, so /landing never competes with the
 *  canonical homepage in search results. It is also excluded from the
 *  sitemap. */
const landingHead = (ctx: Parameters<typeof indexHead>[0]) => {
  const head = indexHead(ctx) as {
    meta?: Array<Record<string, string>>;
    [key: string]: unknown;
  };
  return {
    ...head,
    meta: (head.meta ?? []).map((entry) =>
      entry.name === "robots" ? { ...entry, content: "noindex, follow" } : entry,
    ),
  };
};

/**
 * Preview alias for the flagship landing page.
 *
 * The sandbox preview gateway intercepts the exact root path (`/`) of an
 * exposed port with its own preview page and returns 500 instead of
 * proxying. All other paths forward normally. This route lets reviewers
 * reach the full homepage under `/landing` while the production deployment at
 * `que.qubickle.com` continues to serve the root path as the canonical
 * homepage. It is a pure alias — identical component, loader, and meta
 * output — and is safe to leave in place.
 */
export const Route = createFileRoute("/landing")({
  loader: landingLoader,
  head: landingHead,
  component: function LandingPage() {
    const data = Route.useLoaderData() as { host?: string } | null;
    return <MarketingHome loaderHost={data?.host} />;
  },
});
