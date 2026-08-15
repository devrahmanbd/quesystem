/**
 * jsx-dev-runtime shim (Phase 14 launch fix).
 *
 * The upstream vite config pins NODE_ENV=development for every build, so the
 * SSR bundle emits `jsxDEV` call sites. React 19's production
 * `react/jsx-dev-runtime` stub exports `jsxDEV = void 0`, crashing SSR.
 * This shim re-exports the production `jsx` function under the `jsxDEV` name
 * with the identical (type, props, key) shape, so bundled call sites resolve
 * to a working function. Development-only metadata arguments that `jsxDEV`
 * nominally accepts are ignored, which is safe in production.
 */
import { jsx } from "react/jsx-runtime";
export { jsx as jsxDEV };
export { Fragment } from "react";
