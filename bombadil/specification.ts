/**
 * Bombadil specification for QUE's public marketing surface.
 *
 * READ-ONLY by construction:
 * - The CLI --allow-url boundary (see bombadil/README.md) keeps exploration
 *   on public marketing pages. No dashboard, tenant, embed, or API routes.
 * - Clicks inside <form> elements are filtered out, and the default
 *   `inputs` generator is deliberately NOT exported, so the explorer can
 *   never type into or submit a form. Form interaction belongs in a future
 *   authenticated spec against a scratch backend.
 * - Default properties check for HTTP error codes, uncaught exceptions,
 *   unhandled promise rejections, and console errors on every state.
 *
 * Run: see bombadil/README.md. Requires the bombadil binary (v0.7.10);
 * the @antithesishq/bombadil package is types-only and is NOT a runtime
 * dependency — the binary bundles the spec runtime.
 */
import { always, weighted } from "@antithesishq/bombadil";
import { isAction, type Range } from "@antithesishq/bombadil/actions";
import { extract, type Point } from "@antithesishq/bombadil/browser";
import {
  back,
  clicks,
  forward,
  navigation,
  reload,
  scroll,
  waitOnce,
} from "@antithesishq/bombadil/browser/defaults/actions";
import {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
};

// Every <form> bounding rect on the current page, for click filtering.
const formRects = extract((state) =>
  Array.from(state.document.querySelectorAll("form")).map((el) => {
    const rect = el.getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  }),
);

function inForm({ x, y }: Point<Range>): boolean {
  if (typeof x !== "number" || typeof y !== "number") return false;
  return formRects.current.some(
    (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
  );
}

export const queActions = weighted([
  [
    100,
    clicks.filter(
      (action) => !(isAction(action, "Click") && inForm(action.Click.point)),
    ),
  ],
  [20, navigation],
  [20, scroll],
  [10, back],
  [5, forward],
  [5, reload],
  [5, waitOnce],
]);

// Every captured state renders a non-empty document title.
const pageTitle = extract((state) => state.document.title || "");
export const hasTitle = always(() => pageTitle.current !== "");

// The /status page always shows its checked-at timestamp (the 0.9 wiring:
// the page runs the live health check on every load and renders <time>).
const statusCheckedAt = extract((state) =>
  state.window.location.pathname === "/status"
    ? state.document.querySelector("time") !== null
    : true,
);
export const statusShowsCheckedAt = always(() => statusCheckedAt.current);
