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
