# Codex dashboard handoff

Starting implementation: `3aeec7e40685c7808fb74c753b22b501de2dd231`. Common baseline: `afb7fb82b80f672dcd2c9e3913590a825cba76e7`. Final UI code: `53556bd18c86ee90a84a22e9f817a8befd227961`. This handoff and its browser captures follow the UI code commit on the same branch.

## Changes

- Home (`business-home.tsx`, `business-home.css`, `owner-performance.tsx`): appointments precede reporting, agenda context is expandable, object headings use Manrope, and retry and loading feedback distinguish the agenda from secondary insights. Home mutations invalidate the existing Calendar and Bookings query prefix.
- Calendar (`dashboard-fixes.css`): mobile clearance for the fixed dock. Period loading, masking and partial-result rules are inherited unchanged.
- Services (`dashboard.services.tsx`): group identity, price and duration, and visibility controls before advanced scheduling.
- Recovery (`dashboard.recovery.tsx`): retain the loading state while its authorized queue request is pending.
- The other Core routes retain their existing flows. No server functions, tests, scopes belonging to other agents, migrations or production configuration were changed.

## Evidence

- PASS: `bun run build:staging` on the UI code in the isolated server worktree. Bundled staging client configuration and Nitro SSR checks passed.
- Existing unit command: `bun x vitest run tests/unit/{workspace-modules-alignment,workspace-calendar,calendar-range-contracts,dashboard-ui-fixes,dashboard-shell-containment-contract,prism-shell}.test.ts`. 139 passed, 1 failed. The failure is Muse's recorded F-1 Locations source-text assertion.
- F-1 rendered behavior PASS: populated Locations with a long unbroken address stayed within the row and page width at 1440×900, 1280×800, 1024×768, 390×844 and 375×812. The responsive directory reflows, rather than requiring a horizontal scroller. The staging owner created, deactivated, and removed the temporary QA location. Existing Services and Team desktop/mobile editors, search and navigation were opened in the browser.
- Scope guard BLOCKED: the integration branch's `SCOPE_DECLARATION=.scope/codex.json bun run check:scope` ignores the selection and reports the inherited root declaration. That exit status does not certify this UI scope. Muse's tooling on `origin/muse-on-backend` was read without merging it.

## Requests to Muse

1. Bring the selected-declaration guard to the integration branch through the authorized integration path. Acceptance: the command identifies `.scope/codex.json`, `type=ui` and the assignment's starting HEAD.
2. For F-1, verify the rendered directory geometry from the populated captures and replace the stale table-source assertion with a browser assertion covering long content. Require that the viewport, row, and keyboard-reachable editor remain usable at 375px and 390px as well as desktop.
3. Reproduce the staff staging login timeout on the isolated preview: use the existing staff fixture at `/auth` and observe navigation after submit. Expected: an authenticated staff workspace or an explicit, diagnosable failure. Once restored, verify own-customer masking and the Calendar detail journey independently.
4. Confirm a healthy populated owner agenda fixture can be reached in staging. On `/dashboard`, wait for all reads to settle and select a company-local day with known active bookings. Acceptance: the expected records render with authorized details and accurate counts. The default owner date returned a quiet agenda in this run.

## Remaining browser acceptance

Owner Home settled to a quiet agenda at desktop and 390px. A separate populated-date scan timed out at sign-in. The offline check paused the query and did not prove the unavailable state. The owner Calendar agenda was reachable at 1440px and 1280px. Staff sign-in and the complete lifecycle, customer and offer-token workflows remain unverified.

Follow-up on UI build `53556bd1`: aborting the preview server-function request during date navigation rendered one agenda-unavailable message and a retry button at 390×844. The browser also verified the Calendar agenda's final action was above the fixed dock at 390×844. Both screenshots are in `docs/evidence/codex-phase1/`.

## Core booking and availability frontend follow-up

Starting HEAD `7233089e693f3870ad9d7b5787147d13404e18cf`; UI implementation `199db29939024d43072dc5a1a3b01a86c6790a32`. Dashboard-only changes.

| Workflow | Existing backend authority and dashboard gate |
|---|---|
| Bookings → Reschedule booking | `bookings.edit`, pending/confirmed. A narrow booking metadata read uses existing Supabase owner/assigned-staff SELECT policies; no contact or customer-name columns are queried. `getAvailableSlots` supplies timestamps for the persisted company, service, staff and party size. `rescheduleBookingForOperator` independently checks permission, optimistic version, availability and operation ID. Events and multi-staff bookings are excluded from this picker. |
| Bookings → Waitlist | Owner with `bookings.view`. `getMyCompany` supplies the tenant and `listWaitlist` reads under authenticated tenant RLS. Display projection excludes phone, email, and offer token. A recorded offer and expiry do not establish delivery. |
| Team → Manage staff availability | Route requires `staff.manage`; existing owner/staff-in-company checks in `listStaffAvailabilityForOwner`, `upsertStaffAvailabilityForOwner`, `deleteStaffAvailabilityForOwner`, `listStaffOverrides`, `upsertStaffOverride`, `deleteStaffOverride`, `listStaffTimeOff`, `upsertStaffTimeOff` and `deleteStaffTimeOff` remain authoritative. Existing linked-staff self-service is independent. |
| Workspace settings → Booking availability | Owner company resolved by the profile and the existing `list/upsert/deleteBusinessHours` and `list/create/deleteCompanyHolidays` functions. |

Staging build and Nitro verification passed. Existing `booking-lifecycle-contract`, `booking-lifecycle-transitions`, `confirm-release-waitlist`, `workspace-modules-alignment` and `calendar-range-contracts` unit suites returned 125 passed. Owner browser preview at 1440×900 and 390×844 returned real offered times, loaded the waitlist, rejected a reversed staff hours interval, and displayed workspace availability. A temporary future company holiday was created and removed in the fixture tenant. See [availability screenshots](../evidence/codex-phase1/availability/). No completed reschedule, staff-role browser journey, or successful weekly hours, override, time-off or business-hours save was verified in this pass.

Scope guard remains blocked for selected `dashboard-ui` checks. The integration script ignored `SCOPE_DECLARATION=.scope/codex.json` and evaluated the inherited root declaration. Its exit 0 is not evidence for a selected declaration.

Muse follow-up: On Bookings, a delegated operator may have `bookings.edit` while the raw-row policy correctly masks inputs for a booking assigned to another staff member. Multi-staff bookings also cannot use the current single-staff offered-slot path reliably. Provide operator-scoped offered slots using only booking ID and company-local date, with tenant and edit checks, all assigned staff, party size, and the booking exclusion used by reschedule admission. Acceptance: a permitted operator sees only supported offered timestamps, no customer PII, and a concurrently taken slot is rejected without a lifecycle write. Consider narrowing `listWaitlist` to its dashboard projection at the server because the existing function currently returns the full RLS-visible row, including the offer token.
