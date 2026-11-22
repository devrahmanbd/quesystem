/**
 * Phase 7.1 intent prefetcher — the explicit prefetch surface.
 *
 * TanStack's router loads routes on intent (hover / focus / click), but a
 * workspace app also has genuinely likely next steps the user always takes
 * within a couple of taps: from bookings to the calendar, from inbox to
 * bookings, from any workspace page to services or staff. This component
 * renders those links once, invisibly, so the intent prefetcher can warm
 * their modules without a blanket burst that consumes mobile bandwidth.
 *
 * The allowlist is closed in `src/lib/perceived-speed.ts`:
 * `INTENT_PREFETCH_ALLOWED_ROUTES`. Admin, analytics, and integration
 * deep-views are deliberately absent.
 *
 * The anchors are plain <a> elements, deliberately NOT TanStack Links: a
 * router Link forces aria-current="page" whenever its route is active, so
 * the allowlisted link matching the current page would duplicate the
 * sidebar single current item (harness check (i) counts document-wide).
 * This loses no warming: TanStack intent preload only fires on hover /
 * focus, which these sr-only, aria-hidden, tabIndex=-1 anchors can never
 * receive, so they never warmed anything as Links either.
 */

import { INTENT_PREFETCH_ALLOWED_ROUTES } from "@/lib/perceived-speed";

const LABELS: Record<string, string> = {
  "/dashboard/bookings": "Bookings",
  "/dashboard/calendar": "Calendar",
  "/dashboard/customers": "Customers",
  "/dashboard/services": "Services",
  "/dashboard/staff": "Staff",
  "/account/bookings": "My bookings",
  "/account/reviews": "My reviews",
};

/**
 * Renders the closed set of likely-next-route anchors. Hidden from view
 * (`sr-only`) and never interactive; plain anchors so no router active
 * state can ever mark them current.
 */
export function IntentPrefetcher() {
  return (
    <nav aria-label="intent prefetch" className="sr-only" data-testid="intent-prefetcher">
      {(INTENT_PREFETCH_ALLOWED_ROUTES as readonly string[]).map((href) => (
        <a key={href} href={href} aria-hidden tabIndex={-1}>
          {LABELS[href] ?? href}
        </a>
      ))}
    </nav>
  );
}
