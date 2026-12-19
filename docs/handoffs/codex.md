# Codex Owner Shell Implementation

**Current color decision.** The owner confirmed that the supplied Stitch screenshot governs the palette, including charcoal chrome. The Owner topbar, rail, drawer, search, and active row now use the export’s applied charcoal tokens. Earlier light-gray approval and observations below record historical revisions. The new palette has not been visually verified.


**Seeded desktop comparison.** The live Owner dashboard rendered 16 bookings at 1440 × 900. Compared with Stitch, its filter values displaced the labels, the service legend was at the bottom, and the horizontal bar guides were broken between columns. The candidate ships Owner-scoped Inter, compact accessible selects, the existing booking reports destination in the options menu, Metrics links to the three cards, a recent-refresh label, continuous bar gridlines, four ranked services and the trend endpoint dot. The CSV still includes all service totals. Menu actions use available links because the HTML does not specify menu contents. The live observation was of the deployed baseline. A rendered check of this PR revision remains pending.


**Workspace loading and per-page Stitch work.** The root branded splash and shared navigation cover were removed. The app styles and Owner dashboard styles are applied at first paint, trading deferred styling for a styled initial frame. Dashboard pending content now has a short threshold and no forced minimum duration. The Reports page follows the newer `que_reports/code.html` composition with scope controls, a real daily volume line, status and attendance alongside it, and three breakdown cards. The focused loading, dashboard and shell suites passed 42 checks. The production-mode local build of the preceding PR #95 commit started successfully, but the seeded password flow locked and requires email-code sign-in. A populated browser comparison of the revised candidate is still open.

The remaining newer exports map to Owner `/dashboard/{bookings,calendar,availability,customers,services,staff,locations,settings}`, Manager `/manager` and `/manager/{bookings,calendar,availability,customers,services,team}`, and Staff `/staff` and `/staff/{bookings,calendar,availability,customers,services,profile}`. Owner Team maps to `/dashboard/staff`. None of those page-level comparisons have been signed off by this change. The older Owner Home exports remain historical.

## Current handoff · Owner shell and dashboard correction

Branch `codex/owner-stitch-shell` starts from `55e13faa`. The PR head identifies the review revision. The owner subsequently authorized the dashboard correction in the same PR. The scope is Owner routes under `/dashboard`. PR #87 merged the earlier shell-only revision as `49b28dd0`. PR #89 merged the dashboard correction as `cf0eea1a`. PR #90 merged the sidebar correction. The next review compares the dashboard framing against the supplied full Stitch screenshot and the 1440 × 900 live view. The historical notes below remain evidence of earlier work. Their charcoal-shell and schedule-first Home directions are superseded for the Owner shell.

### Reference and design mapping

- [Shared Stitch desktop export](../design/stitch-que-dashboard-visual-refinement/que_shared_light_application_shell_desktop/code.html) and the matching export in the supplied `stitch_que_dashboard_visual_refinement-1` folder establish the 48 px full-width topbar, 244 px rail, leading Q mark and search, trailing controls, separate Home item, Daily work and Business groups, lower Settings utility, and rounded upper-left content frame.
- The user's approved light-gray direction takes precedence over the export's applied `#34363B`. The export's `shell-sidebar` value `#DFE3E8` anchors both chrome surfaces. The standalone approved light-gray screenshot was not located in the supplied folder, archives, or repository evidence reviewed. Gray companion values and exact search and account details require visual confirmation. The expanded sidebar is defined in the export and has no collapse control. Manrope follows the application convention requested for this phase.
- The [Manager export](../design/stitch-que-dashboard-visual-refinement/que_manager_dashboard/code.html) was inspected for shared shell geometry. [Earlier desktop shell evidence](../evidence/desktop-stitch-fidelity/task1-shell-compare-1440.png), [earlier mobile shell evidence](../evidence/core-dashboard-replacement/owner-shell-mobile.png), and `que_home_desktop` / `que_home_mobile` document historical variants. The latter two are schedule-first. There is no approved new Owner mobile or collapsed-rail screenshot among these assets.

### Implementation

| File | Review surface |
| --- | --- |
| `src/components/team-shell.tsx` | Owner-specific presentation on dashboard paths. The existing permission gate supplies the Stitch navigation order, search, quick-add link, and account controls. Recovery and Availability remain discoverable in search. The Owner account menu retains the existing persona switcher. |
| `src/components/workspace-sidebar-v2.tsx` | The existing rail and dialog render the Owner's Home, Daily work and Business structure and Settings label. Other roles continue using the existing presentation. |
| `src/components/workspace-navigation.css` | Owner chrome and portal styling, fixed 244 px rail geometry below the sticky header, content frame, and mobile rules. |
| `src/components/business-home.tsx` and `src/components/business-home.css` | White workspace heading and filter strip, refresh time and CSV controls, today/KPI and service chart, rolling appointments and available attention projections. |
| `src/components/workspace-command-palette.tsx` | Supplies the Owner search copy while keeping the existing palette and access logic. |
| `src/lib/reporting.functions.ts` | Adds a today-only service breakdown to the existing owner report and uses the existing primary-or-secondary assignment predicate for the staff filter. |
| `tests/unit/{home-architecture,beta-v1-residual-ui-fixes,execution-routes,owner-dashboard-canonical-path}.test.ts` | Updated existing source assertions for the still-separate schedule route, the range-based overview and the Owner shell stylesheet. |
| `.scope/codex-owner-stitch-shell.json` | Declares the combined frontend, existing assertion, and handoff change. |

### Full-screen Stitch comparison

The supplied screenshot shows the entire Owner desktop page. It governs card and header geometry, labels, and icon treatment. The Owner chrome remains light gray by explicit direction. In the live 1440 × 900 view, Settings sat below the last link rather than at the viewport bottom, the filter bar was too tall, the card headings were heavier, and the lower panels were shorter in the empty state. This follow-up pins the rail height and Settings footer, tightens the filter strip, adjusts card heights and title weight, and restores the reference information icons and KPI labels. It retains Manrope under the existing application typography direction. The live account was empty, and the follow-up was not deployed, so the populated chart layout, Metrics and dashboard-options controls, and an exact rendered match remain unverified.

### Sidebar correction

The 639 × 725 browser screenshot showed a near-white drawer with icons above labels and a three-column Business group. The Owner drawer and desktop rail now share purpose-built row markup and the eight SVG paths from the supplied Stitch aside. This removes the legacy drawer grid from the Owner menu. Both explicitly use `#DFE3E8`, 40 px rows, 16 px icons, 12 px icon gaps, 24 px group separation, and the Settings divider. The desktop rail uses a 244 px content offset and no collapse affordance. The existing browser regression checks the drawer color and row height, desktop rail width and color, and removal of collapse. These assertions have not been run locally.

### Initialization and responsive behavior

- The Owner rail stays expanded. The follow-up removed the Owner collapse control, cookie read/write, and width branch. Manager and Staff retain their existing preference behavior.
- The Owner shell frame reserves the same content offset during the role/permission read as after it resolves. Pending and denied states continue to withhold unverified destinations. Quick-add reserves its desktop space before authorization, the mobile menu control stays disabled until navigation is ready, and the fixed-width desktop account label can resolve without changing its footprint. The Owner rail width and content offset have no width animation.
- Below 1024 px, the fixed desktop rail is replaced by the existing keyboard-accessible navigation sheet and mobile dock. The mobile menu, search and account retain touch targets. On desktop viewports 520 px high or shorter, the rail moves with the document so its links remain reachable without a separate scroll surface. The compact Owner drawer uses the same one-column menu and light-gray surface as the desktop rail. Its modal opening and closing remain responsive adaptations of the desktop reference.

### Preview, proof, and review boundary

The Notifications bell is a disabled shell control introduced in this phase. There is no feed or synthetic counter. Existing account fallback text, access placeholders and development fixture content were already present. No booking or analytics fixtures were added. The browsing fixture reports unavailable data rather than inventing a populated dashboard.

- Today’s KPI and today’s service bars use the same company-local day. The trend defaults to seven days and retains 30 days as an explicit date-range choice. The two staff assignment forms share the existing booking assignment predicate. Export is a CSV of today’s service totals and the current daily trend. It does not include customer data.
- The existing authorized booking-range endpoint reads the company days intersecting the next four hours, including when that window crosses midnight. The dashboard shows pending/confirmed bookings within the actual four-hour interval, applies staff/location filters, and withholds incomplete results when the range reader reports truncation. The same scoped rows supply today’s pending-confirmation panel.
- Existing no-show recovery tasks opened today appear for the unfiltered workspace. The Recovery read exposes task kind and creation time but no staff/location association, so this panel does not claim filtered no-show totals. A scoped follow-up projection and an authorized projection of eligible waitlist-to-slot matches remain missing. Released slots are not shown as matches. The reference’s Metrics and dashboard-options behavior is unspecified, so there are no invented actions. Notifications still has no feed.
- No schema, migration, RPC, authentication, authorization, role-route, or booking mutation changes were made.

No local builds, tests, browser previews, Docker or deploy workflows were run for this phase. Neither the shell nor the populated charts have been visually approved. A populated authenticated workspace and approved complete screenshots are needed for an exact desktop/mobile and overlay comparison. Inspect the expanded desktop chrome at 1440 × 900, observe a cold access resolution, confirm the Owner rail remains expanded, verify keyboard navigation and mobile overflow, and compare the unresolved details against the original light-gray screenshot. Keep the PR unmerged pending Owner review. Do not deploy from this handoff.

---

## Historical Codex handoffs

# Codex dashboard handoff

## Phase 01 workflow implementation and staging acceptance

Dashboard runtime tip `a61f6deba71d7941c7fe3cede1256ec677cfadc4`. Staff/customer runtime and paired tests tip `282b51e5`, after synchronizing the existing branches by merge commit. Scope policy, baseline unit suite and TypeScript diagnostics were outside this workflow pass. No production change, main merge or deployment.

| Commit and runtime files | Actor, action and authoritative outcome |
|---|---|
| `5a73778e` · `decision-deck.tsx`, `business-home.tsx`, `staff-flow-view.tsx`, `dashboard.bookings.tsx`, `booking-queue.ts` | Booking drawers require the existing edit capability and successful writes invalidate history. Owner Chromium confirmed, completed and no-showed disposable bookings. History reopened with the new transitions and Calendar displayed both records. Persisted completed booking reached version 3 with two events. No-show reached version 2 with one event. Selected owner Home later matched an independent database count of all four records for that company day. |
| `9a11104e` · `u.$slug.booking.$token.tsx` | Linked customer confirmed, chose an authoritative offered slot, cancelled, and reloaded at 390px. Persisted status cancelled at version 4, time changed, and each version advance had its customer-token audit event. Visitor saw no record with an invalid token or a valid token under the wrong workspace URL. The backend token contract remains possession-based and does not take a slug. |
| `e7043152`, `282b51e5`, test `0b78cf0c` · `staff.tsx` | Assigned staff observed the completed/no-show results in their queue and saw no terminal mutation controls. Separate staff confirmation went pending → confirmed, version 1 → 2, with one event attributed to the actual staff account. Browser reload agreed with the row. Staff created, reloaded and removed their own time off. |
| `0c212ae4` · `availability-settings.tsx` | Owner added, edited, reloaded and removed assigned staff time off from a browser set to Honolulu. Persisted company-clock wall times displayed unchanged after reload. Shared schedule and offered-slot queries refresh after saves. |
| `150b535b` · `dashboard.services.tsx` | Owner created an active service, edited duration and price, deactivated then reactivated it, and removed the disposable service. The public visitor saw its visibility changes on reload. The catalogue now checks saved records and refreshes slot/booking data. |
| `5aeef2b7` · `dashboard.staff.tsx` | Owner created and edited a team profile, linked a disposable verified account, then unlinked and removed the profile. That separate staff actor saw the linked profile and edited title, and lost the profile on reload after unlink. Staging readback confirmed zero matching staff profile links and zero workspace memberships. |
| `d1a3bab8` · `dashboard.recovery.tsx` | Owner saw a real staged Recovery task and recorded Waitlist offer with expiry and no delivery claim. Waitlist response contained the six projected keys and omitted contact fields and token. Separate staff got Recovery denial and no owner Waitlist control. Disposable Recovery/Waitlist rows were removed afterward. |
| `a61f6deb` · `dashboard.onboarding.tsx` | Fresh owner completed workspace, service, provider, location and weekly availability, with reloads during setup. Public visitor reached an offered time from the configured provider. Staging readback confirmed the saved location, 35-minute / 2,900-cent service, provider and 09:00–17:00 rule. A separate disposable workspace with a real three-service subscription reached 3 and refused the fourth, with exactly 3 rows persisted. The temporary subscription was removed. |

An independent authenticated owner race on a disposable confirmed booking returned one success and one PT409. Replaying the winner did not create another event, and a stale retry returned PT409. A separate invalid owner transition received 22023. The linked customer, other-company owner and unauthenticated caller were refused a workspace transition with 42501. An assigned staff call to transition a terminal fixture got 22023, which is an invalid-state result for an actor with edit access. This is not evidence of denial for unassigned staff.

Reproducible specs under `tests/e2e/`: `operator-booking-lifecycle`, `customer-booking-lifecycle`, `staff-self-service`, `owner-availability`, `service-catalogue`, `recovery-waitlist-staging`, `team-access-staging` and `onboarding-resume`. Run each with `bunx playwright test tests/e2e/<spec>.spec.ts --project=chromium` and its declared disposable staging fixtures. Builds use `bun run build:staging` on isolated loopback servers. Unit command: `bunx vitest run tests/unit/{booking-lifecycle-transitions,booking-cancellation-contract,booking-queue,flow-view,bookings-privacy-boundary,recovery-workspace-contract,waitlist-projection,decision-deck-day-scope}.test.ts`. Final integrated staging build passed. The focused unit run passed 183/183. The final Chromium run passed four regressions: six Calendar views, customer portal hydration/reload, Locations containment and keyboard access, and staff access to their own schedule. Browser evidence and authoritative read logs are `/tmp/que-workflow-*` on the verification server. Do not publish protected test links or temporary actor credentials.

### Remaining acceptance and directed requests

- **Backend → Muse:** `listMyAssignedBookings` and `updateMyAssignedBookingStatus` still scope the self-service queue and update to primary `staff_id`. Calendar/workspace reads use Muse's existing complete assignee projection. Confirm the intended queue/update authority for a separately authenticated secondary assignee and verify it at the protected endpoint. There is no frontend fallback to a raw booking query.
- **Frontend ownership:** The anonymous public route `/u/:slug/book` emitted React #418 on direct entry in the staging preview. Clicking a server-rendered service before hydration could have no effect. Reload with a fresh visitor, record page errors, and click the service before and after the client settles. The onboarding regression passed through actual slot discovery after settling. The public route itself was outside this dashboard/companion change set.
- **Acceptance coverage still open:** per-mutation causal Recovery/Waitlist changes, full independent unassigned/secondary staff authorization, delegated-grant revocation, and operator reschedule/cancellation in this new full surface sequence. Prior operator reschedule and admission evidence remains in the historical handoff. Current onboarding verifies offered slots without submitting an additional booking.
- The Team/Onboarding staging fixture hard deletes returned server errors after readback. Verified removal of Team membership, disabled the disposable logins, and unpublished both onboarding tenants. No deletion bypass, policy change, or migration was made.

---

## Phase 01 scope, unit and TypeScript follow-up

Main remained `933a9cee09a342232c94de1c1b43c5614c08fc63`. Dashboard `27159a19510dd55c78188971570211da127ce023` is based on that commit. The companion merge `173fd225` declares the exact refreshed dashboard tip as its base. Its QA code tip is `460dc13ec6eadf6163a7fd16cbdbcc2b4979f0bf`. Both syncs use normal merge commits. The old integration branch was preserved. No PR, main merge or deployment.

### Codex → Muse · PENDING registry landing

Prepared `/tmp/que29-scope-proposal/muse-phase01-scope.patch` on the verification server. It contains only `scripts/scope-guard/scope.config.json` and its paired `tests/unit/scope-guard.test.ts`. The registration lists the actual 35 dashboard and 7 companion paths literally. The legacy lane remains unchanged. Dedicated lanes preserve the existing specific deny rules, omit the blanket test deny so the exact paired tests can match, and continue to default-deny unrelated tests and other paths. Negative controls cover cross-lane files, unrelated UI and tests, backend/server files, API, migrations, secrets, deploy configuration and another agent's files.

- **Preview PASS:** in detached copies with the proposed patch applied, `SCOPE_DECLARATION=.scope/codex.json bun run check:scope` accepted 35/35 and 7/7 with zero review/violations. `bunx vitest run tests/unit/scope-guard.test.ts` passed 42/42. Logs are in `/tmp/que29-scope-proposal/preview-{dashboard,companion}.log`.
- **Published policy BLOCKED:** the same commands on unmodified worktrees fail closed with unknown type. Muse owns registry policy. Requested action is to land the exact patch via the policy lane and publish its commit for Codex to synchronize. Dashboard declaration commit `27159a19` and the companion declaration merge `173fd225` contain the intended settings. Acceptance requires rerunning both guards after policy synchronization, using the authorized registry commit as part of the dashboard base and the refreshed dashboard base for the companion.

### Unit and browser evidence

Server runs used Bun 1.4.3, Node 22.23.3, the same lockfile, and the same installed dependencies. `bun run test` was executed serially on three clean checkouts after the parallel runs showed load-dependent property-test timeouts.

| Serial canonical run | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Main `933a9cee` | 3,920 | 5 | 9 |
| Dashboard `27159a19` | 3,924 | 8 | 9 |
| Companion `460dc13e` | 3,924 | 8 | 9 |

- `eaffd108`: `src/components/owner-performance.tsx` and `tests/unit/dashboard-ui-fixes.test.ts` distinguish unavailable status totals from a real zero. The owner Home reporting-state test and new markup regression now pass.
- `460dc13e`: `src/routes/u.$slug.account.tsx` and `tests/e2e/customer-portal-hydration.spec.ts` use one look-ahead row for pagination with the original display-only projection. The candidate-only customer privacy assertion now passes along with all 26 tests in `bunx vitest run tests/unit/bookings-privacy-boundary.test.ts`. The rebuilt staging app passed the Chromium retry, pagination and reload journey.
- Three remaining candidate-only assertions are obsolete pins. Calendar reads the range response timezone before falling back to the company timezone, retains the 13px service label, and passed all six views in staging Chromium and the 24-hour formatter tests. Bookings' formatter was executed in Honolulu: the fallback rendered `Nov 20, 23:07` in UTC and the same instant rendered `Nov 21, 05:07` in Dhaka. The pin still expects viewer-local fallback. Owner Home computed 30px/700 H1 and 18px H2 in the 1440px browser per the workspace contract. Its historical pin expects 46px and 23px. These test paths are outside the approved candidate allowlists and their assertions remain visible.
- Five failures are shared by full identity in the final serial runs: Builder Keyboard Accessibility's pointer-free traversal, dashboard UI fixes' public booking accent, and icon adapter's known-glyph, animated check and QueIconTrigger SSR cases. The earlier baseline-only localDate property failure and additional parallel property test timeouts did not recur serially. See `/tmp/que29-serial-unit-{main,dashboard,companion}.log` and `/tmp/que29-unit-comparison.log` for complete identities and errors.
- `ae491481`: `src/components/team-shell.tsx` and `src/components/workspace-sidebar-v2.tsx` use the existing dialog ID as the focus target. `bunx vitest run tests/unit/interaction-contract.test.ts` passed 50/50. A real owner session at 390px verified keyboard opening, focus containment and Escape restoring focus. The four dev-only sidebar fixture tests could not establish their fixture in the staging build. Both staging builds passed.

### TypeScript

`bunx tsc --noEmit` exited 2 on all three clean checkouts. Main had 178 diagnostics. Dashboard and companion each had 177 shared diagnostics and zero introduced. The fixed diagnostic is the `TS2322` dialog ref mismatch in `workspace-sidebar-v2.tsx`. Comparison preserves path, code, message and multiline type context, normalizes checkout paths and accounts for the approved icon union expanding at two already-failing callers with the same rejected value and type error. See complete `/tmp/que29-scope-final-tsc-{main,dashboard,companion}.log` and the comparison at `/tmp/que29-types-comparison.log`.

---

## Issue #29 implementation follow-up

Current main reference `933a9cee09a342232c94de1c1b43c5614c08fc63`. Existing branches advanced by normal pushes. Dashboard runtime is `c54e6e79d55125f27146fccda83f03375c02ef85` with paired regression updated at `59ae6f6ba478b2f753bb8f5314b44cc13eaa352b`. Staff/customer runtime is `8c4921ede67e27802db05af4637e0448eab5ab09`, which includes customer history commit `5c506466725f2e159ee6f324c212d63fdd4472f9`. The companion declaration still uses its actual parent cut `5605826f`. The old integration branch stayed at `a9bab825`. No backend, migration or release changes.

| Inventory rows updated | Implemented behavior and fresh evidence |
|---|---|
| Owner Home, Staff Home, Calendar, Bookings, lifecycle, guarded rescheduling, Recovery and Waitlist | `375e206b` and `c54e6e79` refresh affected workspace queries after a server-confirmed write. Both Home drawers use that shared path. No new write or privileged read. PASS: `bunx vitest run tests/unit/{flow-view,booking-queue,workspace-calendar,bookings-masking,waitlist-projection}.test.ts`, 128/128. PASS: Calendar six-view Chromium after Bookings refresh change. The new cache regression checks operational queries and leaves permissions untouched. Actual lifecycle write/readback across all affected surfaces remains acceptance work. |
| Customers and self-service | Tenant portal history uses stable 20-row pages and the existing linked-account read. A history failure leaves account controls available and offers independent retry. PASS: linked staging session, failed-read retry and live reload, plus a bounded 21-row transport fixture for forward/back pagination. Native 2× captures at `/tmp/que29-portal-release/results/`. A populated unrelated-account denial was not repeated in this run. |
| Staff Home, Team, staff availability and Scheduling | The signed-in staff path from Home reached the self-service queue, weekly hours and time off at 1440×900 and 390×844. Staff queue renders appointments in company time, loads older returned rows on demand, discloses the service cap and isolates query failures. PASS: `staff-self-service.spec.ts` with a real displayed fixture appointment and browser timezone different from the company timezone. Native 2× captures at `/tmp/que29-staff-queue/results/`. Availability mutations were not repeated. |
| Locations and onboarding | PASS: `locations-containment.spec.ts` staging owner create/remove, long content containment at five widths and keyboard access at 375px. Fresh onboarding was not run. |
| Services, Team, Core operations and customer entitlement | The existing role test now uses the shared sign-in flow and asserts positive surfaces before checking restricted navigation. Earlier run 3/3. Final Home build run owner and staff passed, customer timed out during staging sign-in before reaching the account. The dedicated customer portal run passed on the companion. Navigation checks do not certify service admission, financial readbacks or direct authorization. |

Canonical `bun run test` on dashboard `59ae6f6b`: 3,922 passed, 9 failed, 9 skipped. Same server dependencies on untouched `main@933a9cee`: 3,919 passed, 6 failed, 9 skipped. Five failures overlapped. The dashboard-only failures pin an old Calendar formatter variable name, the pre-UTC-fallback booking formatter, and two historical Home typography/reporting expectations. They remain visible in `/tmp/que29-final-dashboard-canonical.log`. The baseline-only property test failure is in `/tmp/que29-current-main-canonical.log`.

Both isolated `bun run build:staging` builds passed client configuration and Nitro SSR verification. Companion `bunx tsc --noEmit` remains red (178 diagnostics, none attributed to this round's changed paths). Browser artifacts and exact stderr are under `/tmp/que29-*` on the verification server.

### Directed handoff · Codex → Muse and scope owner · PENDING

Provision two exact types in the scope registry for the approved issue #29 split. Keep existing backend prohibitions and the original `dashboard-ui` policy intact. The dashboard guard has 35 changed paths, 22 in scope and 13 denied. The companion guard rejects the unregistered type.

- Dashboard lane `phase01-dashboard-ui`: scope the existing landed dashboard path set and add exactly `src/components/availability-settings.tsx`, `src/components/booking-waitlist.tsx`, `src/components/operator-reschedule.tsx`, `src/lib/booking-queue.ts`, `src/lib/decision-deck.ts`, `src/lib/workspace-calendar.ts`, `tests/e2e/calendar-views.spec.ts`, `tests/e2e/role-dashboards.spec.ts`, `tests/unit/booking-queue.test.ts`, `tests/unit/dashboard-ui-fixes.test.ts`, `tests/unit/decision-deck-day-scope.test.ts`, `tests/unit/flow-view.test.ts` and `tests/unit/workspace-calendar.test.ts`. Regression exceptions should match those paths only.
- Companion lane `phase01-staff-customer-ui`: allow exactly `src/routes/_authenticated/staff.tsx`, `src/routes/u.$slug.account.tsx`, `src/routes/u.$slug.booking.$token.tsx`, `tests/e2e/customer-portal-hydration.spec.ts`, `tests/e2e/staff-self-service.spec.ts`, `.scope/codex.json` and `docs/handoffs/codex.md`.
- Acceptance: both selected declarations pass against their true lane base, with unrelated backend, tests, migrations, CI and agent files continuing to fail closed. Register policy through the authorized owner. This request carries no merge or deployment authorization.
- Confirm secondary-assignee scope for the existing `listMyAssignedBookings` self-service contract. Its current query is primary-staff scoped. Preserve D7 and actor authority if product policy calls for a secondary-assignee queue. There is no frontend fallback to a broader read.

The issue progress comments could not be posted from the available GitHub session. The implementation and evidence are recorded here.

---

## Phase 01 Core frontend component inventory · issue #29

The review stack starts at `adc4e33b74fb524a5424ddd6680cceab72f498b7`, the fetched successor to the issue's `c5dbaa23` baseline. The subsequent main update at `933a9cee` changes Muse's handoff only. The historical port branch stays at `a9bab8259a160ed1263252c96ec3e5733ebde4b9`. The dashboard lane ends at `5605826f0bf012077720f46f99f28f472ba1ba43`; the companion UI and tests end at `1176f267b95ba4c6a86cb042d5945af48465ef01`. The companion lane stacks on the dashboard lane. No backend changes, migrations or prior screenshots were carried forward.

Evidence below distinguishes checks on the current staging-config build from inherited evidence. [Earlier dashboard and actor evidence](https://github.com/devrahmanbd/quesystem/blob/578ab8cd/docs/handoffs/codex.md) and the historical notes below are useful for reruns. A PARTIAL rating identifies the first unresolved acceptance gap.

| Workflow | Entry and actor | Existing contract and frontend behavior | Status and next acceptance check |
|---|---|---|---|
| Owner Home | `/dashboard`, owner Business Home | Decision Deck, `getTodaySchedule`, owner-only `getHomeReporting`. Agenda and operational attention precede performance. Reporting and schedule degrade separately. | PARTIAL. Current owner navigation opened Home at 1440 and 390. Rerun populated agenda/count parity and reporting refusal/degraded states in the final fixture. |
| Staff Home | `/dashboard`, staff Flow View, with My profile and availability | Staff schedule and masked operational feed. New link reaches `/staff`; server permissions still determine data visibility. | PARTIAL. Current staff browser reached My time off at 1440 and 390. Rerun own/other staff booking contrast and direct server denial with separate actors. |
| Calendar | Workspace Calendar, owner and staff | `listBookingsInRange` supports Month, Week, 3-day, Day, Team Timeline and Agenda. Local date, truncation and masked customer fields come from existing contracts. Shared bookings use returned assignee IDs; an unoccupied lane segment conveys no availability claim. | PARTIAL. Current six-view Playwright regression passed on seeded bookings with different browser/company timezones. Rerun staff view masking and viewport coverage with a shared booking. |
| Bookings | `/dashboard/bookings`, owner/staff per permissions | Paginated list, filtering/search, detail drawers and protected offered-slot picker. Consumes returned party size, assignees, masked identities and list completeness. | PARTIAL. Earlier operator rescheduling evidence inherited. Rerun more-than-100 records, mobile details and actor-based masking on the current stack. |
| Booking creation | Public tenant booking flow; owner publishes link, customer books | Existing availability discovery and booking admission. Workspace keeps the public booking journey. Manual internal creation remains parked pending owner decision. | PARTIAL. Earlier admission evidence inherited. Rerun a new booking through Calendar and list readback on the current build. |
| Lifecycle | Booking detail, owner or delegated staff; separate token self-service | Versioned server transitions, reasoned cancellation, protected offered-slot reads and final reschedule mutation. Server owns conflict decisions. | PARTIAL. Prior operator and token writes inherited. Rerun authorized and denied delegated transitions, stale and competing writes, and event/readback consistency. |
| Availability and scheduling | Team availability, workspace settings, `/staff` | Existing weekly availability, overrides, time-off, business hours and holiday operations. Staff self-service uses existing own time-off functions. | PARTIAL. Staff route reachable at both sizes; earlier owner and staff writes inherited. Rerun save/reload/delete and denied staff writes on current staging. |
| Services | `/dashboard/services`, owner editor, staff read-only as authorized | Existing catalogue and service CRUD including booking parameters and questions. Server applies quota and admission. | PARTIAL. Owner opened current route on both widths. Inherited subscription quota evidence; rerun plan cap, write/readback and real booking admission. |
| Customers and self-service | Workspace Customers and `/u/$slug/account`, workspace member or matching customer | Booking-derived directory, scoped appointment context and account binding/unbinding. Customer token rescheduling uses a protected picker. | PARTIAL. Current signed-in portal hydration/reload regression passed and captured 1440/390. Rerun populated linked visit history, binding/unbinding and unrelated customer denial independently. |
| Team and staffing | `/dashboard/staff`, owner manages, staff access via authorization | Existing team profile CRUD, account linking and delegated capability interfaces. Team explains weekly scheduling prerequisites. | PARTIAL. Owner opened route on both widths; prior CRUD evidence inherited. Current actor-based account-link and delegated grant readbacks remain. |
| Locations and onboarding | `/dashboard/locations` and existing onboarding, owner | Existing location CRUD and setup flow. Locations are business directory entries, with no scheduling assignment. | PARTIAL. Current navigation reached Locations at both widths. Rerun CRUD and first-time onboarding through a bookable service with actual fixtures. |
| Recovery queue | `/dashboard/recovery`, authorized workspace operator | Existing released-capacity and cancellation reads presented for manual review. Mutating recovery actions are deferred until supported. | PARTIAL. Current populated released-slot and read-only browser journey pending. |
| Waitlist | Waitlist in Bookings, authorized actor | `listWaitlist` uses landed six-field projection. Shows recorded offer and expiry without claiming delivery. | PARTIAL. Source and focused projection test checked. Rerun owner/staff HTTP projection and real browser journey before release. |
| Core operations and financial records | Workspace Profile; Subscription, Coupons, Wallet and payout records via permission registry | Existing links and financial record surfaces. Payment collection, settlement-derived revenue, deposits/card-on-file and unsupported actions remain parked. | PARTIAL. Owner links verified at both widths. Rerun permission denial and seeded record readback. |

### Current verification and release gate

- PASS: isolated staging-config build and Nitro SSR. PASS: current Chromium six-view Calendar and signed-in customer portal regressions, 2/2. Customer portal screenshots were captured as PNG in the server run under `/tmp/que29-final-browser/results/`. Owner navigation and the staff contextual availability entry were checked separately at 1440 and 390. Historical evidence does not substitute for the remaining actor journeys above.
- FAIL: canonical unit run on the port before the final one-link Staff Home change, 3,921 passed, 9 failed, 9 skipped. Failing suites were Builder keyboard accessibility, icon adapter, dashboard UI fixes, computed design contract, display follow-up and Home architecture. The focused run had 136 passed and one failed static public accent assertion. FAIL: `tsc --noEmit` reported repository-wide diagnostics, including a sidebar Sheet ref mismatch also present in the baseline source. Baseline test results were not established, so the failing checks are not certified as pre-existing.
- BLOCKED: selected `dashboard-ui` guard reports 11 violations. The required runtime exceptions are the availability settings, booking waitlist and operator reschedule components plus the booking queue, decision deck and Calendar presentation helpers. The paired regression paths are Calendar E2E plus the booking queue, dashboard UI fixes, decision-deck day scope and workspace Calendar unit files. Approve a narrow dashboard lane for those six runtime and five regression paths, or supply an approved split that keeps the paired behavior checks.
- BLOCKED: the companion's selected declaration fails closed because `phase01-staff-customer-ui` is unregistered. Scope-owner action is to approve and register the exact companion lane for the staff route, tenant account route, protected token booking route, paired customer hydration E2E and Codex handoff/declaration. The registry and guard are unchanged. PRs and integration are gated on passing the exact selected declarations.

---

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

Staging build and Nitro verification passed. Existing `booking-lifecycle-contract`, `booking-lifecycle-transitions`, `confirm-release-waitlist`, `workspace-modules-alignment` and `calendar-range-contracts` unit suites returned 125 passed. Owner browser preview at 1440×900 and 390×844 returned real offered times, loaded the waitlist, rejected a reversed staff hours interval, and displayed workspace availability. A temporary future company holiday was created and removed in the fixture tenant. See [availability screenshots](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/availability/). No completed reschedule, staff-role browser journey, or successful weekly hours, override, time-off or business-hours save was verified in this pass.

Scope guard remains blocked for selected `dashboard-ui` checks. The integration script ignored `SCOPE_DECLARATION=.scope/codex.json` and evaluated the inherited root declaration. Its exit 0 is not evidence for a selected declaration.

Muse follow-up: On Bookings, a delegated operator may have `bookings.edit` while the raw-row policy correctly masks inputs for a booking assigned to another staff member. Multi-staff bookings also cannot use the current single-staff offered-slot path reliably. Provide operator-scoped offered slots using only booking ID and company-local date, with tenant and edit checks, all assigned staff, party size, and the booking exclusion used by reschedule admission. Acceptance: a permitted operator sees only supported offered timestamps, no customer PII, and a concurrently taken slot is rejected without a lifecycle write. Consider narrowing `listWaitlist` to its dashboard projection at the server because the existing function currently returns the full RLS-visible row, including the offer token.

## 2026-11-28 staging verification

Starting HEAD `0e062fd75e984d448f6137384228f4f099933a0f`. UI safety change `b1fe02ed9806b2aa97bd1f5e597425a87bac2df9` removes the Waitlist mount and import from `src/routes/_authenticated/dashboard.bookings.tsx`. This evidence and handoff follow that code commit. Reviewed Muse's remote handoff at `e7bcbe6e82b4d3241a730113c1bd410f5d2f467e`.

- **Waitlist withheld.** Owner and staff Bookings rendered without the Waitlist entry at 390×844. Muse's explicit projection is in `5dc42124` on `muse-on-backend`; integration still uses a wildcard projection. No backend source was edited. Re-enable after the safe projection is integrated and verify the read response excludes the bearer token.
- **Owner mutation PASS.** Weekly availability at 1440×900, time off, holidays and date-specific staff overrides at 390×844 all saved, survived a reload and were removed. Weekly hours added a previously unused weekday and required no overwrite. The time-off check used a Pacific/Honolulu browser; the screen presented device-local times as designed. Fixtures were temporary and belonged to the staging fixture tenant. See [write and readback screenshots](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/availability-verification/).
- **Staff access observed at 390×844.** Owner and staff signed in separately. Both saw Bookings with zero viewport overflow. The staff booking list rendered six generic masked details controls; the owner list rendered none. Direct staff visits to `/dashboard/staff-overrides` and `/dashboard/profile` did not expose the owner availability editors. Owner visits exposed them. Staff mutation denials and positive own-customer identification were not independently exercised.
- **Rescheduling BLOCKED.** A read-only staging catalog query showed `public.reschedule_booking_for_operator` absent. Successful reschedule, stale expected version and competing occupancy remain untested end to end. The picker remains single-staff and non-event only, with existing read-policy prerequisites. Delegated operators without those inputs are still unsupported.
- **Business-hours writes BLOCKED.** A read-only staging catalog query showed `public.company_business_hours` absent. The owner settings route renders, but Add entry is unavailable for that failed query. Muse follow-up: after authorized staging provisioning, reproduce the owner mutation and reload steps for this section and run the three operator reschedule cases against disposable fixture bookings. Existing migration references are `20261125040000_availability_authority_restore.sql` and `20261125052000_booking_lifecycle_transitions.sql`.
- **Checks.** `bun run build:staging` passed including Nitro SSR, and the existing `booking-lifecycle-contract`, `booking-lifecycle-transitions`, `confirm-release-waitlist`, `calendar-range-contracts` and `workspace-modules-alignment` suites passed 125/125. The selected `dashboard-ui` guard remains blocked because integration does not yet contain Muse's selector or type; `.scope/codex.json` was left untouched. No staging migration, merge or deployment was performed.

## Phase 01 completion audit

Audit baseline: `ebcc8284dd6231ccc9772c1ae0c6d09e393995a0`. Authority: PRODUCT-PHASES, MVP, product crosswalk and AGENTS. Reviewed route tree, UI callers, capability registry, booking privacy/lifecycle and availability migrations, existing suites and both handoffs. These classifications concern the whole workflow in the target environment. Source and test evidence are distinguished from live writes.

| Area and status | Source and authority | Evidence, gap and next acceptance |
|---|---|---|
| 1. Owner Home — PARTIAL | `dashboard.index` → BusinessHome → `getOwnerDecisionDeck`, `getTodaySchedule`, owner-only `getHomeReporting`; existing capability gates and D7 masking | Quiet and failed-request browser evidence. Find a populated fixture day and reconcile active agenda rows, status totals, and attention against the same tenant's server reads. |
| 2. Staff Home — VERIFICATION-BLOCKED | `dashboard.index` staff surface → `getStaffFlowView`; linked staff identity, own customer scope | Staff could open Bookings and saw masked records. Staff Home's own-work projection still needs independent populated browser evidence. |
| 3. Calendar — PARTIAL | `dashboard.calendar` / WorkspaceCalendar → `listBookingsInRange`; `calendar.view`, queue grant, tenant scope and D7 | Existing Month/Week/Day range and truncation tests, owner navigation and mobile dock evidence. Add three-day, booking-only Team Timeline and standalone Agenda using the same range query, then show picked date, details, and partial handling. Working/available windows for a multi-day timeline require a separate authoritative schedule capability; blank timeline space is not availability. |
| 4. Bookings and detail — PARTIAL | `dashboard.bookings`, AppointmentDetailDrawer → `listMyBookings`, `getBookingHistory`; queue grant, history permission and masked names | Owner/staff browser list observed, six masked staff controls. Verify detail/history by actor and reconcile list cap for a fixture exceeding 100. |
| 5. Booking creation — PARTIAL | `u.$slug.book` → `getBookingConfig`, `getAvailableSlots`, `createPublicBooking`; authoritative availability and serialized public admission | Public entry and admission proofs exist. Verify a real end-to-end booking through workspace visibility. An independent operator-create command is not established. |
| 6. Lifecycle/cancellation — BACKEND-BLOCKED | Bookings drawer → `transitionBookingForOperator`, `cancelBookingForAuthorizedOperator`; versioned permission-checked lifecycle RPCs and audited cancellation | Existing contract suites pass. Finish live success, stale, denied and recovery formation against an approved migrated fixture. |
| 7. Rescheduling — BACKEND-BLOCKED | OperatorReschedule → legacy `getAvailableSlots` plus `rescheduleBookingForOperator`; mutation needs `bookings.edit`, version and operation ID | Legacy picker returned slots but does not establish owner-approved self-exclusion. Staging RPC absent. Require booking-scoped discovery and matching admission for assigned staff sets, then verify success/stale/taken and audit. |
| 8. Recovery queue — PARTIAL | `dashboard.recovery` → `getRecoveryQueue`; owner-governed read; cancellation and release commands are separate | Current read-only queue is intentional. No approved manual transition on queue items established. Verify real released slot and its underlying booking; add commands only after matrix defines authority and state transitions. |
| 9. Waitlist — BACKEND-BLOCKED | Disabled Bookings disclosure → `getMyCompany` / `listWaitlist`; owner UI gate, tenant RLS | PR #26 is unmerged. After integration verify exactly six fields, scrub token and contact details, separate owner/staff browser checks, and verify offer expiry semantics without claiming delivery. |
| 10. Customers/self-service — PARTIAL | `dashboard.customers` → `listWorkspaceCustomers`; `account.bookings` → customer-owned booking read; public management-token path | Booking-derived directory and ownership contracts present. Verify owner, assigned and other-staff views, account binding, and token action isolation with seeded accounts. No CRM expansion. |
| 11. Services — PARTIAL | `dashboard.services` → `listMyServices`, `upsertMyService`, `deleteMyService`; existing service permissions and company scope | Directory and forms inspected in browser. Verify saved pricing, scheduling, staff assignment and booking-question round trip into authoritative discovery. |
| 12. Team/access — PARTIAL | `dashboard.staff` → `listMyStaff`, `upsertMyStaff`, `deleteMyStaff`, `linkStaffByEmail`; scope at server and linked staff identity | Responsive editors observed. Verify isolated profile create/edit/delete, linkage and separate delegated grant boundary. |
| 13. Staff availability — IMPLEMENTED | `dashboard.staff-overrides`, AvailabilitySettings, `staff` self-service; owner staff-in-company checks and separate linked-staff self scope | Owner staging writes and reload confirmed for hours, overrides and time off; staff owner editor hidden. Dedicated staff self-edit and direct mutation-denial coverage remains. |
| 14. Business hours/holidays — BACKEND-BLOCKED | `dashboard.profile` → owner-scoped `list/upsert/deleteBusinessHours`, `list/create/deleteCompanyHoliday` | Holiday staging write/read/delete passed. Business-hours relation missing; repeat same journey after authorized staging apply and verify staff denial at server boundary. |
| 15. Locations/onboarding — PARTIAL | `dashboard.locations` → `listLocations`, `upsertLocation`, `deleteLocation`; owner mutations and company scope; `dashboard.onboarding` setup route | Location write/remove and five-width containment proven. Verify setup-to-bookable staff/service journey. No location scheduling links in the current contract. |
| 16. Core business operations — PARTIAL | Capability-gated booking operations, owner reporting, profile and operational records; `getBookingOperationsSnapshot`, `getHomeReporting`, and the existing `dashboard.billing`, `dashboard.payments`, `dashboard.wallet`, `dashboard.coupons` routes | Reporting and operational surfaces exist; settlement unavailable remains honest. Prove owner actions and audit evidence with real operational data. CMS, messaging delivery, Agent, and unsupported payment capabilities remain OUT-OF-PHASE. |

### Muse contract matrix request and reconciliation

Muse: please add a **Backend → Frontend Contract Matrix** to your handoff covering each Core server function and RPC, missing commands, exact inputs/outputs, tenant and permission checks, PII projection, concurrency/idempotency, migrations, staging availability, proof and unsupported cases. Please include the operator slot read and commit behavior, recovery transition decisions, exact six-field Waitlist shape, and availability provisioning status.

Reviewed Muse handoff at `bf0ee0280041dafd8bb7cf0c47225ddd85d2870c`. No consolidated matrix found there. No claim of agreement against a matrix that has not yet been supplied. The current handoff's strict no-exclusion offered-set rule conflicts with the new owner decision for operator rescheduling. Required contract: booking ID plus company-local date, tenant and edit checks, derive service, party and every assigned staff server-side, exclude only the target booking in both discovery and admission, and return offered instants without customer PII. Final mutation must recheck other occupancy, expected version and operation ID atomically. Public admission's strict offered-set rule is distinct. Arithmetic fallback is unacceptable. Recovery remains read-only pending a command matrix. Business-hours table and operator mutation RPC were absent in the last staging catalog check.

PR #26 head `cc8fbc95a46a9e45e60a1eb312f9874fd7f6e2a8` reviewed: projection is `id, customer_name, service_id, status, offer_expires_at, party_size`; no token, phone or email. Still unmerged, runtime response and actor access untested on integration. PR #27 head `fd3499d4550a6fc24aaab3ff082cb194078b893d` ships selected-declaration tooling, allowlist and tests; still unmerged. Existing `.scope/codex.json` stays untouched until integration. Do not reuse Muse's old `ui` verdict or treat unrelated components as allowlisted without the complete diff check.

### Calendar implementation and staging evidence

UI commits `0b68ac1bf77e810f9772512a1a7817d9a96e97dd` and `bb7d6e03ae134f86aee6bb91184c94ad5ee0eedc` touch `src/components/workspace-calendar.tsx` and `src/styles/dashboard-fixes.css`. Three-day uses a stable consecutive range even when its selected day changes. Agenda is a standalone day view. Team Timeline is a company-local day view over the same booking rows, with keyboard-operable booking details and sticky staff headings. Booking placement reflects the local start and recorded service duration. This view cannot establish bookable capacity, display unbooked working windows, or fill non-booked lanes. No new request or calendar endpoint was introduced.

- **Calendar owner PASS:** At 1440×900 and 390×844, with browser zone Pacific/Honolulu, select a populated grid cell, switch with Enter to 3 days, select the last date and verify the first date stays fixed, advance the three-day range, return to a populated date, and switch to Agenda and Team Timeline. Open a timeline booking by keyboard and close with Escape. No document overflow or browser page errors in the tested journey. Partial/truncation and timezone edge cases remain unit/contract evidence rather than a seeded 500-row browser run.
- **Owner Home PASS for the fixture:** On November 21, 2026 company-local, the browser rendered three active appointments and three agenda rows. A staging owner-tenant count for confirmed and pending bookings returned three for that date. Staff Home rendered independently at 390×844 with no owner performance. Staff shift/queue data is own-scoped; the current staff Home deliberately also renders a company operational schedule via `getStaffTodaySchedule` with D7 masking for other staff's customers. A literal own-bookings-only schedule would change that product rule. Browser proof of populated own-versus-other records on staff Home remains outstanding.
- **Team CRUD PASS:** Create a temporary unlinked profile at 1440×900, update title at 390×844, reload and confirm the value, then delete. Verified zero remaining fixture profiles. Linking and delegated permissions were not proved by this run.
- **Customer directory PASS for fixture scope:** owner desktop rendered 35 records; staff mobile rendered 32 and only names present in the owner fixture directory. Both opened the detail with Enter and rendered its account-link field without overflow. This verifies directory and detail rendering, not a new customer account binding or self-service mutation.
- **Build PASS:** `bun run build:staging`, including client environment and Nitro checks. **Focused tests PASS, 125 tests:** `bunx vitest run tests/unit/{workspace-calendar,calendar-range-contracts,booking-lifecycle-contract,confirm-release-waitlist}.test.ts`. **Broader targeted result:** 149 passed, 1 failed, with `dashboard-ui-fixes` included. That test pins the old three-value TypeScript view union as source text. Muse follow-up: replace the pin with behavioral coverage for all six views. Test source was left untouched.
- **Blocked reconfirmed:** staging catalog counts were zero for the operator reschedule RPC and company business hours table. PR #26/27 remain unmerged, so Waitlist and the selected scope guard are blocked. Recovery remains read-only. The reschedule picker still uses the existing provisional single-staff path and is not accepted as the final operator contract. No additional staging migration, backend change or deployment occurred.

See [native 2× browser captures](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/completion/). Full viewport PNGs are 2880×1800 desktop and 780×1688 mobile, alongside control close-ups. Customer-identifying agenda controls were masked in the captures.

### Calendar behavioral regression and integration gates

From `45566a5ff240c3d13f914b57e9912a7380214158`, removed the obsolete three-view source assertion and replaced it with `tests/e2e/calendar-views.spec.ts`. The authenticated Playwright test runs in a browser timezone different from the fixture company's and uses actual November 2026 fixture bookings. It verifies Month selection, Week and three-day range stability, Day lanes, Timeline keyboard details and Escape, standalone Agenda timestamps, and a Month round trip. It passed against the isolated staging preview. The focused `dashboard-ui-fixes`, `workspace-calendar`, and `calendar-range-contracts` unit suites passed 69 tests.

Rescheduling remains gated: the branch has no `getRescheduleOfferedSlots`. The latest Muse handoff describes primary-staff offered discovery plus all-assignee checks at mutation, which does not prove picker/mutation parity. The frontend will change only after the corrected delegated-RLS and multi-staff contract is integrated. No direct-read replacement or provisional fallback was added. PR #26/27 remain unmerged, so Waitlist stays disabled and the selected `dashboard-ui` check has no pass. No new evidence for customer binding, delegated grants, or populated staff Home privacy.

### Remaining implementation pass

Start `851fd3278351bbc214dea29f1a2a1c57439d782b`; UI/test commit `df5660ba9f36af1c9282306531277e19792df799`. Staging-config isolated preview at loopback port 13925. No production change, backend merge, migration, deployment or Calendar change. Build passed with Nitro and staging client checks. Six focused unit suites passed 101 tests, including midnight company-day grouping and DST wall-time input cases.

| Checklist | Status | Evidence and remaining acceptance |
|---|---|---|
| 1. Booking workbench | IMPLEMENTED | Company-day grouping now matches the confirmed-today summary. Retry and a “more may exist” notice handle read errors and the 100-row boundary. Owner By day rendered in a 1440×900 Honolulu browser. Existing masked list does not project party size or the complete assigned staff set. Muse: extend that projection under the same privacy and tenant rules. No browser fixture tested the cap. |
| 2. Operator rescheduling replacement | BLOCKED BY BACKEND | PR #28 exists on the backend lane and is not integrated. Existing picker untouched. Require integrated delegated lookup and all-assignee parity plus the authorized staging apply before switching. |
| 3. Lifecycle and cancellation | IMPLEMENTED | Existing reason, permissions, server guards, and history retained. Conflict now refreshes queue/detail and closes a stale drawer or cancellation dialog. Focused contracts passed. Live fixture success, denial, stale and concurrent attempts remain untested this pass. |
| 4. Customer binding and self-service | IMPLEMENTED | Existing business login binds. Tenant portal explicitly links/unlinks using server functions and only lists appointments tied to its bound account; it no longer performs a browser email fallback. Existing aggregate-account verified-email contract remains separate. Seeded customer temporary Beam Co binding saved and reloaded at 1440×900, then unlinked and reloaded at 390×844; no Beam appointments or workspace directory exposed. The original Acme binding was preserved; it had no linked appointments for this actor, so positive populated-history isolation remains unverified. React hydration error #418 reproduced on portal entry even though the journey succeeded. |
| 5. Owner Home | STAGING-VERIFIED | Previous native captures proved three active agenda rows against the selected fixture day. This does not certify every attention item or reporting failure path. No Home change this pass. |
| 6. Staff Home privacy | IMPLEMENTED | Own customer name rendered on a known populated company date, independently matched to the seeded assigned booking. The other-assignee fixture had only cancelled entries, and the negative Home assertion did not complete. Prior Bookings masking is separate evidence. Still need another staff member’s active booking on Home and direct endpoint checks. |
| 7. Team and access | IMPLEMENTED | Team CRUD previously staging-verified. Linking and delegated allow/deny actors were not verified this pass. |
| 8. Staff availability self-service | IMPLEMENTED | Existing `listMyTimeOff`, `upsertMyTimeOff`, `deleteMyTimeOff` now power /staff without a caller-supplied staff ID. Staff created, edited, reloaded both values, and removed a fixture entry at 390×844 in the Honolulu browser. Persisted times matched the company input. Need desktop full-viewport evidence and direct cross-staff denial. |
| 9. Business hours and holidays | BLOCKED BY BACKEND | Holiday owner fixture previously passed. Business-hours schema is still awaiting authorized provisioning; staff mutation denial and edit/readback coverage are open. |
| 10. Services | NOT STARTED | Existing editor untouched. Remaining staging CRUD, plan cap, and discovery/admission journey were not run here. |
| 11. Locations and onboarding | IMPLEMENTED | Existing Location CRUD and containment have prior evidence. First-run onboarding through a usable booking page still needs its own seed and journey. |
| 12. Waitlist | BLOCKED BY BACKEND | PR #26 remains off this integration branch. Disclosure stays disabled. |
| 13. Recovery | IMPLEMENTED | Manual review only; no approved mutation contract enabled. |

Native 2× [control and readback captures](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/workbench/) are close-ups; no claim of full viewport acceptance for the new writes. No selected `dashboard-ui` guard pass because PR #27 is unmerged. Data mutations used only approved staging fixtures, and the temporary staff-time-off and customer binding records were removed.

### Portal hydration and remaining actor verification

Started from `8888a4cffc7a00b054ed3f858e727796c7e81a2d`. UI and regression commit `914d7e0c870c3c37b15f398a4b53f4234b2f6c16` changes only `src/routes/u.$slug.account.tsx` and `tests/e2e/customer-portal-hydration.spec.ts`. Reviewed Muse's latest available branch tip `a64f48eb`. PRs #26, #27, and #28 remain outside this branch. No merge, migrations, or deployment.

The hydration test failed before the change against the baseline isolated staging-config build (two React #418 errors on direct portal entry and reload). The route now SSR-renders the same loading shell that the browser starts with. Account and booking queries remain authenticated browser effects, and navigation between slugs remounts the portal. Company and account reads project only required fields. On port 13927 the portal regression and unchanged Calendar browser regression both passed. The staging build passed, and nine focused unit suites returned 154 passed. Screenshots use native 2× and redact identity inputs; full viewport portal captures and control close-ups are in [portal verification](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/portal-verification/).

| Checklist | Status | Actor, evidence, and remaining acceptance |
|---|---|---|
| 1. Booking workbench | IMPLEMENTED | `df5660ba`, Bookings route and queue helper, masked `listMyBookings`. Prior owner By day browser in Honolulu; party size and complete assignee projection need Muse. A 100+ populated fixture and actor-based stale/read retry remain outstanding. |
| 2. Rescheduling | BLOCKED BY BACKEND | Operator and token pickers were untouched. PR #28 security correction and rebase onto the active integration tip must precede wiring. No arbitrary finder, projection workaround, write, or staging claim. |
| 3. Lifecycle and cancellation | IMPLEMENTED | `df5660ba`, Bookings and AppointmentDetailDrawer, operator transition/cancellation and history contracts. Focused unit suites passed; delegated/assigned/unauthorized live transitions, stale and concurrency still open. |
| 4. Customer self-service | IMPLEMENTED | `914d7e0c`, tenant portal and Playwright. Seeded Acme customer in Honolulu passed direct entry at 1440×900 and reload at 390×844 without page errors or overflow. Existing `bindCustomerAccount` and `unbindCustomerAccount` success/readback and Beam fixture cleanup evidence remains from the prior pass. The seeded Acme account has zero linked rows and six email-matching rows; did not alter its existing account or booking links to manufacture a positive fixture. Need a dedicated populated linked fixture, unrelated-account denial, and unlink/readback from populated history. |
| 5. Owner Home | STAGING-VERIFIED | Previous owner fixture agenda matched three active rows on the chosen company day. No new Home change or certification of every attention/reporting failure. |
| 6. Staff Home privacy | IMPLEMENTED | Existing `getStaffTodaySchedule` and D7. Prior assigned customer was visible; Acme currently has only one linked staff identity and no qualifying active booking assigned to another staff member for this comparison. Need second real staff and active fixtures plus direct endpoint test. Did not count cancelled records. |
| 7. Team and access | IMPLEMENTED | Existing `linkStaffByEmail` and Team CRUD. Previous owner CRUD evidence remains; linked-account write and delegated grants not exercised in this pass. |
| 8. Staff availability | IMPLEMENTED | Existing self-scoped time-off server functions. Previous authenticated mobile create/edit/reload/delete remains valid; fresh staff Honolulu preview reproduced personal editor at both widths and owner editor absent. Direct cross-staff denial remains untested. |
| 9. Business hours and holidays | BLOCKED BY BACKEND | Owner Honolulu preview at both sizes showed genuine Business hours read error and no Add entry control. Staff direct profile visit did not render the owner editor. Existing owner holidays evidence retained. Business-hours schema and direct staff mutation-denial evidence remain outstanding. |
| 10. Services | IMPLEMENTED | Unchanged Services UI and `upsertMyService`/`listMyServices`/`deleteMyService`. Acme owner created an inactive service on desktop, activated and edited it on mobile, reloaded and confirmed price, duration, assignment and question, verified it appeared in anonymous public discovery, and removed it. No page errors during the owner run. Plan limits, availability effects and booking admission not verified. |
| 11. Locations and onboarding | IMPLEMENTED | Prior Location write/removal evidence; first-run onboarding through real admission remains open. No location scheduling link added. |
| 12. Waitlist | BLOCKED BY BACKEND | PR #26 not integrated; disclosure stays disabled. Exact six-field response and actor access not verified here. |
| 13. Recovery | IMPLEMENTED | Read-only manual review preserved. No mutation actions introduced. |

No selected `dashboard-ui` scope pass: PR #27 remains unmerged. Follow-up evidence still needed from approved staging fixture provisioning for the customer and staff active-booking cases, Bookings >100, and delegated actor grants.

### Remaining acceptance probe

Source and running staging-config preview: `52a884a39ea9ad540b392b2440933272d6e7064e`, isolated port 13927. No application changes, backend integration, migrations, or deployment. Both reschedule pickers are unchanged.

| Requested gate | Result |
|---|---|
| Populated customer history / unrelated denial | **STAGING-VERIFIED.** The existing seeded Acme customer binding was preserved. An added booking referenced that account and its verified email. The 390×844 Honolulu browser rendered exactly its one linked row without errors or overflow. Authenticated Data API returned that row and zero for the unrelated active booking. Beam Co owner got zero for the Acme row. |
| Staff Home and direct privacy denial | **BLOCKED BY BACKEND.** Added a second staff profile with a confirmed booking. Acme staff saw their own customer's identity, and the other booking/identity was excluded by the staff Home's own-lane endpoint and DOM. This is exclusion, not evidence of a visible masked block on Home. Their authenticated raw bookings table read returned the unrelated active record (one row by ID). Deployed SELECT policy still includes `bookings operator read with permission`; review and deploy the approved D7 policy before certifying direct access. No unauthorized customer names were fetched via the raw Data API. |
| Bookings >100 | **STAGING-VERIFIED.** Owner Acme fixture provided 103 QA rows plus existing records; exactly 100 rendered, with the cap notice visible at 1440×900 and 390×844. Honolulu browser, no page errors or overflow. |
| Delegated lifecycle | **IMPLEMENTED, partial evidence.** Scoped grant used the existing `bookings.edit` key on the Acme staff actor against a non-assigned fixture booking. PostgREST persisted pending → confirmed, version 1 → 2, and exactly one actor event. Customer and Beam Co owner calls received 42501. Separate concurrent authenticated-role DB sessions with that delegate’s claim submitted completed vs no-show at version 2: one success, one conflict, one actor audit event for version 2 → 3. A stale retry at version 2 was rejected by SQL. The PostgREST stale/race probe did not demonstrate a reliable conflict response and is not a pass. Browser mutation and history readback remain open. |
| Service plan limit / booking admission | **BLOCKED BY BACKEND** for plan limit: staging catalog has no `plans.max_services`, which the service quota reads. **STAGING-VERIFIED** for admission: anonymous Beam Co browser chose Strategy Session and a server-offered Nov 29 slot, submitted the real form, and the tenant-scoped database read confirmed exactly one persisted QA appointment. |
| Rescheduling | **BLOCKED BY BACKEND.** Customer and operator pickers, Waitlist and scope declaration unchanged. |

Five focused unit suites passed 53 tests. See [native 2× captures](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/acceptance-gaps/). Browser and RPC usage did not change original fixture bindings. Temporary delegated grants were deleted. Fixture deletion encountered immutable governed communication-intent events and restrictive booking foreign keys. No integrity trigger or policy was bypassed. All 105 test bookings were isolated to January 2001, cancelled, unassigned and detached from the customer account, with customer email cleared. The temporary staff profile was removed. Verified zero active, future, or account-linked test rows. These cancelled QA records remain in staging history until Muse provides an authorized fixture purge path.

### Main-based dashboard port and staging gates

Ported the frontend delta from `2e7899aaf907d0a40bbcd3e70459d13052d3b86e` to a separate branch based on production `main` at `4c390379adabd2155f87c099abceb41eff92176f`. Implementation commit `d4f2c3a16f83b1b0bda96b1d9e04c1a4295c4e43`. No backend functions, SQL, migrations, scope tooling, or root scope declaration were copied into the delta. No merge or deploy.

- **D7 direct access PASS:** Staging exposes `bookings owner raw read`, `bookings staff read` and customer-own rules. Real Acme staff read their assigned row through authenticated PostgREST and received zero rows for the unrelated active fixture. Customer own/unrelated and Beam owner cross-tenant reads also matched expectations.
- **Delegated lifecycle HTTP PASS:** Acme staff with temporary `bookings.edit` acted on a non-assigned row. Distinct operation IDs competing at the same version produced one success and one HTTP-domain `PT409`; stale retry returned `PT409`. Persisted status, one version increment, and exactly one new lifecycle event were confirmed. Customer and foreign tenant owner received 42501.
- **Service plan limit PASS:** Acme temporarily held a subscription backed by an existing three-service plan, with three existing services. Owner browser creation was refused, the plan-limit message displayed, and zero rejected fixture services persisted.
- **Waitlist integrated:** Owner Bookings displayed populated entries from the existing six-field `listWaitlist` on main. Unit projection checks passed; the observed runtime response omitted the token, email and phone fields. Staff mobile did not expose the dashboard disclosure. This is a UI observation, not evidence of owner-only RPC enforcement. Offer status remains worded as recorded.
- **Rescheduling integrated:** Operator sends only booking ID and company-local date to `getRescheduleOfferedSlots`; mutation keeps expected version and operation ID. Customer sends token and company-local date to `getRescheduleSlotsByToken`. Both offer reads and actual mutations passed with Acme QA fixture; one operator event and one customer-token event persisted. Both removed the generic availability path. No full delegated or multi-staff picker browser journey claimed.
- **Scope guard failed:** Ran `SCOPE_DECLARATION=.scope/codex.json bun run check:scope` on the complete port with type `dashboard-ui`. The inherited policy rejects carried evidence, tests, public/customer routes and some UI dependencies. No policy edit or verdict substitution. Scope owner review is required before merge.
- **Checks:** Staging build, 92 focused unit tests, Calendar six-view browser test and customer hydration browser regression all passed on the isolated preview (13933). Screenshots of quota, owner picker and customer picker are under [main-port evidence](https://github.com/devrahmanbd/quesystem/tree/578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca/docs/evidence/codex-phase1/main-port/). Owner picker 1440×900, token picker 390×844, native 2×.
- Removed the temporary subscription, services and delegated grant. Re-isolated the two reused QA bookings to cancelled historical fixture state; no active/future QA rows remain. The previously documented immutable audit retention remains.

### Reduced port against 48ddb143 — scope decision pending

Prepared from current `main` at `48ddb1434ba6d95a77ee7b2b9bbbfddb02b779b8` using the prior frontend port `578ab8cdce2f090a5e9d96cb3f6dbf6eac0d9eca`. No backend, migration, scope tool or root policy delta. Main's customer binding rate-limit fix is inherited.

| Original violations | Count | Disposition |
|---|---:|---|
| Copied screenshot artifacts under `docs/evidence/codex-phase1/` | 57 | Removed from the new diff. Historical evidence remains at the immutable previous branch commit and handoff links point there. |
| Comment in `src/routes/_authenticated/-dashboard.calendar-page.tsx` | 1 | Removed. The Calendar runtime uses the range endpoint independently of this comment. |
| Dashboard components and shared helpers | 6 | Retained. `src/components/{availability-settings,booking-waitlist,operator-reschedule}.tsx` and `src/lib/{booking-queue,decision-deck,workspace-calendar}.ts` are runtime dependencies or provide the timezone and grouping logic. |
| Dedicated staff and customer routes | 3 | Retained for review. `src/routes/_authenticated/staff.tsx`, `src/routes/u.$slug.account.tsx`, `src/routes/u.$slug.booking.$token.tsx` carry personal time off, the portal hydration fix, and the protected customer picker. |
| Regression tests | 6 | Retained for review. `tests/e2e/{calendar-views,customer-portal-hydration}.spec.ts` and `tests/unit/{booking-queue,dashboard-ui-fixes,decision-deck-day-scope,workspace-calendar}.test.ts` preserve the tested behavior and remove the obsolete source pin. |

The selected `dashboard-ui` check against `48ddb143` reports **21 in scope, 15 violations, exit 1**. No scope rule was changed. Two approval paths:

1. A narrow Phase 01 frontend approval covering the nine exact runtime paths above and explicit ownership of the six regression paths. The tests hit an explicit deny rule, so adding an allowlist entry alone under the existing policy would leave them rejected.
2. A coordinated split: dashboard runtime plus its exact supporting dependencies in the dashboard lane, with the staff/customer route trio and six tests in explicitly approved companion lanes. Preserve dependencies and pair the behavioral tests with their corresponding runtime changes.

Do not merge or deploy until the scope owner selects and approves a policy and the real guard passes. The previous review branch has not been rewritten.

---

## Phase 01 staging acceptance runner + Q1/Q2 backend qualification — Codex QA lane (2026-12-03)

**Branch:** `codex/phase01-qa-fixture-runner`, based on
`a3108593f35d6a4c5e3d9b6e66d77120e98234d8` (the tip of
`muse/phase01-core-completion` when the branch was cut; lineage
a79576ca → e7e69e78 → a3108593 verified against the remote; the muse
branch has since advanced with its own record commits, untouched here).
Scope declaration: `.scope/codex.json`, type `backend`, base = the SHA
above. Guard: `SCOPE_DECLARATION=.scope/codex.json bun run check:scope` —
OK (0 human review, 0 violations on the final diff). Unit suite on the
final tree: 3963 passed / 0 failed / 9 skipped (the +10 over the PR #30
integration baseline are the new Q1 contract tests). tsc: 176 error
sites = the baseline, none in the new files. The six Phase 01 specs are
byte-identical to the base branch; no product code changed except the
additive Q1 migration below.

### The acceptance runner — `bun run test:e2e:phase01`

One command provisions a fresh fixture run, executes the six Phase 01
browser acceptance specs serially (workers=1, retries=0), verifies the
persisted database outcomes, and exits non-zero if any required test is
skipped, failed, or not executed. Runbook: `scripts/qa/README.md`.

- `scripts/qa/phase01/env.ts` — fail-closed staging identity: env file
  (`/etc/que-staging.env`, override `QUE_STAGING_ENV_FILE`) must carry
  the Supabase keys; `SUPABASE_URL` must resolve to the staging stack
  only (server-local Kong 8011 or staging-supabase.qubickle.com);
  production hosts and the production stack's port are refused by
  construction; the service key must carry `service_role`; the project
  id must be the staging project name `que-staging` (the stack is
  self-hosted — its JWTs carry no `ref` claim, so a ref is enforced
  when present); the staging key must not equal the production key; a
  live probe must find the seeded tenants (acme-studio + beam-co) and
  a company population production does not have. No staging→production
  fallback anywhere.
- `scripts/qa/phase01/provision.ts` — unique run ID in every marker
  (`QA01 <runId> …`, notes `qa01:<runId>`); only valid starting states
  via the service-role data API + GoTrue admin API (the application
  executes every tested mutation; no lifecycle/audit history is ever
  seeded). Staff assignment exercises the complete model (primary
  `staff_id` = staff A plus `assigned_staff_ids` = {A, B}, B resolved
  as the other tenant-A staff member). The customer reschedule day is
  chosen through the product's own
  `reschedule_offered_slots_by_management_token` RPC. Every record is
  read back and validated before Playwright launches. The manifest
  carries IDs and markers only; the management token and disposable
  password exist solely in process memory and the Playwright child's
  environment. Idempotent per run ID; consumed runs are reported, not
  reused. Modes: default, `--dry-run`, `--verify-only`.
- `scripts/qa/phase01/verify.ts` — post-run DB verification: lifecycle
  end states; `operation_version` advanced exactly once per
  transition; `booking_lifecycle_events` sequences with actor kinds
  (`operator` / `customer_token`); token isolation against a
  same-tenant control; the rescheduled booking occupying an offered
  slot on the chosen day; the persisted assignment model; tenant
  scoping of recovery/waitlist rows; team link/unlink end state;
  time-off end state (residue scoped to the run's own window); foreign
  tenant (beam-co) counts + version sum unchanged vs its pre-run
  snapshot.
- `scripts/qa/phase01/run.ts` — identity → branch preview
  (build:staging of this branch on its own QA port, default 3222,
  `QUE_QA_PORT` override; build stamp keyed to HEAD; an existing
  listener is stopped only when its cwd is this worktree — the first
  attempt correctly refused port 3222 because another worktree's
  preview held it, so these runs used 3227) → provision → six serial
  spec invocations (per-spec Playwright artifact dirs) → strict result
  parsing (any skip/failure/non-execution fails the command) → DB
  verification → sanitized `result.json` + `report.md` per run under
  `tests/.artifacts/phase01/<runId>/`; `--publish-evidence` copies them
  plus the spec-captured screenshots to
  `docs/evidence/qa-phase01/<runId>/`. Chromium resolves from the
  revision pinned in `playwright-core/browsers.json`.

Cleanup position: governed and append-only records are never deleted
and no RLS, trigger, or constraint is bypassed; fixture history is
retained on staging, isolated by run tag. The one exception:
re-provisioning a run deletes and recreates that run's own disposable
auth account through the GoTrue admin API so its generated password is
current.

### Browser proof runs — the honest ledger

The shared staging host was under sustained load from parallel work
for the entire proof window (8 cores; load average 5–20, 59–63
sessions). Every non-green attempt failed in the previously documented
staging browser-flakiness classes — sign-in `waitForURL` stalls inside
the specs' own 30s budgets, page-render expects expiring under CPU
starvation, and an intermittent app error boundary ("Something broke —
Unauthorized: Invalid token", the auth middleware's own message) on a
repeated `/staff` load (accept2, accept4). No attempt failed on a
fixture defect or a product-behavior assertion; skipped required tests
were **0 in every attempt**. Run isolation was verified directly:
accept1's bookings remain at exactly the end states its own tests
produced, untouched by later runs under distinct markers.

| Run | Specs passed | DB checks | Notes |
|---|---|---|---|
| accept1 | 6/8 | 8/10 | staff-confirm + owner-availability 30s timeouts |
| accept2 | 7/8 | 9/10 | staff test 2 hit the "Invalid token" error boundary |
| accept3 | 3/8 | 8/10 | worst load window; sign-in stalls |
| accept4 | 5/8 | 8/10 | two sign-in stalls + the staff error boundary again |
| accept5 | 3/8 | 8/10 | load window persisted |
| accept6 | 5/8 | 8/10 | load-gated chain attempt |
| accept7 | 6/8 | 9/10 | staff 3/3 at load 11 |
| accept8 | 6/8 | 9/10 | operator transitions persisted; agenda render timed out |
| accept9 | 4/8 | 9/10 | load ~9–11 throughout |
| accept10 | 5/8 | **10/10** | DB fully green; browser failures were render/sign-in timing only |
| accept11 | 6/8 | **10/10** | DB fully green at load 13.5 |
| accept12 | 6/8 | 9/10 | at load 17 |
| accept13 | 6/8 | **10/10** | DB fully green |

**Verdict on the two-green proof: NOT achieved in this window, and
not claimed.** Thirteen full end-to-end attempts (two of them
load-gated chains) all failed exclusively on browser-step timing
under sustained host load; no attempt failed on provisioning, a
fixture defect, a product-behavior assertion, or an unchained
database check. Every one of the eight required tests and every one
of the ten database checks has been observed green — the DB suite in
full in accept10, accept11, and accept13 — but the brief's standard
(two complete runs, specs and DB green together) requires a healthier
host window than this one. The command stands ready: on a quiet host
`bun run test:e2e:phase01` twice is the whole remaining proof.
Per-run sanitized evidence is committed under
`docs/evidence/qa-phase01/accept*/`.

### Phase Q1 — customer account actions (backend only)

State found: session reads + bind/unbind existed
(`src/lib/customer.functions.ts`); every session MUTATION was missing —
all actions required the management token (the recorded open decision).
Implemented, in the established patterns:

- **Migration `20261203210000_customer_session_booking_actions.sql`**
  (numbered above the branch chain max 20261128170000) — **applied to
  STAGING ONLY; production-pending, flagged here and in the PR body.**
  Four SECURITY DEFINER RPCs mirroring the management-token contracts'
  policy exactly (state gates, confirm deadline, cancellation window +
  fee, reschedule cutoff, slot locks, authoritative evaluator, strict
  offered-slot admission with self-exclusion, plan quota, deadline
  recompute, F-H1 guard): `confirm_booking_for_session_customer`,
  `cancel_booking_for_session_customer`,
  `reschedule_booking_for_session_customer`,
  `reschedule_offered_slots_for_session_customer`. Deliberate
  differences: ownership derived server-side from `auth.uid()` through
  `customer_accounts` (unowned → 'Booking not found.', no oracle);
  `_expected_version` REQUIRED with PT409 conflicts and version-first
  ordering; events written with actor_kind `customer_session` (CHECK
  extended additively) and actor_id = the acting user; cancel
  restricted to pending/confirmed. Grants: authenticated + service_role
  only. No existing function, policy, or grant touched.
- Unit contract tests: `tests/unit/customer-session-booking-actions.test.ts`
  (10 tests, all passing in the suite above).
- Qualification harness `bun run test:qa:q1`
  (`scripts/qa/q1/customer-actions.ts`) against real staging Auth +
  PostgREST with DB readback — **run q1b: 30/30 PASS** (evidence:
  `docs/evidence/qa-phase01/q1-q1b/`). Matrix: (a) ownership —
  foreign/unlinked/staff/anon actions all refused, no-oracle; (b)
  tenant scope — cross-tenant action refused, tenant-B control
  confirms; reads never expose another customer; (c) unlink — account
  branch stops resolving, booking retained unlinked, other customers'
  data never exposed; (d) policy + versions — deadline rejection,
  NULL-version rejection, idempotent replay with current version,
  reschedule onto a genuinely offered slot (session read), non-offered
  instant refused; (e) every action's event carries
  `customer_session` + the user's actor_id with exact version steps;
  (f) session cancel → released slot → the real confirm-release sweep
  offered it to a waiting entry (notified, expiry, token minted);
  (g) stale action after an operator update → PT409, no change; a true
  concurrent race → exactly one lands, loser PT409, one version step,
  one event. (First run q1a: 28/30 — the two failures were a harness
  fixture collision at a popular slot instant, correctly closed by the
  sweep as "rebooked", and the stale-confirm ordering, which the
  version-first tightening in the RPCs then resolved; both fixes are in
  the committed migration/harness.)
- **Finding F-Q1-1 (owner decision):** after unlink, the session read
  still surfaces the customer's OWN bookings through the verified-email
  fallback in `listMyCustomerBookings`, and the login page re-binds on
  each sign-in — so self-unlink is not a durable privacy boundary
  today. No other customer's data is ever exposed. Whether unlink
  should suppress the email fallback is a product decision; not changed
  here.

### Phase Q2 — locations + scheduling/permission sweep (backend only)

Harness `bun run test:qa:q2` (`scripts/qa/q2/locations-permissions.ts`)
— **run q2b: 12 qualified, 4 owner-decision findings** (evidence:
`docs/evidence/qa-phase01/q2-q2b/`).

- **Locations: QUALIFIED, nothing missing.** The server functions
  resolve the company server-side (writes owner-only) and the RLS
  policies enforce the identical model; verified with real JWTs:
  owner create/update/delete with DB end-state, member read, staff /
  customer / cross-tenant writes all RLS-denied (403), cross-tenant
  reads exactly the public policy's shape. The dashboard CRUD was
  already exercised end-to-end in the muse-frontend follow-up round.
- **OD-Q2-1 (owner decision):** no location-scoped scheduling model
  exists — locations carry a timezone field, but bookings, services,
  staff, and availability have no location reference. Location-scoped
  booking/calendar modelling needs an agreed contract before any
  backend work; not invented here.
- **OD-Q2-2 (owner decision):** `followup_tasks` is member-manage at
  the API layer — a staff JWT reads the tenant's recovery tasks
  (titles include customer names) although the Recovery surface is
  owner-only in the product.
- **OD-Q2-3 (owner decision):** `waitlist` is member-manage at the API
  layer — a staff JWT reads `notify_token` and contact fields that the
  dashboard projection deliberately withholds (the browser spec
  asserts the projection; the API layer does not match it).
- **OD-Q2-4 (owner decision):** `staff_time_off` is member-manage at
  the API layer — a staff JWT modified ANOTHER staff member's time-off
  row (probe row since removed); the product model is own-only +
  owner. Contrast cases verified in the same run: services
  (owner-manage) and staff_availability (owner + self-manage) DO
  enforce the narrower model at the API layer. The three findings are
  one pattern — deliberate named member-manage policies broader than
  the product's role model. Narrowing them is a small migration per
  table once the owner confirms the intended API-layer model; no
  policy was changed by this round, and the settled grant restorations
  (20261128160000 / 20261128170000) were not reopened.

### Limitations

- The browser proof is hostage to the shared host's load windows (see
  the ledger); the command itself is a single ~10-minute pass on a
  quiet host, and every component of it — provisioning, all eight
  tests, all ten DB checks — has been observed green.
- Fixture history accumulates on staging by design (tagged per run);
  no cleanup path exists that respects audit immutability, so none was
  built.
- The Q1 session RPCs have no server-function wrappers and no UI (per
  the backend-only directive); wiring the account page to them is
  future UI-lane work.
- Migration 20261203210000 is applied to staging only. Production
  application needs the owner's separate go-ahead, like every
  migration before it.

## Account security and transaction integrity — 2026-12-04

- Branch `codex/account-security-integrity` is stacked on Muse PR #33 at `1164b96ec685b2f9873f8db3deff50cbc6b309fa`. Implementation commit `0e80cc93b6840e8642889874adbc2dafd3495213`.
- Architecture and rollout prerequisites are in [the account security ADR](../adr/2026-12-04-account-security-transactions.md). The [verification record](../evidence/account-security-integrity/verification.md) includes commands, evidence levels and local browser screenshots.
- Runtime paths changed are `src/lib/account-credential.server.ts`, `src/lib/mfa-enrollment.server.ts`, `src/lib/invite-hygiene.server.ts`, `src/integrations/supabase/shared-client.ts`, `src/routes/_authenticated/account.security.tsx`, and `src/routes/reset-password.tsx`. Database changes are confined to `supabase/migrations/20261204140000_account_security_transactions.sql`. The new tests are the account credential unit spec and account security PostgreSQL fixture, transaction and concurrency checks. The invite adapter unit tests move the transaction, policy and concurrency assertions to real PostgreSQL.
- Confirmed and fixed here are placeholder credential verification, account-session flagging without provider revocation, direct custom-factor material access, concurrent recovery use, and non-atomic membership acceptance. The custom factor UI states the provider owns sign-in assurance. The recovery form captures the SDK callback early, with password update and revocation enforced by GoTrue.
- Local provider proof used PostgreSQL 18.2, GoTrue 2.199.0, PostgREST 16.6, Chromium and Node 22. No staging or production environment was changed. The standalone bootstrap's mock auth fixture columns and one Muse migration policy prerequisite prevent a clean-chain attestation. The new migration and account tests also passed against the local database initialized by GoTrue.

### Remaining controls

- Auth and ingress owners need to reconcile direct provider sign-in, signup, OTP, password changes and email-change settings, and define a common liveness gate across protected server functions and direct Data API entry points. The verified account-security and invitation endpoints check the provider session. Other resource endpoints still depend on their existing middleware and JWT expiration.
- Existing legacy plaintext custom-factor rows need an approved re-encryption or re-enrollment pass. The branch protects their database access and encrypts new enrollments using a configured server key.
- Native MFA enforcement and a step-up path for accounts without a password require a provider assurance agreement. The atomic invite and custom recovery-code helpers are qualified locally. The existing repository has no live acceptance or recovery-code sign-in caller to wire without a separate delivery and assurance design.

### Directed handoff

- Codex → Auth/ingress owner. Review per-endpoint session checks, native assurance and provider rate settings, legacy MFA re-encryption, and invitation delivery. Accept only after a disposable provider environment demonstrates the proposed policies on those surfaces. Keep this work on a review branch until migration, key provisioning and rollout have separate authorization. Status `PENDING`.

## QUE Core consolidation and PR #35

- Verified and merged all seven exact source snapshots on `integration/que-core-consolidation`. Muse's PR #35 landed via merge `d8d7275d`. The candidate for staging and local verification is `e9bcd23b921c48e3903e26ef5c4e46a3be7538d0`.
- Consolidated the session guard and Data API hook with account security for expiry, bans and revocation. Kept invite acceptance atomic and preserved Muse's expiry cleanup. Existing applied migration files were restored to their historical bytes. The new account, booking and delegated-owner migrations are `20261204160000`, `20261204170000` and `20261204180000`.
- P1's directly owning and delegated owner roles now receive the same redacted follow-up counts. Raw rows remain protected by recovery-task RLS. The PostgreSQL suite proves both allowed roles and refusal of ordinary members, staff, non-members and foreign-tenant owners.
- Verification receipts, including commands, staging catalog limits, local SQL, direct Data API, unit, TypeScript and build evidence, are in [the consolidation report](../evidence/core-consolidation/verification.md). [Draft PR #36](https://github.com/devrahmanbd/quesystem/pull/36) is the only final integration PR.
- Staging acceptance and the scope guard's two human review flags block merge. The historical privileged seed, production hook wiring, MFA mandates, provider limits, legacy rollout, OAuth broker scope and refresh-token reuse are unresolved. Branch and PR cleanup did not run because main was not merged.

## QUE directory and consolidation cleanup — 2026-12-05

Audited the three server worktrees against integration `e9b3c44422b9fd299b672fa4cca71a972442018c` and main `5b3d7d0b852e68663cdf2a370b1796cad2a6ce63`. No worktree was active. The three had no untracked user files. Their only ignored directory was installed `node_modules`. Rechecked each HEAD, status, mount and process state immediately before removing the three named paths and verified their absence.

| Directory | Verified branch and HEAD | Preservation and verdict |
| --- | --- | --- |
| `/opt/que-codex-core` | `codex/core-booking-ui` at `2e7899aaf907d0a40bbcd3e70459d13052d3b86e` | Clean. The protected annotated GitHub tag `que-archive-2026-12-04--integration--que-home-reporting` peels to this exact commit. Inactive, removed. |
| `/opt/que-home-handoff` | `integration/home-handoff-work` at `6bb62cb50c2ee736fd6c8e8facd89a5378c91cab` | The committed HEAD is reachable from both main and integration. The sole dirty file was `src/components/workspace-calendar.tsx`. The saved binary diff and full-file copy matched the live versions byte for byte. **The preserved patch is sufficient.** No calendar code was added to the queue integration. Inactive, removed. |
| `/opt/que-home-run-preview` | `integration/que-home-reporting` at `0c293f6cdf3b1eed33ed513ef74f503fd3de3ffa` | Clean. HEAD is reachable from both main and integration. Inactive, removed. |

The mode-600 patch remains at `/var/lib/que/backups/codex-home-handoff-uncommitted-20261205.patch` (SHA-256 `4790585a477b81a5e327c294b1037b079434a44e8de127e0c8b6a97a486098b9`). The mode-600 full file remains at `/var/lib/que/backups/codex-workspace-calendar-uncommitted-20261205.tsx`. These worktrees shared Git metadata under the protected `/opt/quesystem2/.git`. Only the three checkout directories were removed. Their registrations and three local branch refs stayed in the shared Git directory under the explicit no-touch boundary. Archive tags were unchanged.

The normal merge commit `685b719a` reconciled main and preserved all 16 integration-only commits. Commit `00b1645c` removes `database.backup` and the tracked root `.env`. It retains `.env.example`. Both prior `backups/*.sql` exports remain absent. No SQL migrations, tests, fixtures, seeds or tooling were removed. Historical copies remain reachable through the existing Git graph.

Production reads were limited to systemd unit metadata and environment-presence checks. The service declares `/etc/que.env` and its running process has the required Supabase runtime variables. The three required `VITE_SUPABASE_*` build variables were absent from that external file and the running process. The manual deploy workflow does not visibly provide them to its build shell. Before deploying this tree, provision the three browser-public build variables outside the checkout. No production files, process state, or service configuration were changed.

Local checks on the reconciled application tree passed the production build without a root `.env` and the TypeScript baseline (176 existing sites, zero added). `bun run test --maxWorkers=2` ran 3,998 passing tests with nine skips. The scope guard rejected the authorized `.env` deletion because `.env*` is forbidden for every change type. The guard was left unchanged. Channel qualification still requires an isolated non-production CI target and the mandatory acceptance evidence, including the outstanding Calendar agenda and migration-order findings in the queue completion record.

Final queue review found a timestamp precision regression in the page cursor. JavaScript normalized the time zone but dropped PostgreSQL microseconds, which could repeat rows at a shared page boundary. A focused test failed before the correction and passed after commit `2348d346efe6d5a27691fd509ce5791287954c7b`. With that application source, the unit suite passed 3,999 tests with nine skips, the TypeScript baseline had zero new sites, and the production build passed using public loopback settings. The fresh local database applied all 180 repository SQL migrations using PostgreSQL 18.2 and real GoTrue migrations, with local storage and pg_cron migration prerequisites. The booking operations RLS, booking lifecycle, customer account booking, and availability authority suites passed.

The existing queue Playwright spec passed using the actual production build, GoTrue and PostgREST on loopback. The owner rendered all 155 persisted bookings, including the five near-term fixtures and 150 rows sharing an exact microsecond timestamp. The rendered and persisted sets matched exactly. The first page showed 100 of 155 and the completed queue showed 155 of 155. [Desktop first page](../evidence/queue-reliability/cleanup-queue-desktop.png) · [Mobile completed queue](../evidence/queue-reliability/cleanup-queue-mobile.png)

### PR #37 blocker follow-up

The three removed worktree paths are still absent. The authorized Git metadata cleanup pruned exactly their three stale registrations and removed `codex/core-booking-ui`, `integration/home-handoff-work` and `integration/que-home-reporting` after verifying their expected SHAs were preserved by GitHub. The Calendar patch checksum is unchanged and the full-file backup remains mode 600.

The deployment checkout and services were untouched. `/etc/que-build.env` was absent on the server at the read-only check. The existing manual `bun run build:node` now reads that path by default when available and supports `QUE_BUILD_ENV_FILE` explicitly. Existing process values take precedence. The loader copies only the three required browser-public build fields. The owner must provision the external file or equivalent build variables before an actual deployment.

The root `.env` exception applies only to Git deletion of that exact path. The CI browser jobs use disposable Supabase and a loopback proxy to preserve production browser CSP. The launch profile records only the Phase 01 webhook delivery gate as inapplicable. Phase 03 still requires real delivery proof. Scope policy, strict test exit handling, and secret scanning still apply. The vendored skills exclusion removed the Svelte dependency error. Root lint subsequently exposed a large existing application and test backlog. No application rules or findings were disabled.

## QUE Core dashboard replacement — 2026-12-07

- **Branch and base:** `codex/core-dashboard-replacement` from GitHub `main` at `5e237c34b331f7c8dc804e2a1c82cc5bf668899a`. The original local main was clean at `5a208a54afe48bf24f3e24b47c4199844d6a0923`. Work is isolated from that checkout and the earlier integration worktree, which has local modifications.
- **Codex ownership:** One shared dashboard shell, the Owner/Manager/Staff Stitch surfaces, legacy dashboard retirement, booking and availability connections, Manager invitations and delegated scope, owner bookability, operator admission, and booking question compatibility. Preserve the approved Owner Home and established booking invariants.
- **Muse coordination:** Use established queue pagination, customer masking and session enforcement contracts. No outstanding request to Muse. Ask for contract clarification if a dependency crosses the support lane. Keep dashboard and Core operational implementation with Codex.
- **Product inputs:** All 24 Stitch exports are present. PR #46 is open and documentation-only. Current task directions govern implementation scope.
- **Status:** Baseline and inventory underway. No runtime verification or release action for this replacement.

### Stitch route inventory and backend dependencies

The routes below are implementation targets. Each export was inspected for headings, controls, data regions, breakpoints and referenced assets. The exports use desktop layouts without explicit Tailwind breakpoint variants. Small-screen behavior must be verified in the application. Where Owner and Manager share a route, the session-resolved role selects the view and the backend independently checks access.

| Stitch folder | Role / route target | Main controls and data |
| --- | --- | --- |
| `que_availability` | Owner · `/dashboard/availability` | Professional picker, weekly hours, date exceptions and business hours. Use existing schedule and exception writes. |
| `que_bookings` | Owner · `/dashboard/bookings` | Paginated queue, customer search, date, status, service, professional and location filters, export and new booking. |
| `que_business_settings` | Owner · `/dashboard/settings` | Profile and booking settings form, save and discard. Map fields to settings with existing persistence. |
| `que_calendar` | Owner · `/dashboard/calendar` | Day/week day picker, professional and location filters, booking details and new booking. Use company-local ranges and offered slots. |
| `que_customers` | Owner · `/dashboard/customers` | Searchable customer table, history drawer, add and edit. Use tenant-scoped customer contracts. |
| `que_locations` | Owner · `/dashboard/locations` | Branch list and address editor. Location metadata represents the company location only. |
| `que_manager_availability` | Manager · `/manager/availability` | Scoped professional hours and exceptions. Branch-specific schedule controls require an explanation of Core limits. |
| `que_manager_bookings` | Manager · `/manager/bookings` | Paginated scoped queue, search, date/status/professional filters and authorized booking creation. |
| `que_manager_calendar` | Manager · `/manager/calendar` | Scoped staff calendar, day/week and new booking. |
| `que_manager_customers` | Manager · `/manager/customers` | Scoped customer table, visit history drawer and delegated add/edit. |
| `que_manager_dashboard` | Manager · `/manager` | Date and staff filters, branch metrics, upcoming and needs-attention lists, new booking. |
| `que_manager_services` | Manager · `/manager/services` | Service list and detail, with assigned professional counts and scoped visibility. |
| `que_manager_team` | Manager · `/manager/team` | Scoped roster, shift and operational status details. |
| `que_reports` | Owner · `/dashboard/reports` | Date/location filters, CSV export, trends and status/service/professional breakdowns. Location charts require actual attribution. |
| `que_services` | Owner · `/dashboard/services` | Service table, create/edit drawer, pricing, duration, assignment and booking questions. |
| `que_shared_light_application_shell_desktop` | All · shared layout | Compact navigation, workspace and account controls, charcoal treatment and light content area. Owner Home uses its separate approved composition. |
| `que_staff_customers` | Staff · `/staff/customers` | Own customer table and history drawer with existing masking rules. |
| `que_staff_my_availability` | Staff · `/staff/availability` | Own weekly hours and exceptions, request time off. |
| `que_staff_my_bookings` | Staff · `/staff/bookings` | Own bookings, search, date/status filters and permitted lifecycle actions. |
| `que_staff_my_calendar` | Staff · `/staff/calendar` | Own day/week calendar with booking details and date navigation. |
| `que_staff_my_day` | Staff · `/staff` | Next appointment, client/check-in actions, own schedule and task summary. |
| `que_staff_my_services` | Staff · `/staff/services` | Assigned service readback. |
| `que_staff_profile` | Staff · `/staff/profile` | Profile, time format, default calendar view and supported notifications. |
| `que_team` | Owner · `/dashboard/staff` | Member details, inviting, workspace role, bookability and service/location assignments. |

Owner Home remains at `/dashboard`. Its existing route and component were untouched in this slice. The approved screenshot still needs a direct comparison. The legacy `/staff` and `/dashboard` implementations still serve traffic in this working tree.

### Booking-question compatibility

The Services editor and save endpoint write canonical `id` and `visibleIf.questionId`. Both service read paths normalize legacy `key` fields without changing their identifier values. Public booking configuration now includes normalized service questions. The public page and server submission use the same visibility rule, and server submission rejects missing visible required answers before admission. The existing serialized admission RPC still receives the answer payload. No data migration is needed for legacy JSON, and historical booking rows were not rewritten. This pass does not cover non-web booking callers or an operator-created booking path.

Focused Vitest run passed 122 tests across booking questions, public booking loader, booking operations, lifecycle, cancellation/release/waitlist, masking, and authoritative availability contracts. Changed-file ESLint passed. The TypeScript baseline reported 167 existing sites and zero added sites. Browser and database-backed booking-question verification remain open.

### Locations master-detail workspace

The Owner Locations route now uses a responsive card list and inline editor. Existing save, status filters, stale-editor checks, and removal continue through tenant-bound server functions. The detail panel reads persisted professional and service assignments by location for the owner. The attendance schedule stays company-wide. Updated the browser regression to use the inline editor region and check keyboard focus. Production build and TypeScript baseline passed locally. The authenticated browser fixture still needs a disposable Supabase environment.

### Owner professional profile

Team can link an unclaimed professional profile to the signed-in owner. The server derives the owned company, conditionally claims that company's profile and relies on the existing unique owner/profile relationship for concurrent claims. A professional link writes no authorization role or membership. The generic email flow refuses to grant staff access to the owner, and unlink/delete preserves owner membership. Availability and service assignments continue through the same professional-profile contracts. No new migration. Added a role-derivation regression and a browser journey for claiming, reloading and unlinking the owner profile. The full unit suite passed 4,035 tests with nine skips. The authenticated browser journey and end-to-end booking readback still need a disposable Supabase target.

### Staff My Services

The `que_staff_my_services` export is wired at `/staff/services` in the shared shell. The server derives the staff membership and professional profile from the authenticated user, filters the company catalogue to that professional or workspace-wide assignments, and returns only displayed service fields. The page shows persisted duration, buffers, price, status and listed location. It gives no scheduling authority to location metadata. Added desktop/mobile coverage to the existing staff journey. That browser journey still requires a disposable authenticated fixture.

### Owner Business Settings

The Owner settings utility now opens `/dashboard/settings`. The page reads the owner's persisted profile, time zone, currency and confirmation deadline. Name and contact email use the existing owner-only company mutation. Company hours and closures reuse the current authoritative schedule editor. Service limits and buffers remain on Services, with a direct link. The Stitch mock's workspace-level scheduling and preference fields without a persisted Core contract are still outstanding. Added an owner navigation, readback and discard browser check. The full unit suite passed 4,035 tests with nine skips.

### Owner Availability

The Owner uses `/dashboard/availability` for weekly professional hours, date overrides, time off, company hours, and holidays. The existing owner-scoped availability mutations and authoritative booking evaluator remain the data path. The picker prefers the Owner's linked professional profile when present. The old `/dashboard/staff-overrides` URL redirects to this page and its former UI has been removed. Preserved the owner time-off readback journey and added an assertion for the canonical route.

### Shared charcoal navigation

The shared TeamShell now uses the Stitch charcoal palette for the topbar, desktop sidebar, mobile navigation sheet and dock. Existing search, help, account, collapse and mobile controls remain functional through the same components. The Owner Home component and information architecture were untouched. The checked-out baseline used light navigation and the approved reference URL remained unavailable, so the captures cannot establish a match to that reference.

The browser fixture initially failed on a client-side import of Node crypto through the workspace access helper. Moved that import to the existing server-side denial path and kept the audit callable and denial behavior. Chrome development-fixture checks at 1440×900 and 390×844 confirmed the charcoal topbar, a contained viewport and no page exceptions. These captures show the shell with fixture/loading content. They do not establish authenticated role or populated-data acceptance. [Desktop](../evidence/core-dashboard-replacement/owner-shell-desktop.png) · [Mobile](../evidence/core-dashboard-replacement/owner-shell-mobile.png)

### Staff My Availability

The Staff navigation now opens `/staff/availability`, with the signed-in professional's weekly hours and time off in a responsive two-panel workspace. The legacy Staff landing page links here and no longer mounts a parallel availability editor. The existing staff profile, weekly schedule, and time-off endpoints still enforce the caller's own subject. Updated the Staff browser journey to exercise the separate page and preserve the persisted company-time assertions. The full unit suite passed 4,035 tests with nine skips. The fixture-backed browser journey remains pending.

### Owner booking reports

The Owner Reports page is available at `/dashboard/reports` with company-local seven- and thirty-day date ranges, recorded-location filtering, daily volume, lifecycle status, service, primary professional and location breakdowns, and CSV export. The server derives the owned company, returns aggregate data, and declines incomplete counts. The report preserves bookings that have no recorded location in a separate group. No migration. The full unit suite passed 4,035 tests with nine skips. Added a browser check for date filtering and CSV download.

### Authenticated CI evidence

GitHub Release Validation run [47828621901](https://github.com/devrahmanbd/quesystem/actions/runs/47828621901) succeeded for Locations commit `4c36af60`. The Playwright result metadata records the authenticated Locations containment, editing, and stale-editor journey as expected, with 511 expected tests, two flaky tests, zero unexpected results, and zero skips overall. The later [run 47832591864](https://github.com/devrahmanbd/quesystem/actions/runs/47832591864) was dispatched for Staff Availability commit `e15b729f`; it was still in progress when recorded.

### Staff Profile

The Staff workspace links to `/staff/profile` for the authenticated professional's public name, role title and bio, using the existing self-profile write. Work email comes from the authenticated account and is read-only on this screen. The former Staff landing editor has been removed. Calendar defaults and per-user notification preferences in the Stitch mock still require persisted behavior. Added a browser check for name and account email readback and captured-file output when the fixture runs. The full unit suite passed 4,035 tests with nine skips.

### Settings tenant-target denial

Exact-head browser run [47832591864](https://github.com/devrahmanbd/quesystem/actions/runs/47832591864) had 512 expected tests, one flaky test, and one failure. The failed test expected a 404 for a tenant-targeted Settings URL because that route previously did not exist. Settings now explicitly rejects URLs targeting a company and offers a link to the signed-in owner's settings. The browser proof still requires a denial and now also verifies that returning to the normal URL displays the caller's workspace.

### Staff My Day and My Bookings

`/staff` now displays My Day from the caller's assigned bookings for the current company-local day, including secondary assignments. The day feed returns display fields and verifies the complete in-scope count before showing totals. The old combined Staff screen no longer mounts the booking queue. `/staff/bookings` uses the existing assignment-scoped queue and versioned status actions with search, range, and status filters. The Staff feature browser test now follows the dedicated pages and checks filtering. Local verification passed 4,035 unit tests with nine skips, changed-file lint, the TypeScript baseline and production build. The Staff landing at `/dashboard` now redirects to My Day.

### Staff My Calendar

`/staff/calendar` uses the shared authenticated Staff schedule feed for day and week views with company-local dates, previous/next navigation, and Today. The endpoint fetches only the signed-in professional's primary or secondary assignments and refuses incomplete results. My Day uses the same feed. The browser specification checks the day-to-week switch and date navigation. Local verification passed 4,035 unit tests with nine skips, changed-file lint, TypeScript baseline, scope and production build.

The Settings validation attempt [47900403083](https://github.com/devrahmanbd/quesystem/actions/runs/47900403083) ended in `startup_failure` before GitHub created any jobs. The updated tenant denial browser check still needs a successful authenticated run.

### Staff Customers

Staff now use `/staff/customers` for company-local customer and visit history. The server's `ownOnly` option only narrows access and applies the existing assignment predicate and privacy mask before aggregation. The Staff route requests that scope explicitly and refuses to display a company-wide response. The former Staff entry under `/dashboard/customers` redirects to the scoped page while the Owner entry continues to use the existing Owner surface. The browser journey covers the redirect and search. All 4,035 unit tests passed with nine skips, alongside lint, the TypeScript baseline and the production build.

### Staff dashboard cutover

Staff visiting `/dashboard` now land at the canonical `/staff` My Day route. Owner and Super Admin routing, customer-only routing, and first-workspace setup retain their existing precedence. The superseded Staff Flow View component and its styles have been removed. Staff lifecycle and cancellation actions remain available in My Bookings through the existing permission checks and versioned server actions. The prior Flow View server contracts remain intact. Updated the authenticated desktop and mobile browser journey to check the canonical entry and queue width. Exact-commit authenticated browser evidence for this cutover remains pending.

### Owner Bookings filters and export

The existing booking queue now applies company-local day, lifecycle status, service, professional (primary or secondary), and recorded location before pagination. The same filters apply to its exact count, while the customer and reference text search operates on loaded rows and discloses that limit. Added the recorded location column and CSV export of the complete loaded result. Export is available once every matching page has loaded. The existing read authorization, customer masking, lifecycle and cancellation calls remain in use. No migration.

The gated browser job in [47900823706](https://github.com/devrahmanbd/quesystem/actions/runs/47900823706) passed at exact Staff Calendar commit `3fe9507966f5e5ca81d86f308438d35ff1b2ced3`. Its report contains 512 expected tests, three flaky, zero unexpected, and zero skipped. The authenticated Staff scheduling journey passed. The later Staff Customers, Staff dashboard cutover, and Owner Bookings changes require a follow-up exact-commit run.

### Authenticated operator booking

Owner Bookings and permissioned Staff My Bookings open the shared form at `/dashboard/bookings/new`. The Owner schedule's New booking action now opens the same form without a visual change to the schedule header. The form uses authoritative offered times and the same normalized service question contract as the public flow.

Migration `20261208100000_operator_booking_admission.sql` adds an authenticated, active-session RPC for the Owner and Staff with the existing `bookings.create` grant. Staff may admit only for their own linked professional record. The RPC checks required answers, calls the existing serialized admission function, maps slot loss to PT409, and commits the request receipt to the audit log with the booking. It preserves the existing publication requirement. Dashboard selection is implemented for individually assigned services. Collective and round-robin modes and Manager admission remain open.

The focused operator SQL test passed on isolated native PostgreSQL with a Supabase auth/session fixture schema. The test proved Owner booking on one identity, conditional questions using both legacy and canonical keys, unauthorized actor denial, Staff self-assignment and other-professional denial, replay and changed-request conflict, persistence, and one audit receipt. A separate two-client concurrent run admitted only one booking and returned a slot conflict for the other. Existing availability authority, admission hardening, waitlist recovery, strict offered slot, and lifecycle authority SQL suites also passed in the same scratch environment. Native replay lacks Supabase platform extensions and does not establish full-stack migration or browser acceptance.

### Scoped Manager invitation and Dashboard

The Owner Team screen can issue a 72-hour single-use invitation link for a Manager with full company scope or one recorded location. The invited person signs in using the verified address and accepts at `/join-manager`. Acceptance transactionally records the Manager role and assigned scope using the existing membership and invitation source of truth. The existing Staff acceptance path remains available.

Manager membership does not grant generic tenant-wide permission checks or the existing Owner/Staff company resolvers. Its dedicated overview RPC validates active membership before reading the assigned company and filters recorded-location scope before computing totals or selecting details. Deleting the assigned location disables that assignment. `/manager` is the canonical Manager landing in the shared TeamShell. It shows scoped current-day booking counts, service breakdown, upcoming appointments and pending confirmations. Owner Settings and Manager invitation issuance still require ownership.

The native SQL proof passed invite issuance, different verified email denial, one-time acceptance, unrelated location/company denial, Owner settings denial, exact scoped readback, revoked location behavior and legacy Staff acceptance. The Manager Dashboard is implemented. The six other Manager Stitch pages, scoped Manager booking writes and complete authenticated visual verification are still required.

### Manager Bookings and Calendar

`/manager/bookings` and `/manager/calendar` now use the same authenticated Manager schedule read. The query scopes rows and exact counts before applying a company-local day or week, the lifecycle filter, and pagination. The Manager shell links to each page. Calendar displays the booking schedule and does not imply separate location scheduling rules. The focused PostgreSQL proof covers cross-branch row and count isolation, status filtering, and foreign-company denial. Manager booking mutations, professional filters and full visual acceptance remain open.

### Manager Services and Team

`/manager/services` and `/manager/team` provide searchable, read-only operational directories. The server uses the recorded Manager assignment to filter professionals and location-specific services. The catalogue also includes company-wide services and counts assigned professionals within the same scope. Mutation controls remain with the Owner. Native PostgreSQL proved that another branch's professional and service remain outside the result. An isolated fixture-based Playwright journey now exercises Owner issuance, Manager acceptance, booking isolation and desktop/mobile Manager screenshots. The new browser journey still needs an exact-commit run.

### Manager Customers and Availability

`/manager/customers` groups customers from scoped booking records with the existing customer aggregation rules. Search, pagination, contact summaries, and visit history remain inside the assigned operational scope. `/manager/availability` reads regular professional hours, company hours, and upcoming overrides and time off from the existing scheduling inputs. Manager availability is read-only. A recorded location scope restricts professional visibility and does not configure separate location scheduling.

Native SQL verified the assigned customer history, assigned professional schedule, and denial when requesting an unrelated professional. The disposable Manager browser specification now covers the seven Manager routes. The route inventory reflects the canonical Manager URLs and the current Owner Team path.

### Scoped Manager booking creation

Manager Bookings and Calendar now link to `/manager/bookings/new`, which uses the same form and authenticated admission as Owner and Staff. The server verifies current Manager membership and the selected professional and service within its configured scope. A location-scoped admission attaches the recorded location in the same transaction and protects against duplicates outside that scope. The existing availability evaluator, booking questions, lifecycle, and audit receipt stay authoritative. The explicit professional workflow still supports single assignment mode only.

The native scope proof passed Manager booking options, denied an unrelated professional, admitted and replayed the scoped booking, and read back its recorded location. Owner and Staff admission regressions passed. The disposable Manager browser journey now includes form submission, required questions, and direct fixture readback. Browser execution for this exact revision remains pending.

### Staff route consolidation and Manager browser evidence

The Staff rail and mobile dock now link to the dedicated Staff workspace. Former shared Bookings, Calendar, and Services URLs redirect Staff to their assigned-record views. Workspace home links are active only on their own landing page. The application shell uses each role's canonical home for its brand link.

The exact Manager pages revision `c8126ef0` passed [GitHub verification 47982815283](https://github.com/devrahmanbd/quesystem/actions/runs/47982815283). Playwright reported 518 expected, one flaky, zero unexpected, zero skipped. The authenticated Manager invitation and branch isolation journey passed. Its captures show the earlier desktop and mobile layout. The desktop capture revealed inactive links losing contrast on the charcoal sidebar and two links showing as active. This revision addresses both. [Desktop evidence](../evidence/core-dashboard-replacement/manager-bookings-1440.png) · [Mobile evidence](../evidence/core-dashboard-replacement/manager-bookings-390.png)

### Owner Services catalogue

Owner Services now shows compact rows organized by service, duration, price, professional assignment and active status. The desktop column layout reflows into labelled rows for narrow screens. The New service control opens the existing authenticated creation editor. Each service row opens its existing edit sheet, including booking questions, verification after save and deletion confirmation. The superseded card markup and card-only rules were removed. The Stitch desktop inline detail pane is still represented by the edit sheet.

### Owner Calendar

Owner Calendar now filters the existing tenant-scoped range by primary or secondary professional assignment and recorded location, including unassigned records. The same predicates apply before its exact count and range cap. The calendar links to the authenticated New booking form and retains its booking details and sync controls. The acceptance specs now attach an Owner Calendar capture and redacted Staff Bookings captures to the authenticated report.

### Owner Team

Team now uses a compact professional directory with role, account access, recorded location and active service assignment counts. The existing professional editor shows a location selector. Saves validate location ownership on the server and verify the stored location before reporting success. Locations remain metadata for this workflow. The Owner profile link and Manager invitation use the existing account and scope operations.

The exact role-navigation run [48982937763](https://github.com/devrahmanbd/quesystem/actions/runs/48982937763) passed static quality and failed two browser assertions. The design probe found the wrong inactive rail token. The Manager test reached New booking but could not resolve the exact Service label. The branch restores the muted rail token and sets explicit accessible names for form controls. The same browser test now also verifies Owner Team location assignment and Manager booking save/readback.

### Responsive Manager Bookings and legacy Home components

Manager Bookings now reflows into labelled appointment rows on a narrow viewport. The desktop table retains its columns. Bookings and Calendar open the same scoped appointment details sheet from the data already authorized for that Manager. Removed the unused Owner and Staff pulse dashboards from the old home module. The live Owner Home, Staff My Day, and existing workspace access recovery state remain in use.

### Staff My Bookings

The assignment queue now uses compact columns on desktop and labelled rows on mobile, with the recorded appointment location read through the existing authenticated and assignment-scoped query. Existing range, status, customer and service search, time zone and lifecycle actions remain available. The browser capture masks customer names and appointment notes while leaving the table structure visible.

The authenticated run [48984725707](https://github.com/devrahmanbd/quesystem/actions/runs/48984725707) on `2a5e24db` passed the browser job with 519 expected tests, one flaky test, zero unexpected results and zero skips. That run exercised the Manager invitation, scope, booking save/readback and Owner Team location assignment. Its dependency audit failed separately. The next run [48986570160](https://github.com/devrahmanbd/quesystem/actions/runs/48986570160) verifies `ccd02e87`.

[Owner Calendar browser capture from 2a5e24db](../evidence/core-dashboard-replacement/owner-calendar.png)

The Manager details browser run reached the narrow layout and exposed a missing independent text element for the customer value. The visible mobile field label and value now have separate elements. The browser journey uses the assigned appointment row to open the details and still asserts that the excluded appointment is absent.

### Manager schedule search and professional filters

Manager Bookings searches customer name, appointment ID and service. Bookings and Calendar filter by professionals from the scoped directory, matching primary and secondary assignments. The new schedule RPC applies tenant, location and filter predicates before calculating totals and selecting a page. The earlier RPC delegates to the same implementation. Browser coverage searches for a record outside the assigned branch, finds the scoped record by ID and filters by its assigned professional.

### Owner customer directory

Owner Customers shows compact customer, contact, booking count and last-booking columns, with search, upcoming-booking status and sort. It keeps the existing booking-derived detail panel and customer account privacy. The export's Add customer control is disabled with an explanation because Core customer records come from bookings. The retained detail view supplies contact and booking history.

Authenticated run [48988187497](https://github.com/devrahmanbd/quesystem/actions/runs/48988187497) on `ba6f79f0` recorded 520 expected Playwright results with zero skips, unexpected results or retries. Staff capture [desktop](../evidence/core-dashboard-replacement/staff-bookings-1440.png) and [mobile](../evidence/core-dashboard-replacement/staff-bookings-390.png) mask customer names and notes. Inspection of Manager captures showed workspace search wrapping on direct mobile entry. The shared shell style delivery still needs correction on direct Manager and Staff entry.

Run [48989377858](https://github.com/devrahmanbd/quesystem/actions/runs/48989377858) on `8f2fc4d3` passed static quality. The Manager browser fixture failed during insertion because PostgREST treated the omitted secondary-assignment array in one row of the batch as null. The fixture now supplies an empty assignment array for the excluded appointment.

### Manager booking operations

Branch `codex/manager-booking-lifecycle` is based on `39ecbdd5643bed8fb1d8baea7b333c93c2abef8b`. Manager Bookings and Calendar share the details sheet for confirmation, completion, no-show, cancellation with a reason, and rescheduling from protected offers. The schedule projection supplies the persisted operation version. A reschedule uses the existing operator transition back to pending.

The migration extends the existing operator RPCs while keeping the existing Owner and Staff permissions. Manager writes authorize against the locked booking before reading replay history. The membership row and active scope are held through the transaction. A location Manager must match the booking's recorded location. Company Managers can act on NULL-location bookings in their company. Lifecycle events use the operator actor kind and the caller's user ID. Cancellation writes the existing durable work record in the same transaction.

The SQL suite exercises the authenticated RPCs for both Manager scopes, outside-location, NULL-location and cross-company denials, stale versions, replay after membership removal, offered-slot admission, audit history and cancellation work. The local Manager browser journey exercises all actions, reloads the moved booking, checks persisted status and version, and races two authenticated requests with the same expected version. It captures the pending booking details and actions at 1440×900.

The additive SQL must precede the application at release because the schedule parser requires the new projection. If rollback is needed, restore the previous application first, then restore the operator and schedule RPC definitions from the base before dropping the private scope helper. Keep existing booking versions, audit events and cancellation work as durable history. Production application of the migration, merge and deployment are outside this lane.

### Phase 01 Core acceptance for the first 10 businesses

This work continues draft [PR #55](https://github.com/devrahmanbd/quesystem/pull/55) from main `39ecbdd5643bed8fb1d8baea7b333c93c2abef8b`. The prior head `ad0ce3ea08345b7ae1739304533e6fcb8b505135` has separate release evidence. Muse owns approval and any live rollout.

**Current source baseline.** Main already contains scoped Manager enrollment and booking admission, the Staff queue and calendar, primary and secondary assignment logic in Staff UI, customer account actions, and read-only Recovery with sweep-generated Waitlist offers. The historical primary-only Staff queue finding is superseded at the application layer. D7 required a corresponding database read policy for secondary Staff and an assignment check on the shared operator RPCs. The no-show Owner row exposes Recovery after persistence. The historical Owner test still expects a details button at that point.

**Database and application order.**

1. Establish the applied migration set and compare function definitions and effective grants against the approved candidate. Confirm the target already carries the scoped Manager schema (`20261208110000` and `20261212160000`), recorded booking location (`20261212161000`), Manager schedule filters (`20261212153000`), versioned lifecycle and protected slots (`20261128110000`, `20261128130000`), and the active-session functions (`20261204140000`, `20261204160000`). Capture the exact previous definitions, Staff read policy, rate-limit grants and PostgREST role setting.
2. Take an encrypted database backup with matching role and configuration state. Verify its restore in an isolated environment and agree the recovery point, operator and rollback trigger before applying. Check PostgREST uses `authenticator` with in-database configuration and review any existing pre-request hook for other duties. Confirm the intended legacy MFA rollout and secret configuration with the account owner.
3. Apply the additive `20261214120000_manager_booking_lifecycle.sql` first. It extends the existing lifecycle and offered-slot RPCs, adds the persisted schedule version and enforces Staff assignment or an explicit company delegate at the shared boundary. Staff cancellation still requires its explicit permission. Apply `20261214121000_core_data_api_security.sql` second. It removes client table grants on rate counters and wires the existing session predicate into PostgREST. Validate effective privileges and the hook after configuration reload, then deploy the application built from the reviewed PR head.
4. Smoke with dedicated approved accounts. Owner and Manager should reschedule an offered slot and cancel with a reason, with saved version, audit and cancellation work readback. Check company and location Manager scope, other-site and NULL denials, and immediate denial after assignment removal. Staff sees primary and secondary rows, is denied an unassigned or foreign booking, and only cancels with the named grant. Revoke a test delegation while the session remains active and recheck both replay and a new operation. Verify linked customer privacy, booking-local date display across time zones, public available slots, and revoked JWT denial on both a direct table request and RPC. Where a live fixture is authorized, prove cancellation, released capacity, an eligible sweep offer and customer acceptance/refill without asserting delivery. Submit two writes at the same version in a controlled fixture and require one winner, one `PT409` and one event.
5. Roll back the application first if the schedule projection must be reverted. Restore the saved RPC definitions and Staff policy before dropping the new private helpers. Preserve all booking versions, audit records, cancellation work and communication history. For hook or grant issues capture evidence before reverting to the exact saved settings, reload PostgREST and re-run both public and authenticated smoke tests. A full database restore requires the agreed recovery point and authorization because it discards later writes.

**Production privilege check and external dependency.** A current authorized read-only connection or owner-supplied catalog result is required before implementing the conditional restoration for `companies`, `locations`, `services`, `staff_members` and `staff_time_off`. Use the approved production identity and a read-only transaction. The query returns catalog booleans only and includes inherited and PUBLIC privileges.

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SELECT c.relname, c.relrowsecurity, role_name, privilege,
       has_table_privilege(role_name, c.oid, privilege) AS effective_table_grant
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) roles(role_name)
CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),
                   ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) rights(privilege)
WHERE n.nspname = 'public' AND c.relname IN
  ('companies','locations','services','staff_members','staff_time_off')
ORDER BY c.relname, role_name, privilege;
SELECT c.relname, a.attname, role_name, privilege,
       has_column_privilege(role_name, c.oid, a.attnum, privilege) AS effective_column_grant
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
CROSS JOIN (VALUES ('anon'), ('authenticated'), ('service_role')) roles(role_name)
CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) rights(privilege)
WHERE n.nspname = 'public' AND c.relname IN
  ('companies','locations','services','staff_members','staff_time_off')
ORDER BY c.relname, a.attname, role_name, privilege;
ROLLBACK;
```

If the target PostgreSQL version predates 17, omit `MAINTAIN`. Where effective grants include an inherited role, inspect its grant source and dependencies before changing privileges. A confirmed production finding must have a forward migration and fresh public-booking compatibility evidence before release. Provider-native MFA, assurance policy, legacy factor re-encryption, provider-side ingress controls and a live release remain owner decisions.

**Rate-limit follow-up.** The original test checks effective table grants. Supabase default privileges can give API roles access to an internally owned table even when the application grants only service role and row-security policies reject ordinary client writes. Table-wide operations such as TRUNCATE fall outside RLS. The migration revokes the extra table ACLs. The original token-abuse assertions are unchanged and ran successfully against the fresh disposable stack.

## 2026-12-15 — Final Phase 01 delivery candidate for PR #55

Branch `codex/manager-booking-lifecycle` continues draft [PR #55](https://github.com/devrahmanbd/quesystem/pull/55). The verified bundle's original `49e0b0a3409a247efbc18b10929004bff677eee8` is preserved at `refs/codex/preserved-phase01-49e0b0a3`. Landed main `f43869c6d8dc078be0347267637ec46941c021c0` was integrated by normal merge. The exact delivery head is the PR head. Read the peer branch names and status before the owner-authorized final integration.

### Disposition and dependencies

| Item | Status | Evidence and remaining action |
| --- | --- | --- |
| PRs #49, #50, #56 and #57 | ALREADY ON MAIN | Main merge ancestry verified. Historical acceptance and repo-maintenance entries are superseded by their landed evidence. |
| Manager lifecycle, tenant/location and NULL denial, Staff primary/secondary and unassigned rules, delegated grant revocation, idempotency, audit and durable cancellation | DONE in the preserved candidate | Prior disposable SQL and Chromium passed under `f924d73e`; `49e0b0a3` added only a clarifying source comment and passed static verification. The December 15 delta adds shared admission locks for conflicting reschedules of different bookings and extends the SQL proof. Final finding and rerun evidence belong to this candidate, not the pre-sync run. |
| Owner/Staff/customer lifecycle regressions | DONE in previous focused verification | Existing Owner no-show locator timeout followed committed transitions. Supplemental browser verified Recovery link, Calendar, statuses, versions and audit. Older Staff primary-only app finding is superseded by current primary/secondary app and SQL contracts. Peer QA owns the final rerun. |
| F4.1 anonymous public catalog grants | IMPLEMENTED | Adds `20261215140000` to remove anon table and column write/DDL grants on the five named relations and preserve SELECT, RLS and other roles. Disposable probes target every privilege category and anonymous slot discovery. No production catalog access was sought. The production state remains BLOCKED pending Muse/owner read-only verification. |
| F4.2 calendar connection storage | IMPLEMENTED | Adds `20261215141000`. AES-256-GCM uses a dedicated mandatory 32-byte key and AAD bound to tenant/feed. The protected create path validates the selected staff inside the owner company, writes the envelope via service role and returns success only. Sync and CalDAV write-back decrypt only on the server; unsafe URLs, missing key, malformed envelope and legacy rows fail closed. Browser responses and direct Data API projections omit connection URLs, username/password, envelopes and stored provider error text. |
| F4.3 session authorities | DONE in source and previous disposable proof | `revoke_account_auth_sessions` is self-service with actor/current session checks. `revoke_user_auth_sessions` is admin-to-target. `current_session_active` is the common predicate. `enforce_active_session` is its direct Data API hook and `requireActiveSession` is the server-function middleware. The candidate database-scoped hook passed revoked-JWT direct table/RPC denial and kept anon/service clients working. Read Muse `muse/auth-ingress-completion` at `b4a34ae5`. Its customer action middleware, team invitations, native AAL2 app policies, legacy MFA retirement and provider config remain peer-owned. Production hook enablement and direct-Data-API super-admin AAL2 policy are deployment/owner checks. |
| F4.4 migration accuracy | DONE for this lane | Historical `20261204140000` describes the first hook and historical deployment state. Effective session-claim behavior comes from the replacement in `20261204160000` and database wiring from `20261214121000`. No live application state inferred from headers. Applied identifiers and files remain intact. |
| F4.5 generated types | DONE for demonstrated calendar mismatch; broader generation BLOCKED | Updated only the verified calendar shape for nullable legacy URL and new envelope. `TODO.md`'s earlier completion is historical and explicitly describes a partial replay and a broken generator. No wholesale regeneration was run. |
| PR #58 matrix and PR #59 location evaluator | IMPLEMENTED BUT UNVERIFIED on merged PR #55 | PR #58 is docs only. Read PR #59 at `be6ca446`. Its evaluator and offered-set wrapper derive location from the excluded booking, so PR #55 keeps passing that booking ID to discovery and admission. The Manager regression applies different business hours at two locations and requires the recorded branch window, denial of the other window, NULL-location denial and same-tenant location denial. Sync only after the peer commits land on main. |
| Manual Recovery | IMPLEMENTED BUT UNVERIFIED on merged PR #55 | Read manual lane `a384a14a`. The causal Owner reschedule/cancel/release/sweep/customer refill passed earlier. After the peer lands, run the same proof with `QUE_RECOVERY_PROOF_MODE=manual`, which uses the owner's actual Recovery offer control and verifies the same refill. No competing Recovery command or UI was added. |
| Remaining Manager/Staff UI | IMPLEMENTED | Manager identifies location vs company scope and uses separate cache keys for scope changes. Scope refresh closes stale details and the backend still rechecks scope. Staff refreshes assigned rows and permission affordances after a denied mutation. Viewport assertions cover 1440, 1280, 390 and 375 for the focused real-session cases. Approved Owner Home is untouched. |

### Migration and credential rollout

Compare the live migration ledger against the approved base; the last handoff listed eleven unapplied migrations in this order: `20261207140000`; `20261208100000`, `20261208110000`, `20261208120000`, `20261208130000`, `20261208140000`, `20261208150000`; `20261212090000`; `20261212153000`, `20261212160000`, `20261212161000`. That is historical evidence, not a live census. On the final integrated tree, follow with `20261214120000` Manager lifecycle and scoped Staff, `20261214121000` Data API hook and rate-limit grants, Muse `20261215120000` location evaluator, Muse `20261215130000` staff invitation issuance, Codex `20261215140000` anonymous grants and `20261215141000` encrypted calendar feeds, then Muse `20261215160000` manual Recovery. Check migration filename/identifier uniqueness against actual landed main. Migrations precede the matching application. Leave the earlier ordered backup, restore verification, deployment smoke and rollback procedure above in force.

Provision an independently generated base64-encoded 32-byte `CALENDAR_FEED_ENCRYPTION_KEY` through the approved server secret manager. Keep it out of all browser environment variables, source, SQL and logs. Before rollout count legacy feeds with no envelope, inventory their owners via metadata only and schedule reconnection. Existing plaintext rows are never decrypted or reused by new code. They remain service-only until their owners recreate the feed using the new app, run a successful sync, and remove the retired feed. Preserve coverage while reconnecting because previously imported busy blocks age out under the existing evaluator. Rotate the old provider passwords and review retention/backup exposure with the owner. The encrypted rows require a compatible application and key. Roll back by restoring a compatible build or rolling the feature forward, keeping the tightened grants and envelopes. Restoring plaintext capability requires a separate authorization and must not be used as the routine rollback.

Use the exact `BEGIN READ ONLY` catalog queries in the preceding handoff for production F4.1 before and after rollout. Save the role/table/column results, require SELECT for the public paths, zero effective anon mutation/table privileges and identical authenticated/service matrices. If an inherited or PUBLIC grant survives, report its source before changing it. Confirm representative published tenant landing, location and public offered-slot discovery with the approved publishable key through the real gateway. Use disposable identities for writes and avoid creating production smoke fixtures until separately authorized.

### Focused replay inventory for Muse

- `tests/security/manager-booking-lifecycle.local.sql`, `tests/security/staff-booking-authorization.local.sql`, `tests/security/reschedule-token-abuse.local.sql`, and `tests/security/manager-scope-concurrency.local.py` cover Manager writes, branch parity, NULL/cross-site and tenant denials, Staff assignment, delegation, grant restoration, membership races, and two different bookings competing for one slot. Run the Python proof after the transactional SQL tests on a fresh disposable project.
- `tests/security/core-public-catalog-grants.local.sql` covers effective table/column privileges, RLS and anonymous offered-slot discovery. Capture effective ACLs for authenticated and service roles before and after applying `20261215140000`. `tests/security/calendar-feed-connection.local.sql` covers client/worker storage grants and direct plaintext-write rejection. `tests/unit/calendar-feed-connection.test.ts` and `tests/unit/caldav-fetch.test.ts` cover scoped envelopes, safe failure and CalDAV compatibility.
- `tests/e2e/manager-workspace.spec.ts` and `tests/e2e/core-data-api-session.spec.ts` run as targeted Chromium specs using loopback Supabase. Include the four viewport checks, revoked JWT direct Data API denial, active-JWT delegation revocation, Manager review and persisted versions/work/readback.
- `node tests/security/core-recovery-browser.local.mjs` runs the sweep scenario against a seeded disposable build with the local cron key. `QUE_RECOVERY_PROOF_MODE=manual node tests/security/core-recovery-browser.local.mjs` requires the integrated Muse Recovery branch and fails if the manual control is absent. Reuse the existing Owner/Staff/customer acceptance, Q1/Q2, Release Validation and independent security review campaigns after the final normal sync. No broad QA campaign was duplicated in this lane.

**December 15 focused results.** The clean Supabase attempt failed during Docker image extraction when the host ran out of space and the disposable guest filesystem became read-only. On a separate Unix-socket-only PostgreSQL 18 database with Muse's mock Supabase bootstrap, 188 migrations applied and 10 failed on missing provider/extension fixture surfaces. The candidate, PR #59, the invitation and manual Recovery migrations all applied. The Manager lifecycle test exercised actual PR #59 branch hours and passed. The Staff authorization, reschedule token-abuse, anon catalog/public availability (including a time-off block) and calendar connection ACL/trigger tests passed. Both concurrent Manager proofs passed. The native harness changed only the race script's transport. The token-abuse probe keeps its unchanged behavioral assertions and now checks both audited location-aware signatures when PR #59 is present. Scope results, focused lint and the six calendar/CalDAV unit cases are separate evidence. Real GoTrue, final authenticated Chromium at 1440/1280/390/375, and Manual mode in the integrated application remain BLOCKED locally by the Supabase lab and peer landing state. Muse owns those checks after the final normal sync.

## Phase 01 advanced booking selection and location scheduling

The implementation was tested on the application tree based on `cb040baf`. The final PR merge brings in the remote contract matrix and Muse handoff via `ec64a18d`. The application, tests and migrations are byte-for-byte identical to the tested candidate. It uses the landed location-aware evaluator and keeps one serialized booking insert path. `20261215170000_booking_assignment_admission.sql` follows `20261215120000_location_scoped_scheduling.sql` and the intervening migrations in filename order. Apply the migration before switching the application to this commit. The added staff activity flag defaults to active for all existing profiles. No existing booking assignment is rewritten.

- Public single-mode bookings retain individual selection. Round-robin offers Any available and deduplicates times from eligible professionals. Collective shows the required team and forwards the team snapshot to admission. Location is part of the discovery key, submit payload and idempotency fingerprint. Changing it clears the selected time. Existing location-less and single-location fallback still use the resolver.
- Operator booking uses the same slot authority and serialized admission. Owner and company Managers can use eligible individuals or automatic round-robin. Location Managers cannot choose or generate an assignment outside their recorded location. Staff can book only their own professional profile and cannot use collective services to admit another participant. Collective admission rejects a changed team and persists every participant. The existing fairness function ranks only professionals who can actually fulfill the instant. Slot locks and the final offered-set check run before persisting.
- Owners can set, edit and delete weekly business-hour overrides in Locations and manage scoped weekly professional hours in Availability. A deleted override returns to its documented fallback. Staff can still edit their own unscoped defaults. Database policies restrict location-specific mutations to Owners, and a scoped write check serializes and rejects overlapping professional hours.
- Schema type definitions were updated for the changed tables, column and RPC signatures. The public booking uses active professional records. Activation controls are outside this change.

### Reproduce verification

The isolated GoTrue/PostgREST/Supabase stack replayed all 199 migrations. The new migration explicitly removes client EXECUTE grants supplied by Supabase defaults on the internal serialized booking function and both offered-set predicates. The existing external wrappers retain their grants.

- **PostgreSQL** — Five proofs passed on real disposable Supabase. Run `tests/security/booking-assignment-admission.local.sql`, `tests/security/location-scoped-scheduling.local.sql`, `tests/security/operator-booking-admission.local.sql`, and `tests/security/pr48-operator-decisions.local.sql`. Then run `python3 tests/security/booking-assignment-concurrency.local.py` with disposable loopback `PGHOST`, `PGPORT`, `PGUSER`, and `PGDATABASE`. The race confirms the competing request reaches the lock before releasing the first, then reads back the sole booking. The older `admission-hardening.local.sql` probe failed before its behavior cases because it references the 16-argument internal RPC signature removed by the landed location migration. Its assertions were left in place.
- **Chromium** — One composite journey passed against a Node 22 production build and real local Supabase through the project's same-origin loopback proxy. It verified public branch switching and collective booking, Owner location hours and location-specific professional hours, and actual Owner, location Manager and Staff admissions followed by database readback. Run `bunx playwright test tests/e2e/owner-availability.spec.ts --project=standalone-env --no-deps --grep 'public booking persists'` with the loopback app, Supabase URL and local service role configured.
- **Static gates** — Production build, changed-file lint and scope guard passed. TypeScript has 166 diagnostics on both the pre-change tree and the candidate. Of the 12 focused Vitest assertions, 11 passed and one legacy assertion failed because it requires the removed `as never` cast for the typed availability RPC. Automated approval rejected changing the existing contract assertions. The typed call and behavioral proof remain in place, and the unit failure is open pending approval to update its oracle.

No production migration, deployment, or production data access took place.

## Phase 01 security boundary closeout

PR #55 was already merged into `21b9d1ed5c6d6dfc2f4e505ef2248a4d295985e4`. The approved booking test repairs and this closeout are a follow-up from that commit. No existing SQL security assertion was removed. The admission-hardening probe now resolves the current four location-aware signatures. The obsolete type-cast assertion was replaced with an exact RPC call and response check.

1. **High impact — authenticated administrator assurance.** Existing super-admin RLS and RPC checks used role membership independently of the app's AAL2 middleware. On the disposable catalog, 109 policies across 71 public tables refer directly to the role. They include tenant and booking data, audit and operational data, integrations, settings, and editorial and partner controls. The authenticated callable security-definer inventory included direct admin monitoring and maintenance RPCs, governed page and embed mutations, and permission readers. The counts are direct references. Transitive callers through authorization helpers are covered by the same request boundary. To reproduce the inventory, query `pg_policies` with `schemaname='public' AND concat(qual,with_check) ILIKE '%super_admin%'`. Join `pg_proc` to `pg_namespace` and filter `public`, `prosecdef`, `prosrc ILIKE '%super_admin%'`, and effective authenticated EXECUTE. Cross-check RLS against `public.user_roles` and `has_role` / `has_permission` consumers.
2. **Catalog integrity and privacy — effective anonymous grants.** The effective SQL checks include inherited and PUBLIC grants through PostgreSQL privilege predicates for relations and columns. The added checks verify the anon role cannot create objects in the public schema or exercise owner DDL on any of the five tables. The read-only catalog and public offered-slot flow work through the real gateway. Existing authenticated SELECT and service CRUD grants pass. The restoration SQL names only anon as the revoke target. There was no grant change in this closeout.
3. **Credential confidentiality — external calendar feeds.** Create seals credentials server-side with AES-256-GCM and tenant/feed-bound AAD. Sync and writable CalDAV reads use service-role ciphertext and the same server-only opener. Existing negative cases cover absent keys, legacy plaintext, unsafe URLs and cross-scope copies. The new unit test requires the exact sanitized error for malformed or altered envelopes. Owner Data API probes deny URLs, usernames, passwords, ciphertext and provider error text while the safe projection succeeds. The sync and write-back failures use generic feed error messages or identifiers. Existing feed ACL and CalDAV transport tests pass. No external calendar provider was contacted.

### Migration and assurance contract

Apply `20261216100000_postgrest_super_admin_assurance.sql` after the already-merged `20261214121000_core_data_api_security.sql` hook installation and the rest of the ordered migration chain. It replaces only the hook body. PostgREST establishes verified JWT and routing GUCs before calling the hook. The check reads the caller's live database role assignment and fails closed on missing, AAL1 or unsupported assurance for any authenticated super admin. A platform admin who also owns a company still needs AAL2 for tenant Data API work. Non-platform Owner, Manager, Staff, anon and service requests retain the existing policy. The two exact boolean RPC routes used by pre-MFA application discovery remain available to active sessions. GoTrue MFA endpoints remain separate. The tested Data API with this hook installed has no direct AAL1 super-admin path. Production is unchanged and uninspected. Before release, verify the database-scoped `pgrst.db_pre_request` setting and real gateway denials after reload. Other database ingress requires its own boundary review.

### Reproduction

Run the SQL proofs `tests/security/postgrest-super-admin-assurance.local.sql`, `tests/security/admission-hardening.local.sql`, `tests/security/core-public-catalog-grants.local.sql`, and `tests/security/calendar-feed-connection.local.sql` with ON_ERROR_STOP on fresh disposable Supabase. Run `node tests/security/postgrest-super-admin-assurance.local.mjs` with the loopback URL, disposable publishable and service keys, and `QUE_TEST_ADMIN_PASSWORD` for the seeded local admin. The test uses genuine GoTrue AAL1 and TOTP-verified AAL2 tokens, verifies tenant and RPC denial, and independently checks that attempted role promotion leaves no row. It also checks the real calendar projections and anonymous offered slots. The existing focused Chromium booking and location journey exercises the unaffected Owner, Manager, Staff, and public flows.

Generated a scratch TypeScript schema snapshot from the real Supabase stack with `supabase gen types typescript --local --schema public`. It confirms the encrypted-calendar column and scheduling contracts. This migration changes an internal function body without changing any SQL types or signatures. No generated repository types were changed. No production data, provider configuration, deployment, or PR merge was performed.

Final disposable replay results: four SQL suites passed, the direct gateway/native MFA proof passed, the focused Chromium journey passed, and 15 unit cases passed. Compared with `21b9d1ed`, TypeScript reported 166 diagnostics before and after, with 0 added and 0 resolved.

## Phase 01 final Core closeout

PR #63 was synchronized by a normal merge with `c3ca7f92`, which includes Muse PR #67. PR #68 remained open at verification. The existing AAL2 migration and approved booking test repairs were preserved. The full disposable replay applied 201 migrations and confirmed the database-scoped authenticator setting `pgrst.db_pre_request=public.enforce_active_session`.

The real gateway proof signs in a seeded administrator with GoTrue, verifies both exact boolean discovery RPCs at AAL1, and sees 403 from the protected table and privileged RPC routes. Native TOTP step-up yields AAL2 and permits both an authorized tenant read and the privileged diagnostics RPC. Revocation denies the same AAL2 token. The gateway and SQL proofs also cover ineffective request-header spoofing, unsupported or missing assurance, tenant denial, self-promotion denial, and service-role compatibility. The two read-only RPC names are the only exceptions. The hook is shared by direct table and RPC routes. The disposable catalog and credential probes verify anonymous DDL and effective grant limits, actual public slot discovery, and denial of calendar connection fields, ciphertext and provider error details. Production configuration and other ingress were outside the proof.

`20261216110000_preserve_released_waitlist_location.sql` follows the branch evaluator and manual Recovery migrations. The sweep and manual paths now check the existing authoritative offered set with the cancelled booking's recorded branch. The existing recorded-booking relationship supplies branch scope without a second location field on waitlist entries. Legacy waitlist entries stay service-scoped and released bookings with a NULL location retain existing location derivation. The public token path rechecks the released booking's tenant, service and staff preference, shows its recorded branch, and passes the original branch and professional assignment to serialized admission. The offer lock, refill idempotency key, expiry and cancellation semantics remain in their existing paths.

The location SQL regression sets different branch hours and exercises both offer entry points when the released branch is closed and the other branch can offer the same time. Existing SQL validates unauthorized and cross-tenant denial, legitimate matching offers, expiry, replay, cancellation capture, and the offer lock contract. Both manual and sweep Chromium journeys used two pages to accept the same offer concurrently and independently read back one confirmed booking at the recorded branch. The integrated Owner/Manager/Staff and public scheduling journey also passed. Run the real gateway proof with `node tests/security/postgrest-super-admin-assurance.local.mjs` and the two Recovery browser modes with `QUE_RECOVERY_PROOF_MODE=manual` and `QUE_RECOVERY_PROOF_MODE=sweep` against an authenticated disposable app.

Thirteen focused SQL suites and the concurrent round-robin admission proof passed. The additional legacy `fault-precedence.local.sql` probe stopped with `slot_not_offered` in its direct-admission fixture, before the waitlist cases. No assertion was weakened. The complete generated schema snapshot confirms the existing released-slot relationship and the admission signature, allowing removal of the old admission cast. The new Recovery helper is internal and adds no client type requirement. Compared with synchronized main, TypeScript had 166 diagnostics before and after with zero added or resolved. Full lint and the Node 22 production build passed.

The gateway also refused AAL1 on the privileged RPC's GET path and via the GraphQL gateway alias. Final full Vitest run with GNU tar and two workers: 4,112 passed, 0 failed, 9 skipped. Earlier full runs hit the host's BSD tar option mismatch and two property-test timeouts during concurrent build and type checks. The final lint, build, browser and scope runs completed successfully.

## Phase 01 final transaction hardening

PR #63 incorporates main `10a6f7d1` including #67 and #68. The existing disposable database stops at migration `20261216110000`. No migration or reset commands, full SQL suites, or release gates were run.

Two independent entries targeted one released booking. PostgreSQL reported a real deadlock. The manual session waited on the sweep's advisory lock while retaining the released row. The sweep waited on that row's owning transaction. The pending `20261216110000` migration now makes manual Recovery lock the entry, source booking, slot advisory key, and released row in that order. After waiting, it rechecks release state, the clock, and the immutable slot identity. Existing reminder, replay and location logic continues behind the lock. The retained `recovery-offer-concurrency.local.py` fails on the old public definition. Its optional `--candidate` installs the candidate as a session-local copy only. That proof observed the manual waiter, then read back the sweep as winner, a `slot_not_open` manual response, exactly one notified entry, one reminder, and one linked release claim.

Run `booking-assignment-concurrency.local.py` using the existing local PG connection. Seventeen independently observed races passed. Single and round-robin admissions each persisted one booking. Public beat operator for the occupied slot. Collective beat single-professional contention and kept both participants. Identical admission identity replay returned the same ID. Same key with a different professional and time was rejected with the idempotency contract. The monthly cap admitted only one of two distinct times. A service-roster edit denied admission with no row. Confirm beat cancel and reschedule. Cancel beat reschedule and wrote one cancellation work row matching its event. Complete beat no-show. The losing mutations hit the expected version conflicts. Same-actor operation replay kept one event. Manager membership removal, Staff membership removal, Staff unlink and delegated-grant revocation denied the competing operation with no new event or version change.

The optional `--operation-collision` assertion reproduced a raw `booking_lifecycle_events_operation_id_key` uniqueness error across two different bookings on the installed schema. Readback showed one event and the losing booking unchanged. An overlapping local transaction migration and harness were present in the shared worktree and are outside this tested commit. Muse needs to reconcile those changes and rerun the retained collision assertion against the integrated candidate.

Remaining focused cases for integration include opposing winner orders, distinct authorized operators and cross-actor operation identity, midnight buffers, admission versus staff edit, Manager location-scope edits, cross-tenant concurrency, refill versus public/operator admission, expiry/requeue versus acceptance, and capture versus sweep. The previously reported CI port collision and fault-precedence fixture stay with Muse.
