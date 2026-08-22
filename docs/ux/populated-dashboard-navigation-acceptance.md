# Populated dashboard and navigation acceptance criteria

## Local-only fixture boundary

The populated visual-regression path must be available only in local automated
test execution. It must never be enabled by a production build, public query
parameter, user-supplied header, or customer account state. The fixture will
return deterministic in-memory presentation data and will not call Supabase,
server functions, mutations, route actions, or tenant APIs.

## Populated dashboard evidence

The fixture must render the owner Decision Deck with a real lead decision,
daily actions, momentum context, and run sheet. It must also render the bookings
workbench with a search/control region, status controls, table rows, and schedule
context. Captures must cover 375, 768, 1280, and 1536 pixel viewports, with no
horizontal overflow and no action that mutates data.

## Sidebar and mobile-dock contract

The desktop rail must preserve the existing verified-access guard, communicate
the selected route using more than color, and keep route labels, icon names, and
focus states intelligible. Rail and dock controls must provide at least a 44 by
44 CSS-pixel interactive target where device space permits. The mobile dock and
sheet must not render daily workspace destinations before access is verified,
must keep keyboard focus reachable, and must respect the existing
reduced-motion preference. Hover and press feedback must remain transform and
opacity based, complete within 180 milliseconds, and not interfere with route
activation.

## Correctness boundary

This is a presentation and test-fixture task. It must not change authentication,
workspace roles, permissions, data fetching in production, RLS, canonical public
paths, booking actions, or onboarding creation semantics.

## Initial visual evidence — 2026-08-22

The development-only populated fixture rendered the real booking workbench at
375 × 812 and 1280 × 900 without any server-side workspace read. The desktop
rail is expanded by default, presents grouped labels at a useful working
density, and keeps the selected Bookings route distinct with the Signal QUE
commitment marker. The populated table uses readable row separation and status
controls rather than an undifferentiated card wall.

The initial captures are not final visual evidence because the global cookie
consent panel obscured the lower portion of the populated table on mobile and
part of the desktop canvas. The capture fixture will set the existing consent
preference before navigation, then the mobile dock and full table will be
recaptured without changing customer, tenant, or booking data.

## Unobscured booking-view review — 2026-08-22

With the existing local consent preference set in the isolated browser context,
the populated booking table is fully visible at 375 × 812 and 1280 × 900. On
mobile, the selected List mode remains legible, controls do not overflow, and
the five-item daily dock remains visible above the safe-area edge. The active
Bookings destination uses an icon, label, commitment color, and position
treatment rather than relying on color alone.

On desktop, the rail is expanded for first-use orientation, retains route-group
labels, and uses a clear selected-row marker. The table has a compact, readable
column hierarchy; status controls remain visually associated with their rows;
and the filter cluster does not become a generic equal-card wall. No clipping or
horizontal overflow was visible in either reviewed viewport.

The review found no visual evidence that the sidebar itself is structurally
broken. The previous collapsed-first rail preference and undersized mobile
targets were the confirmed usability risks; the current repair makes the
first-use rail readable and the mobile dock targets measurable. A separate
Decision Deck screenshot capture is still required so this evidence covers both
populated dashboard views requested for the regression pass.

## Populated Decision Deck review — 2026-08-22

The local-only fixture now captures the populated Decision Deck independently
from the booking table. At 375 × 812, the topbar controls remain separate, the
daily dock remains above the safe-area edge, choice actions stack into readable
rows, the top-decision panel retains a clear primary action, and the run sheet
remains scannable without horizontal scrolling. At 1280 × 900, the expanded
first-use rail provides legible route orientation while the Decision Deck uses
its wide canvas for action choices, the decision panel, momentum signals, and
the run sheet rather than a generic equal-card grid.

The review confirms the repaired rail and mobile dock satisfy their requested
visual responsibilities. It also revealed a separate presentational follow-up:
the route-announcer’s programmatic focus leaves a full browser-style outline on
the long workspace heading in captured dashboard views. That focus transfer is
important for screen-reader and keyboard context, but its visual treatment
should be narrowed to an intentional Signal QUE focus ring rather than the
browser-default heading rectangle. This does not affect sidebar or dock
accessibility and will be audited before any additional style change.

## Final populated capture review — 2026-08-22

The focused route heading now uses a restrained aqua underline, retaining the
programmatic focus announcement without the full-width browser-default rectangle
observed in the earlier capture. The 1280 px Decision Deck capture confirms the
expanded rail is legible at first use, active navigation is unmistakable without
overusing lime, and the schedule surface maintains a readable decision-workbench
hierarchy.

At 375 px, the topbar controls fit without collision, daily actions remain
individually tappable, the run sheet remains contained, and the dock presents
five 48 px-or-larger destinations. The screenshot also shows the fixed dock
passing over the long top-decision panel while the document scrolls beneath it.
That behavior is structurally appropriate for a persistent mobile navigator, but
the dock material must be more opaque so passing decision content cannot compete
visually with its labels. This is a small visual-material correction only; the
touch target, layout, focus, and access behavior already pass.

## Dock material correction verified — 2026-08-22

The mobile dock’s mineral gradient now resolves to opaque surface/canvas colors
instead of allowing the long top-decision message to show through as it scrolls
under the persistent navigation. The post-correction four-viewport visual suite
passed **4/4 in 24.7 seconds**, and the new 375 px Decision Deck capture confirms
that dock labels, the selected lime state, and the aqua live indicator retain
clear separation from the content beneath. The dock’s existing 48 px-or-larger
targets, `:active` scale feedback, visible keyboard focus ring, and
reduced-motion behavior were retained.
