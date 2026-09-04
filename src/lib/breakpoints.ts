import { BUILDER_BREAKPOINTS } from "@/lib/builder-contract";

/**
 * Responsive breakpoint tokens (TODO.md step 10, 2026-09-04).
 *
 * Single source of truth for every NEW content-surface layout decision
 * (builder canvas §U4, editor chrome, SEO suite, media library). Derived from
 * `BUILDER_BREAKPOINTS` so the canvas device switcher and CSS media queries can
 * never drift. Pre-existing marketing media queries keep their rem values until
 * they are next touched under the design-correction rule — new work uses these.
 *
 * CSS mirrors: `--que-bp-tablet` / `--que-bp-mobile` in `src/styles.css` :root;
 * parity is pinned by `tests/unit/breakpoint-tokens.test.ts`.
 */

export type BreakpointId = "desktop" | "tablet" | "mobile";

export const BREAKPOINTS = BUILDER_BREAKPOINTS;

export const BREAKPOINT_PX: Record<BreakpointId, number | null> = {
  desktop: null,
  tablet: 1024,
  mobile: 767,
} as const;

export const BREAKPOINT_CSS_VARS: Record<Exclude<BreakpointId, "desktop">, string> = {
  tablet: "--que-bp-tablet",
  mobile: "--que-bp-mobile",
} as const;

/** max-width media query value for a breakpoint boundary (desktop has no upper bound). */
export function maxMediaQuery(id: Exclude<BreakpointId, "desktop">): string {
  return `(max-width: ${BREAKPOINT_PX[id]}px)`;
}
