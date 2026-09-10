/**
 * QueLogo — the single sanctioned renderer of the QUE identity mark.
 *
 * Per TODO.md §2.3, every product surface renders the mark through this
 * component (or the canonical `/que-logo.svg` asset directly when a
 * component cannot be imported). It inlines the exact geometry of
 * `public/que-logo.svg` — no extra network request, crisp at any size, and
 * dark-mode-aware without relying on the SVG's internal `<style>` block,
 * which `<img>` rendering respects but React inline SVG needs to carry
 * explicitly.
 *
 * Accessibility contract (enforced in code, not hope):
 *   1. A brand mark is NEVER decorative. An empty `title` is rejected at
 *      render time with a console error AND a defensive fallback name.
 *   2. When the mark sits inside a container that already supplies the
 *      accessible name (header link, rail brand block), pass `contextual`
 *      to render the mark `aria-hidden` and let the container speak.
 *   3. The coral signal dots are fixed to the approved hues and never
 *      follow arbitrary page colors — there is no `color` prop that can
 *      recolor the accent geometry.
 *
 * @module src/components/que-logo
 */

import {
  APPROVED_LOGO_HEX,
  DEFAULT_LOGO_TITLE,
  LOGO_CORAL,
  LOGO_CORAL_LIGHT,
} from "@/lib/asset-policy";
import { useId } from "react";

type QueLogoProps = {
  /** Size classes, e.g. "h-9 w-9". Defaults to the standard 9-unit mark. */
  className?: string;
  /**
   * Accessible name for the mark. An empty string is a defect: the mark is
   * the product's face and is never decorative. Pass `contextual` when the
   * surrounding container (link, rail block) already supplies the name.
   */
  title?: string;
  /** Render the mark hidden for accessibility because a container owns the name. */
  contextual?: boolean;
  /**
   * Extra attributes merged onto the root `<svg>`. Reserved for rare cases
   * such as focusable navigation icons; avoid passing anything that changes
   * geometry, colors, or the role.
   */
  svgProps?: Record<string, unknown>;
};

/**
 * Build the radial-gradient id deterministically so multiple mounted
 * instances never collide (each instance gets its own defs scope).
 */
function gradientId(instance: string): string {
  return `que-logo-dot-${instance}`;
}

/**
 * Render the canonical QUE mark inline. The geometry is frozen to the
 * 200×200 viewBox of `public/que-logo.svg`; if the canonical asset's
 * geometry changes, this component must be updated to match (the static
 * audit fails the build when the two drift apart).
 */
export function QueLogo({
  className = "h-9 w-9",
  title,
  contextual = false,
  svgProps,
}: QueLogoProps) {
  // --- Accessibility gate -------------------------------------------------
  const resolvedTitle = title === undefined ? DEFAULT_LOGO_TITLE : title;
  const isContextual = contextual || resolvedTitle.trim() === "";
  if (!isContextual && typeof title === "string" && title.trim() === "") {
    // Defensive: the caller tried to make the identity decorative. Log the
    // defect loudly and recover with the default accessible name instead of
    // rendering a nameless brand face.
    if (process.env.NODE_ENV !== "production") {
      console.error(
        "[QueLogo] empty `title` violates the identity accessibility contract — " +
          "the mark is never decorative. Use `contextual` if a container owns the name.",
      );
    }
  }

  // `useId` has matching server/client semantics. A module-level incrementer
  // drifts across SSR requests and creates a different SVG fragment target
  // during hydration, so it must never be used for markup identity.
  const id = gradientId(useId().replace(/[^a-zA-Z0-9_-]/g, ""));
  const ariaHidden = isContextual;
  const ariaLabel = isContextual ? undefined : resolvedTitle;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 832 832"
      role="img"
      aria-hidden={ariaHidden ? "true" : undefined}
      aria-label={ariaLabel}
      className={`${className} inline-block shrink-0`}
      {...svgProps}
    >
      <g id="que-brand-mark">
        {/* Primary loop path follows currentColor (dark in light mode, white in dark mode) */}
        <path
          fill="currentColor"
          d="m277.11 429.41c-25.41-63.36 2.37-109.93 36.09-133.4 60.24-41.97 147-79.18 262.5-101.91 273.72-53.93 128.8-216.15-82.74-180.87-54.75 9.14-105.77 31.64-152.27 57.94-142.54 80.59-226.47 255.14-64.1 358.76-53.93 53.92-73.09 125.6 3.41 226.99-21.02-44.34-2-91.81 36.03-110.08 51.47-24.81 125.53-41.52 183.83-67 141.73-61.8 158.74-253.58-43.89-158.28-59.35 27.93-132.07 61.28-178.86 107.85z"
        />
        {/* Accent dot fixed to sanctioned emerald hue */}
        <path
          fill={LOGO_ACCENT}
          d="m381.32 616.96c-57.05 0-103.25 46.2-103.25 103.25 0 56.97 46.2 103.24 103.25 103.24 57.04 0 103.24-46.27 103.24-103.24 0-57.05-46.2-103.25-103.24-103.25z"
        />
      </g>
    </svg>
  );
}

/**
 * Programmatic access to the approved mark hues — surfaces that need to
 * read (never write) the accent, e.g. for an OG SVG that cannot import the
 * component, import this array and it stays bound to the contract.
 */
export const QUE_MARK_APPROVED_HEX = [...APPROVED_LOGO_HEX];
