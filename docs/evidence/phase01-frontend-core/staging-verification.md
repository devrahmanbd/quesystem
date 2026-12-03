# QUE Phase 01 frontend staging verification

- Frontend commit `e82f6889643372a956a8c53e13acc9b7bd6923aa`
- Muse integration base `bdff7a36a34e0af4b9e6d94beca0388524edaa26`
- Q1 backend commit `e6fdd36d` with migration `20261203210000` present on staging
- Verified on 2026-12-04 in Asia/Dhaka.

- Customer account: an authenticated linked customer confirmed, moved to an actually offered slot in company time, and cancelled with a reason. Each status survived reload. Direct staging readback showed successive versions 2, 3, 4 with the same authenticated customer recorded as `customer_session` on each event. The read response contained no management token or customer email.
- Conflict: a separate real operator transition landed while the customer confirmation dialog was open. The stale action reported a conflict, refreshed the row to confirmed, and left the operator's one lifecycle event intact.
- Locations: owner list, create, edit, deactivate, activate, filter, stale-editor refusal and removal passed against staging. The browser test covered desktop to 375px. A staging staff account received the route's permission denial and no management action.
- Staff workspace: the scheduling regression passed at 1440px and 390px. After aborting the initial profile requests in the browser, Retry loaded the profile, queue and weekly availability from staging.
- Calendar: the six-view regression passed using real staging bookings.
- The existing browser regressions and new customer session spec passed. The Node 22 staging build, 96 focused unit tests, and frontend scope guard passed. The typecheck matched the base's 176 diagnostics.

The built frontend ran on loopback against real staging Auth and RPCs. The browser tests forwarded unchanged Server Functions to staging. QA bookings were cancelled and their audit history was retained.

## Customer account screenshots

- [Desktop booking history and actions](account-desktop.png)
- [Mobile offered-slot picker](account-reschedule-mobile.png)
- [Mobile cancellation after reload](account-mobile-cancelled.png)
