# Handoff — muse-frontend: Phase 01 CORE completion

Date: 2026-12-02. Author: Muse (frontend lane, owner-approved Path 2 exception
to the backend-only boundary, for this branch only).

## Branches and base

- Starting branch: `codex/phase01-staff-customer-29`.
- Base SHA (as instructed): `282b51e5f171203d9349a936432b511dd406cb42`.
  The branch was branched from this exact SHA; its first commit's parent is
  this SHA and the merge-base with the Codex branch is this SHA.
- **Base drift, flagged:** at verification time the remote tip of
  `codex/phase01-staff-customer-29` was `0a4f8a6b74625a7dd05b063b601092fd4dad3aa6`,
  exactly one commit past the pinned SHA — `0a4f8a6b` "Record actor-level
  Phase 01 workflow verification", docs-only (+28 lines in
  `docs/handoffs/codex.md`). The pinned SHA is its parent. This branch
  therefore diffs against the Codex branch by only its own commits plus
  that one docs commit, which merges trivially after Codex's branch.
- New branch: `muse/phase01-core-completion`, worktree
  `/opt/quesystem2-muse-frontend` on the QueSystem2 host.
- Commits on this branch, in order:
  1. `78d20b31` — scope declaration (`.scope/muse.json`, type `mixed`,
     Path 2 frontend lane; see "Scope" below).
  2. `edb8f236` — Slice B: staff self-service on the complete assignment model.
  3. `94a72688` — Slice A: React #418 fixes on public/tenant routes.
  4. Pins commit — four superseded test pins resolved in-branch.
  5. Final commit — the three Slice B test pins the battery surfaced,
     the loader-data type fix in `u.$slug.tsx`, the Slice G crosswalk
     reconciliation and this handoff (see git log for its SHA).
- No merge to main, no production deploy, no force-push, no production data
  touched. All live verification ran against a branch preview
  (`build:staging`, port 3221) backed by the **staging** database with
  disposable tenants/actors.

## Scope declaration

`.scope/muse.json` declares type `mixed` (the registered type used by the
WS32/34/38/39 precedent) with an ownerNote naming the Path 2 frontend lane:
public booking + customer experience, staff self-service assignment-model
fixes in the staff-portal/flow-view/today-schedule/customers functions,
Core verification fixes only where reproduced against staging, `tests/**`,
this handoff and the crosswalk reconciliation. No Phase 02 CMS work, no
Phase 03 work, no migrations (none proved necessary), Stripe untouched.
The scope guard passes on the full branch diff (see Battery).

Note: Codex's handoff asked the scope owner to register two lane types
(`phase01-dashboard-ui`, `phase01-staff-customer-ui`). That registration
request is still pending to the scope owner; this branch did not action it
and did not weaken the guard.

## Per-workstream verdicts

### Slice A — Public booking & onboarding: PASS

Three distinct React #418 hydration mechanisms were reproduced against the
production build on direct entry and fixed:

1. **Tenant pages** (`/u/:slug`, `/u/:slug/book`, `/u/:slug/login`): the
   tenant layout read its theme only through `useQuery(["tenant-theme"])`
   whose loader-seeded cache entry is never dehydrated, so SSR rendered
   `BrandStyle` + `SupportChatWidget` and the client's first render had
   neither. Fix: the layout loader returns `{ theme }` and the query uses
   it as `initialData` (`src/routes/u.$slug.tsx`).
2. **Root 404**: the router had no `defaultNotFoundComponent`, so the
   client replaced the rich SSR 404 with TanStack's plain paragraph; and
   the vanity `$slug` route was the only slug route without its own
   `notFoundComponent`, so its head/body diverged. Fix: extracted
   `src/components/not-found.tsx`, registered it in `src/router.tsx`,
   added a route-local `notFoundComponent` to `src/routes/$slug.tsx`.
3. **Tenant login**: the tenant tree's only `ssr: false` route; nested
   under the SSR layout its outlet boundary flushed complete-but-empty
   and the client filled it during hydration. Fix: SSR enabled
   (`src/routes/u.$slug.login.tsx`); the component is SSR-safe (all
   browser APIs are in effects/handlers).

Regression coverage: `tests/e2e/public-hydration.spec.ts` (3/3 passing
against the branch preview): book page direct entry + reload at
1440x900 and 390x844 with service -> provider -> day selection working,
tenant home + login error-free with the login form present in SSR HTML,
unclaimed slug renders the app 404 without hydration errors.

Fresh-tenant end-to-end (all in Chromium against the branch preview,
verified in the staging DB): UI signup -> onboarding wizard -> company
`mf-fresh-studio` persisted with owner membership -> service
"MF Signature Cut" created via the owner UI -> staff profile created ->
owner explicitly saved Mon-Fri 09:00-17:00 availability (5 DB rows) ->
provider assigned to the service (persisted `assigned_staff_ids`) ->
visitor completed a real booking: persisted row with the correct tenant,
service, provider, company-local start (2026-12-03 09:00 UTC, the
provider's window start), status `pending` with a confirm deadline,
`operation_version` 1, no payment taken.

Observation (not changed in this branch): the visitor success screen says
"CONFIRMED / You're booked" while the persisted status is `pending`
(awaiting confirmation in the Core loop). The state machine is correct;
the copy belongs to the dashboard/customer lane owner's judgement.

### Slice B — Staff/team/authorization: PASS

Root defect: staff self-service reads and mutations filtered on the
primary `staff_id` alone, contradicting the D7/WS33 parity rule (a staff
member acts on bookings where they are primary OR in
`assigned_staff_ids`) that the RLS policy and the bookings mask already
implement. This also answers Codex's handoff question: yes,
`listMyAssignedBookings` must use the complete model — it now does.

Changes: new pure module `src/lib/booking-assignment.ts`
(`staffAssignmentOrFilter`, `isBookingAssignedToStaff`, fail-closed);
`listMyAssignedBookings` and the `updateMyAssignedBookingStatus`
ownership pre-check in `staff-portal.functions.ts`; all eight booking
queries in `getStaffFlowView` (`flow-view.functions.ts` — these run under
the service role, so the filter is the boundary); the customers own-scope
query (`customers.functions.ts`); the today schedule's staff fetch and
customer-name rule (`today-schedule.server.ts` / `today-schedule.ts` —
secondary assignees are unmasked, unrelated staff stay masked, owner path
unchanged). Regression tests: `tests/unit/booking-assignment.test.ts`
plus updated source pins; focused run 204/204.

Live proof (staff-a = Rachel Kim's profile, Acme tenant): a James-primary
booking with Rachel added to `assigned_staff_ids` appeared in staff-a's
bookings; a James-only booking stayed hidden; removing Rachel from
`assigned_staff_ids` removed the booking on the very next load
(revocation immediacy at the read boundary; the mutation path shares the
same ownership helper and is unit-tested). Staff availability is
own-profile only in the portal; cross-staff denial rests on the same
server-function guards and RLS verified in earlier rounds. New-staff
availability is explicit: the fresh tenant's new profile had no hours and
was not bookable until the owner saved them (Slice F evidence); the Team
page states this rule in its own copy.

### Slice C — Customer self-service: PASS with one recorded gap

Verified live on the fresh tenant: the visitor registered, used
"Link booking account" on the tenant account page, and the booking
appeared in history with `customer_account_id` persisted (persisted
readback in DB). The customer then confirmed the pending booking from the
booking token page: status `pending -> confirmed`,
`operation_version` 1 -> 2, `booking_lifecycle_events` row with
`actor_kind = customer_token`.

GAP (recorded, not fixed here): the tenant account page
(`u.$slug.account.tsx`) exposes history and link/unlink only — no
confirm/reschedule/cancel actions. Customer booking actions exist solely
on the token page (`u.$slug.booking.$token.tsx`). Whether the linked
account should also carry actions is a product call for the owner/Codex
lane. Customer token reschedule was not re-exercised this round;
unrelated/unlinked/cross-tenant denial rests on the account-binding
guards and RLS verified in earlier rounds plus this branch's unit pins.

### Slice D — Calendar/Home/lifecycle: PARTIAL PASS

Verified live: owner confirm and cancel from the booking drawer
(pending -> confirmed v3 -> v4, confirmed -> cancelled v4 -> v5, both
with lifecycle events, actor_kind operator; the cancel flow requires a
reason and states consequences before acting); the booking History in
the drawer shows the full transition chain; owner Home's day count
matched the authoritative DB count for the company day (1 booking on
2026-12-02); Home is company-local ("Next confirmed appointment: Friday,
December 4 at 10:00"); the bookings list cap is surfaced honestly
("Showing up to 100 bookings. More may exist."). Staff queue surfaces
were exercised in Slice B.

Not completed this round: a full create -> confirm -> reschedule ->
cancel -> complete -> no-show sequence in one sitting, reschedule via
the drawer (the `OperatorReschedule` control is wired with the row's
`operationVersion` and a stale handler — source-verified only), and not
every calendar view (Day/Week/Month/3-day/Team Timeline/Agenda) was
exercised; earlier rounds hold part of this evidence and the crosswalk
row stays "Partially implemented" accordingly.

### Slice E — Recovery & waitlist: PASS on causality, with two defects recorded

Verified live (Acme): owner cancelled a confirmed booking (v4 -> v5,
reason recorded). Within minutes the recovery sweep had recorded a
waitlist offer for the matching waiting entry (status `notified`,
`offer_expires_at` 15 minutes out, `offered_booking_id` = the cancelled
booking). A staged offer for a second waiter was accepted on the public
`/waitlist/:token` page and created a **confirmed refill booking in the
exact released slot** (2026-12-05 15:00 UTC, same staff). The owner
waitlist panel renders exactly the six-field projection
(`id, customer_name, service_id, status, offer_expires_at, party_size`)
— no contact details, no `notify_token` — and labels notified offers
"Offer recorded". The Recovery page is owner-only and read-only and says
so. No delivery of any offer/notification is claimed anywhere: delivery
is Phase 03.

Defects recorded for the owner/Codex:
1. The automatically recorded offer carried an **empty `notify_token`**,
   so its acceptance link could never be used; its expiry also lapsed
   without a status transition (still `notified` hours later).
2. `createWaitlistOffer` has **no UI caller** in this tree: offers arise
   only from the automated sweep; an owner cannot create one manually
   from any shipped surface.

### Slice F — Services/hours/locations/availability: PASS

Verified live on the fresh tenant (owner UI throughout, DB readback
after each step): service create/edit/activate, staff profile creation,
staff assignment to a service, weekly availability (Mon-Fri 09:00-17:00
persisted), one-off override form present on the same surface, Locations
route loads with its create entry point (location CRUD itself not
exercised). Public slot discovery and real admission changed with the
configuration (no slots before availability existed; booking admitted
after). Plan limits: **no staging tenant held a subscription**, so no
live cap existed; with a Free subscription fixture assigned to the
disposable tenant (plans.max_services = 3), services 2 and 3 were
created and the **4th was refused** — exactly 3 service rows persisted.
Tenants without a subscription have no plan contract to enforce; nothing
was fabricated to fill that gap.

### Slice G — Core business-operation records: PASS (reconciliation), blockers recorded

`docs/product-phase-crosswalk.md` Phase 01 rows reconciled to this
branch's evidence (10 rows updated: public booking, Home, calendar,
availability, services/team/locations/onboarding, customer binding,
lifecycle, recovery/waitlist, privacy, payment records). Owner Home
states "Collected revenue is unavailable. This workspace has no usable
settlement source." — no figure is fabricated. Subscription and plan
records were verified through the Slice F cap enforcement.

EXTERNAL BLOCKER (unchanged, owner-held): Stripe is parked by owner
decision — migration `20261125061000` stays unapplied and checkout fails
closed with the deferred message. Any proof needing live payment
credentials (charges, deposits, card-on-file, refunds, payouts,
settlement, revenue) cannot be produced without the owner un-parking
Stripe and supplying credentials. The owner's three deferred items from
2026-11-30 (SMTP placement/gate 7, two GitHub PAT revocations, OpenRouter
confirmation) were not touched.

## Obsolete test pins resolved in-branch

Baseline on the base SHA had 4 failing unit tests, all source-text pins
superseded by later contracts; each was updated with the reason recorded
in the test itself, and the behaviour contract preserved in its new form:

1. `dashboard-ui-fixes` — book page no longer hardcodes the retired
   Phase-C accent `#3e63dd`; it injects the tenant accent via
   `BrandStyle`/`DEFAULT_TENANT_ACCENT`. Pin now asserts that mechanism
   and that `#3e63dd` is absent.
2. `design-contract-computed` — calendar chips format with
   `rangeTimezone` (`data?.timezone ?? companyTimezone`); pin updated to
   the current call, negative assertion unchanged.
3. `display-followup` — the inline locale options became the
   `formatBookedAt` helper (`timeZone: timezone ?? "UTC"`); pin updated.
4. `home-architecture` — Home typography follows WORKSPACE-DESIGN
   (typography v2.3): display 30px, heading 18px (was pinned to the
   superseded 46/23 scale).

The final battery then surfaced three more pins of the Slice B change
itself — assertions of the exact primary-only filter the slice replaced.
Each was updated to assert the new contract, with the reason recorded
in the test:

5. `bookings-privacy-boundary` "verifies own-assignment before calling
   either RPC" — now asserts the pre-check selects
   `id, staff_id, assigned_staff_ids` and applies
   `isBookingAssignedToStaff(owned, staff.id)`.
6. `bookings-privacy-boundary` "listWorkspaceCustomers reads bookings
   through the service-role D7 projection" — the staff-scope assertion
   now expects `.or(staffAssignmentOrFilter(staffId))`; all other
   assertions (service-role client, D7 mask, no token) unchanged.
7. `customers` "scopes staff to their own appointments" — same
   staffAssignmentOrFilter update.

## Browser verification environment

Playwright Chromium (`chromium-1194`) against a `build:staging` preview
of this branch on port 3221 (separate from the shared staging service),
backed by the staging database. Actors: fresh owner
`mf-fresh-1796209014102@test.lovable.dev` and its disposable tenant
`mf-fresh-studio` (company id `5f88046f-468f-45d0-8148-f5e58cda5bcc`);
seeded staging personas owner-a / staff-a / customer-a @test.lovable.dev
(Acme Studio); a registered visitor account for Slice C. Viewports
1440x900 and 390x844. After important actions the authoritative DB state
was read back with psql (rows, `operation_version`,
`booking_lifecycle_events`, waitlist rows) — no outcome rests on a toast.

Environment note: the app's auth brute-force guard (5 attempts per
email+IP per 15 minutes, fail-closed) tripped repeatedly during
verification because all browser sign-ins share one IP; sessions were
batched per actor per window accordingly. The guard behaved exactly as
designed; it is also why several journeys were run as single sessions.

## Battery

Run on the final branch tree (2026-12-02), base for comparison =
`282b51e5` baselines measured at Step 0:

- **Scope guard**: `SCOPE_DECLARATION=.scope/muse.json bun run
  check:scope` — OK: 27 changed paths, 27 in scope, 0 human review,
  0 violations (re-run after the final commit; the count grows by the
  handoff/pin/type-fix paths, all inside the declared lane).
- **Canonical suite** (`bunx vitest run tests/unit`): **3946 passed /
  0 failed / 9 skipped (3955 tests, 284 files)** vs the base baseline
  3928 passed / 4 failed / 9 skipped (3941). All four baseline failures
  resolved in-branch (above); +18 passing tests are this branch's new
  coverage.
- **tsc** (`bunx tsc --noEmit`, compared by error SITES per the repo
  convention): **176 sites, identical to the base baseline; zero added,
  zero removed.** During the round a transient +1 (TS2339 on the Slice A
  loader-data read in `u.$slug.tsx`) was found by this diff and fixed
  with the codebase's `useLoaderData() as {...}` idiom before the final
  run. One baseline line (`landing.tsx` TS2786) pairs with a TS2604 at
  the same site in both runs — a duplicate-line counting artifact;
  `landing.tsx` is untouched by this branch.
- **Staging build** (`bun run build:staging`): exit 0.
- **Playwright (committed spec)**: `tests/e2e/public-hydration.spec.ts`
  3/3 passed against the final build's preview. The slice verification
  journeys (fresh-tenant onboarding + visitor booking, Slice B
  assignment visibility/revocation, Slice C link + token confirm,
  Slice D drawer confirm/cancel, Slice E waitlist acceptance, Slice F
  plan cap) were run as one-off Playwright scripts against the same
  preview with DB readback after each action; they are recorded above
  with their evidence and were removed from the tree after use (they
  depend on the disposable fixtures they created, so they are not
  repeatable committed specs).

## Remaining blockers / owner actions

1. Stripe-dependent financial proofs — owner must un-park Stripe and
   supply credentials (external blocker; everything not depending on
   them is done).
2. Waitlist defects (Slice E): the automated offer path must mint a
   `notify_token` and lapse expired offers; a manual offer action has no
   UI caller — both sit in backend/Codex surfaces, not this lane.
3. Tenant account page carries no booking actions (Slice C gap) —
   product decision for the owner/Codex lane.
4. Visitor success-screen copy says "CONFIRMED" for a `pending` booking
   (Slice A observation) — copy decision for the lane owner.
5. Codex's scope lane-type registration request remains pending to the
   scope owner (not actioned here).
6. The owner's 2026-11-30 deferred items (SMTP/gate 7, PAT revocations,
   OpenRouter) remain owner-deferred and untouched.
