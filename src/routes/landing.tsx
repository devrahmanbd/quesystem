import { createFileRoute } from "@tanstack/react-router";
import { Route as IndexRoute } from "./index";

const LandingIndex = IndexRoute.options.component;
const landingLoader = IndexRoute.options.loader || (() => null);
const landingHead = IndexRoute.options.head || (() => ({}));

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
  component: () => <LandingIndex />,
});
