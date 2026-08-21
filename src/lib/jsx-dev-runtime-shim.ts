/**
 * jsx-dev-runtime shim (Phase 14 launch fix).
 *
 * The upstream vite config pins NODE_ENV=development for every build, so the
 * SSR bundle emits `jsxDEV` call sites. React 19's production
 * `react/jsx-dev-runtime` stub exports `jsxDEV = void 0`, crashing SSR.
 * This shim retains React's `jsxDEV` call signature while dispatching static
 * sibling collections through `jsxs`. The previous bare alias to `jsx`
 * discarded the fourth `isStaticChildren` argument. In a development-pinned
 * build, that made React interpret ordinary static JSX siblings as an
 * unkeyed dynamic array and emit false-positive key warnings on every route.
 */
import { jsx, jsxs } from "react/jsx-runtime";

export function jsxDEV(
  type: Parameters<typeof jsx>[0],
  props: Parameters<typeof jsx>[1],
  key: Parameters<typeof jsx>[2],
  isStaticChildren?: boolean,
) {
  return (isStaticChildren ? jsxs : jsx)(type, props, key);
}

export { Fragment } from "react";
