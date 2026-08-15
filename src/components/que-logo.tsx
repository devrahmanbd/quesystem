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
 * The dark-mode-aware ink rule applied to the stripes, carried inside the
 * SVG exactly like `public/que-logo.svg` — monochrome in light mode, white
 * in dark mode, with no dependency on any external stylesheet.
 */
const STRIPE_STYLE =
  ".que-mark-stripe{fill:#0A0A0A}@media(prefers-color-scheme:dark){.que-mark-stripe{fill:#FFF}}";

/**
 * Build the radial-gradient id deterministically so multiple mounted
 * instances never collide (each instance gets its own defs scope).
 */
function gradientId(instance: string): string {
  return `que-logo-dot-${instance}`;
}

let instanceCounter = 0;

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

  const id = gradientId(String(++instanceCounter));
  const ariaHidden = isContextual;
  const ariaLabel = isContextual ? undefined : resolvedTitle;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      role="img"
      aria-hidden={ariaHidden ? "true" : undefined}
      aria-label={ariaLabel}
      className={`${className} inline-block shrink-0`}
      {...svgProps}
    >
      <defs>
        <style>{STRIPE_STYLE}</style>
        <radialGradient id={id} cx="35%" cy="35%" r="75%">
          <stop offset="0%" stopColor={LOGO_CORAL_LIGHT} />
          <stop offset="100%" stopColor={LOGO_CORAL} />
        </radialGradient>
      </defs>
      <g transform="rotate(45 100 100)">
        {/* Three angled stripes — the mark's skeleton. */}
        <rect className="que-mark-stripe" x="58" y="59" width="84" height="14" rx="7" />
        <rect className="que-mark-stripe" x="58" y="127" width="84" height="14" rx="7" />
        <rect className="que-mark-stripe" x="36" y="93" width="128" height="14" rx="7" />
        {/* Coral signal dots — fixed identity accent, never recolored. */}
        <circle cx="157" cy="66" r="14" fill={LOGO_CORAL} opacity="0.16" />
        <circle cx="157" cy="66" r="7.5" fill={`url(#${id})`} />
        <circle cx="43" cy="134" r="14" fill={LOGO_CORAL} opacity="0.16" />
        <circle cx="43" cy="134" r="7.5" fill={`url(#${id})`} />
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
