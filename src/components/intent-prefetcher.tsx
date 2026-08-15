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
 * NOTE: the links use `className="sr-only"` so they never paint; TanStack's
 * intent prefetch attaches to the anchor's href and warm-loads the chunk.
 */

import { Link } from "@tanstack/react-router";
import { INTENT_PREFETCH_ALLOWED_ROUTES } from "@/lib/perceived-speed";

const LABELS: Record<string, string> = {
  "/dashboard/bookings": "Bookings",
  "/dashboard/calendar": "Calendar",
  "/dashboard/inbox": "Inbox",
  "/dashboard/services": "Services",
  "/dashboard/staff": "Staff",
  "/account/bookings": "My bookings",
  "/account/reviews": "My reviews",
};

/**
 * Renders the closed set of likely-next-route anchors. Hidden from view
 * (`sr-only`) but present in the DOM so the router's intent prefetch can
 * resolve their chunks.
 */
export function IntentPrefetcher() {
  return (
    <nav aria-label="intent prefetch" className="sr-only" data-testid="intent-prefetcher">
      {(INTENT_PREFETCH_ALLOWED_ROUTES as readonly string[]).map((href) => (
        <Link key={href} to={href} aria-hidden tabIndex={-1} preload="intent">
          {LABELS[href] ?? href}
        </Link>
      ))}
    </nav>
  );
}
