# Dashboard visual regression — 2026-08-22

## Scope and environment

The captured pass reused the isolated Playwright owner fixture against a local
development server at `http://127.0.0.1:8080`. It only navigated to
`/dashboard`; it did not submit onboarding, create a workspace, change a booking,
or invoke a dashboard mutation. The fixture resolved to the existing fail-closed
workspace-access recovery surface during the capture, so these images validate
the shell and recovery boundary rather than the populated Decision Deck or
bookings workbench.

## Responsive capture findings

| Viewport | Observed result | Final assessment |
| --- | --- | --- |
| 375 × 812 | The compact topbar remained readable and no unauthorized daily dock appeared. The recovery panel stayed inside the viewport. The retry action was initially inline and narrowed the message excessively; the action now occupies a second grid row below the copy. | **Pass after remediation**: explanatory copy has a usable line length and the action remains visibly associated with the recovery state. |
| 768 × 1024 | The compact topbar, account control, and recovery panel retained a comfortable message measure. The retry action remained aligned with the content without crowding it. | **Pass** for tablet composition. |
| 1280 × 900 | The collapsed rail, topbar seam, account control, and recovery panel aligned correctly. The recovery title, explanatory text, and retry control remained balanced in a single horizontal composition. | **Pass** for shell alignment and desktop recovery composition. |
| 1536 × 960 | The collapsed rail, header seam, recovery panel, and action maintained proportion with no stretched controls or accidental whitespace collision. | **Pass** for wide-desktop composition. |

The established responsive suite asserted no horizontal overflow at the tested
widths. The initial mobile finding was a visual readability issue rather than an
overflow or access-control regression. The contained CSS grid correction resolved
it without changing route behavior, copy, retry behavior, or authorization.

## Automated verification

The five-case authenticated `dashboard-responsive` Playwright suite passed
before and after the correction. The final post-remediation run passed **5/5 in
45.6 seconds**. It exercises the mobile, tablet, desktop, and wide-desktop
workspace conditions with the isolated fixture and does not perform customer,
tenant, booking, or onboarding mutations.

The guarded production build also passed with non-routable placeholder public
values, including the project's SSR bundle verification. No production secret or
tenant data was required for that build.

## Coverage limit

The same fixture passed the established responsive dashboard suite, but its
capture run resolved to the conservative recovery surface. The captured images
therefore cannot be used to claim direct screenshot review of the populated
Decision Deck, booking control bar, table, day schedule, or mobile daily dock.
Their DOM, responsive, route-safety, and overflow contracts passed in automated
coverage; a visually populated capture requires a local service role
configuration or a disposable environment whose authorized fixture resolves to
an active workspace.

## Token and markup inspection

The inspected stylesheet keeps the Signal QUE system semantic and scoped. The
`--prism-*` aliases bridge canvas, surface, live, commitment, attention, risk,
completion, and failure states to the existing workspace palette. The
authenticated extension consumes those aliases through existing classes only:
the rail/topbar, active navigation marker, account menu, control bar, view
switcher, filter chip, booking table, status selector, runway fields, and mobile
dock. This avoids raw per-route hue overrides and preserves access and mutation
ownership in the route components.

No token inconsistency, focus-ring regression, horizontal overflow, unauthorized
navigation disclosure, or desktop/tablet/wide shell misalignment was observed in
this pass. The only visual defect found was the narrow-width recovery-panel
message measure, which is remediated and verified above.
