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
  check:scope` — OK on the final committed diff: 24 changed paths,
  24 in scope, 0 human review, 0 violations.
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

---

## FOLLOW-UP ROUND — 2026-12-02 (owner-approved; same branch, on top of e4e093aa)

Three commits: `f7046a1b` (waitlist token mint), `aac8bd4c` (success
copy follows persisted status), `a8403f98` (readback isolated to keep
the A9 invariant). All live proof on the branch preview (build:staging,
port 3221) against the staging DB with disposable tenants/actors; DB
readback after every important action. Production untouched; no merge.

### Item 1 — Waitlist auto-offer empty notify_token: FIXED, PASS

Root cause: the bearer token was minted ONLY at join time
(`joinWaitlist`, src/lib/workflows.functions.ts). The sweep's offer
step built the acceptance URL from the entry's stored token and used
`""` when it was falsy; the `offer_waitlist_slot` RPC never touches
notify_token, and the column is nullable with no default — so any
entry created out-of-band (legacy rows, SQL fixtures) got a born-dead
offer whose reminders carried `accept_url: ""` (the staging DB holds
~187 such historical reminder rows on one entry, one even marked
sent). Fix (confirm-release.server.ts, sweep step 6): when the matched
entry lacks a token, mint one (same generation as join) and persist it
BEFORE the RPC claim; if the persist fails, record an error and skip
the offer — never claim a dead one. Regression tests (3 new in
tests/unit/confirm-release-waitlist.test.ts) cover tokenless-mint +
end-to-end accept, persist-failure, and expiry/reopen; the mint test
was verified to FAIL on the pre-fix code. Live proof: visitor booking
2b3ee01f (Acme, Rachel Kim, Sat 2026-12-05 15:00) → owner dashboard
cancel with reason (v2) → branch sweep offersMade=1 → tokenless entry
129b5fd6 (notify_token was NULL) became `notified` with a minted
32-hex token, offer_expires_at +15 min, reminder accept_url ending in
the token → /waitlist/<token> rendered the real offer → accept →
entry `booked`, released_slot `filled`, refill booking 1ee14102
CONFIRMED in the exact released slot. Token-carrying entries are NOT
rotated (proven in item 2: token f2f2… unchanged by the offer).

### Item 2 — Offer expiry transition: MECHANISM PROVEN LIVE, PASS (no code change needed)

Round 1's "no transition" reading was a misobservation. The
transition exists and is persisted: sweep step 3 expires a lapsed
offer (entry notified → waiting, offer fields cleared, released_slot
re-opened/closed by outcome) and the lapsed offer's waitlist_offer
reminder is cancelled at dispatch by the F15 staleness check
("waitlist offer no longer live") — that cancelled reminder row is the
durable audit record. Why round 1 saw "still notified hours later":
with a 15-minute hold and a 5-minute sweep cadence the expired offer
was immediately re-offered to the same oldest waiter, so the entry
read as continuously `notified` (the staging sweep journal shows
offersExpired:1 + offersMade:1 paired in the same pass, repeatedly).
Live proof on a staged fixture (entry a0fad1c7, window covering
2026-12-05 10:00): owner cancel of booking 62d6a221 → sweep offer
(notified, token unchanged) → a direct visitor booking took the
offered slot (offers do not reserve; booking e0a4d630) → expiry
compressed into the past → branch sweep reported offersExpired:1,
releasedSlotsClosed:1 → entry back to `waiting` with offer fields
NULL, released_slot `closed`/`rebooked`, the offer's reminder row
`cancelled` (F15). A regression test for the expiry transition +
slot re-open was added alongside item 1's tests. Note: the accept
path also transitions a lapsed offer on an accept attempt, and
getWaitlistOfferByToken computes liveness at read time — display was
never the issue.

### Item 3 — Slice D completion: PASS

On a fresh disposable tenant (FU Fresh Studio, created via UI signup
→ onboarding; service FU Cut, provider FU Provider, Mon–Sat 09:00–
17:00 availability, service assignment — all UI-created, DB-verified):

- Full lifecycle on booking B1 (d7a7813d), every step via the OWNER
  DRAWER with DB version + lifecycle-event readback: create (visitor,
  pending v1) → drawer Confirm (v2, operator event) → drawer
  Reschedule 10:00 → 11:00 (v3, confirmed→pending — the drawer states
  "Moving a confirmed booking makes it pending confirmation", and the
  persisted event matches) → drawer Cancel with reason (v4,
  pending→cancelled). The drawer's History section renders the chain.
- Complete + no-show: B2 (49b5c370) confirm → completed (v3); B3
  (a3813ebf) confirm → no_show (v3), via the bookings-list status
  controls, events verified.
- Cross-surface after reload: Bookings list states; Calendar DAY view
  for Dec 11 shows all three with correct terminal states under the
  FU Provider lane; WEEK and AGENDA contain them; MONTH shows the
  Dec 11 cell entries; TEAM TIMELINE anchored on Dec 11 shows the
  provider lane with 11:00/13:00/14:00; 3 DAYS renders clean. All six
  calendar views exercised, zero console errors. (View-switching from
  Agenda resets the calendar anchor to today; from Day it carries —
  noted as a minor UX inconsistency, not a data defect.)
- Home "booking trends" figure TRACED AND PROVEN: derivation =
  getHomeReporting (reporting.functions.ts) — cohort key
  bookings.scheduled_at in company-local days, current7 = reference
  date −6d..date, previous7 = the 7 days before, statuses = the five
  lifecycle statuses (cancelled/no_show stay in the cohort), read cap
  5000 with an honest "unavailable" render when capped. Controlled
  fixture (7 SQL-staged bookings: 3 in current7, 2 in previous7, 2
  outside probes) → Home renders "3 current · 2 previous · +50%",
  exactly the SQL count under the rule; the daily inspector matched
  too (2026-12-02: 1; 2026-11-25: 0). Round 1's mismatch was a
  counting-rule difference, not a fabrication. No fix needed.
- Mobile pass at 390×844 (FU owner, fresh navigation + reload):
  Home, Bookings, Calendar — no horizontal overflow
  (scrollWidth == innerWidth == 390 on all three), content present,
  zero console errors.

### Item 4 — Slice B retry (staff mutation click-through): PASS — probe artifact, diagnosed

Round 1's "drawer hang" was a probe artifact, in three compounding
parts, each reproduced and identified this round: (a) the staff
surface has NO drawer — the staff queue uses inline actions, so
drawer-targeted probes could never land; (b) the fixed cookie-consent
dialog (role=dialog, z-100, bottom) intercepts pointer events over
controls near the viewport bottom — Playwright's click log names it
verbatim as the intercepting subtree on the dashboard bookings page;
(c) two token/dashboard flows gate on native window.confirm(), which
headless probes auto-dismiss (token-page cancel, u.$slug.booking.
$token.tsx:164). The product interactions themselves are sound.
Live proof: staff-a signed in → /staff queue → "Confirm appointment"
on booking 215e9a4f (Dec 4 09:00, Rachel Kim primary) → card flipped
to Confirmed with "Appointment updated.", DB status confirmed,
operation_version 2→3, lifecycle event pending→confirmed
(actor operator). No product code change was needed; no regression
test is warranted for a probe-side cause.

### Item 5 — Slice C completion: PASS; account-page actions recorded as an owner product decision

On the populated linked customer (customer-a ↔ Acme):
- Fresh linked booking created while signed in (ed755a70; the
  account link attached automatically, management_token issued).
- Token page RESCHEDULE: Dec 5 14:00 → 14:30 (v1→v2, event
  pending→pending, actor customer_token); the offered-times list
  correctly included the booking's own current slot (reschedule
  self-exclusion).
- Token page CONFIRM: v2→v3 (pending→confirmed, customer_token).
- Token page CANCEL: v3→v4 (confirmed→cancelled, customer_token) —
  gated by a native confirm() (see item 4).
- UNLINK on /u/acme-studio/account: inline two-step confirm →
  customer_accounts row deleted, both tracked bookings'
  customer_account_id set NULL (appointments stay booked, as the UI
  copy states), account page reads immediately reflect the unlink.
- RE-LINK: new customer_accounts row (bd61bad6…); the account's full
  Acme history re-associated (8 bookings listed, including the two
  tracked rows now carrying the new account id).
- ACCOUNT-PAGE ACTIONS — OWNER PRODUCT DECISION (no contract
  invented): the tenant account page remains read-only history +
  profile/2FA + link management. The session-authenticated customer
  contracts are read/bind only (listMyCustomerBookings,
  bindCustomerAccount, unbindCustomerAccount,
  hasMyCustomerAppointmentContext — src/lib/customer.functions.ts);
  every booking ACTION (confirm/reschedule/cancel) is
  management_token-based on the token page. Wiring actions into the
  account page would require a NEW session-authenticated mutation
  contract (authorization model: session user ↔ customer_account ↔
  booking ownership; version-checked mutations mirroring the token
  RPCs). That is a product surface decision for the owner: build the
  session contract, or keep actions token-only and say so on the
  account page (today the page does not explain why actions are
  absent).

### Item 6 — Slice F completion: PASS

On FU Fresh Studio: LOCATIONS CRUD via the owner UI, DB-verified at
each step — create "FU Downtown" (address/phone persisted, active) →
edit rename to "FU Downtown Edited" (persisted) → remove (row count
0). TIME OFF: created for FU Provider, 2026-12-12 00:00–23:59 (UTC),
via Team availability → staff_time_off row persisted and listed with
Edit/Remove. PUBLIC-SLOT EFFECT: before the time-off, Sat Dec 12
offered 30 slots (09:00–16:30) for FU Cut/FU Provider on the public
booking page; after, Dec 12 offers ZERO slots (neighboring days
unaffected — the Dec 11 lifecycle bookings proceeded normally).

### Item 7 — Public booking success copy: FIXED, PASS

Root cause: createPublicBooking returned only {id, scheduled_at} and
the book page's success section rendered a fixed "Confirmed / You're
booked." — while the admission RPC (migration 20261127120000)
persists every public booking as `pending` (two-step confirmation
model; there is NO auto-confirmed public path). Fix: the server now
reads the admitted (or idempotency-replayed) booking's persisted
status + confirm_deadline back and returns them; the new pure helper
src/lib/booking-success-copy.ts maps the REAL status to copy —
"Confirmed / You're booked." ONLY for a persisted `confirmed`
status; every other/null status renders "Awaiting confirmation /
Request received." with the held-time explanation and the formatted
deadline when known. The readback is isolated in
src/lib/booking-readback.server.ts so booking.functions.ts keeps the
A9 admission-hardening invariant (no service-role access in the
creation module; battery round 1 caught this as the sole suite
failure and it was fixed before the final battery). Regression
coverage: tests/unit/booking-success-copy.test.ts (4 tests). Live
proof (twice, branch preview): visitor bookings on Acme rendered
"AWAITING CONFIRMATION / Request received. … please complete that
step before Dec 4, 2026, 3:00 PM" with the DB row pending +
confirm_deadline set exactly as rendered.

### Follow-up battery (final tree, this round's commits included)

- **Scope guard**: `SCOPE_DECLARATION=.scope/muse.json bun run
  check:scope` — OK: 31 changed paths vs 282b51e5, all in
  scope, 0 human review, 0 violations.
- **Canonical suite** (`bunx vitest run tests/unit`): **3953 passed / 0 failed / 9 skipped (3962 tests, 285 files)**
  vs the round-1 branch baseline 3946 passed / 0 failed / 9 skipped.
  The +7 are this round's new tests (3 waitlist + 4 success-copy).
- **tsc** (`bunx tsc --noEmit`): 176 errors — the per-file+code
  error multiset is identical to the e4e093aa baseline, zero added.
- **Staging build** (`bun run build:staging`): exit 0.
- **Playwright (committed spec)**: tests/e2e/public-hydration.spec.ts
  3/3 passed against the final build's preview.
- The live journeys above were run as one-off Playwright scripts
  against the same preview with DB readback after each action and
  removed from the tree after use (they depend on the disposable
  fixtures they created).

### Disposition of round 1's remaining blockers

1. Stripe — unchanged: parked by owner decision, external blocker.
2. Waitlist defects — RESOLVED (items 1–2 above). The "manual offer
   action has no UI caller" observation stands as recorded in round
   1: offers arise from the sweep; no UI surface creates one directly.
3. Tenant account-page actions — recorded as a precise owner product
   decision (item 5 above); not built, no contract invented.
4. Success-screen copy — RESOLVED (item 7 above).
5. Codex scope lane-type registration — unchanged, pending to the
   scope owner.
6. Owner-deferred trio (SMTP/gate 7, PAT revocations, OpenRouter) —
   untouched, per the owner's 2026-11-30 direction.

---

## SCREENSHOT EVIDENCE — 2026-12-02 (owner-requested; same branch, on top of b152f1d3)

The two rounds above recorded browser proof in text; this section adds
the captures themselves, following the repo's established frontend
evidence convention (Codex's `docs/evidence/codex-phase1/` on the
integration lane): PNG files under `docs/evidence/<lane>/`, kebab-case
names with a viewport-width suffix (`-1440` / `-390`), full-viewport
captures at native 2× (2880×1800 desktop, 780×1688 mobile), referenced
from the handoff. This lane's set: [docs/evidence/muse-frontend/](../evidence/muse-frontend/).

Capture environment: Playwright Chromium (chromium-1194) against the
branch preview (`build:staging` of this branch's tree, port 3221)
backed by the staging DB — the same preview and fixture tenants as the
rounds above. Every capture is the real branch build rendering real
staging data. Fixtures created for this pass carry the `Shot …` name
prefix. Viewports 1440×900 and 390×844, deviceScaleFactor 2.

| File | Route | Actor | Viewport | Evidences |
| --- | --- | --- | --- | --- |
| [public-booking/book-page-1440.png](../evidence/muse-frontend/public-booking/book-page-1440.png) | `/u/mf-fresh-studio/book` | anonymous visitor | 1440×900 | Slice A — the #418-fixed public booking route on direct entry: tenant accent applied, services rendered (MF Signature Cut, MF Service Two, MF Service Three), step indicator |
| [public-booking/book-page-390.png](../evidence/muse-frontend/public-booking/book-page-390.png) | `/u/mf-fresh-studio/book` | anonymous visitor | 390×844 | Slice A at mobile width |
| [public-booking/booking-success-awaiting-1440.png](../evidence/muse-frontend/public-booking/booking-success-awaiting-1440.png) | `/u/acme-studio/book`, post-submit | anonymous visitor | 1440×900 | Follow-up item 7 — success copy follows the persisted status: "AWAITING CONFIRMATION / Request received." with the real deadline (Dec 4, 2026, 4:30 PM) for booking `bfd990be`, persisted `pending` |
| [public-booking/booking-success-awaiting-390.png](../evidence/muse-frontend/public-booking/booking-success-awaiting-390.png) | same success state | anonymous visitor | 390×844 | Item 7 at mobile width |
| [waitlist/waitlist-offer-1440.png](../evidence/muse-frontend/waitlist/waitlist-offer-1440.png) | `/waitlist/<token>` | anonymous (offer recipient) | 1440×900 | Follow-up item 1 — a live offer: Consultation with Rachel Kim, Fri Dec 11, 2026 5:15 PM (the released slot), expiry shown, Accept / Decline. Reached via the token the branch sweep minted for a tokenless entry (see note) |
| [waitlist/waitlist-offer-390.png](../evidence/muse-frontend/waitlist/waitlist-offer-390.png) | `/waitlist/<token>` | anonymous (offer recipient) | 390×844 | Item 1 at mobile width |
| [dashboard/home-owner-1440.png](../evidence/muse-frontend/dashboard/home-owner-1440.png) | `/dashboard` (Home) | FU Fresh Studio owner | 1440×900 | Slice D — owner Home: day agenda, "1 awaiting confirmation" attention card, Booking trends "3 current · 2 previous · +50%" (the figure traced to SQL in follow-up item 3); collected revenue honestly "unavailable" |
| [dashboard/bookings-drawer-history-1440.png](../evidence/muse-frontend/dashboard/bookings-drawer-history-1440.png) | `/dashboard/bookings`, booking drawer | FU owner | 1440×900 | Slice D / item 3 — B1 (FU Lifecycle One, `#d7a781`) drawer History ledger: Needs confirmation → Confirmed → Needs confirmation (drawer reschedule) → Cancelled, all Owner-acted, plus reminder activity |
| [dashboard/calendar-day-1440.png](../evidence/muse-frontend/dashboard/calendar-day-1440.png) | `/dashboard/calendar`, Day view | FU owner | 1440×900 | Slice D — Day view, Fri Dec 11, 2026: FU Provider lane with all three lifecycle bookings in terminal states (11:00 Cancelled, 13:00 Completed, 14:00 No show) |
| [dashboard/calendar-timeline-1440.png](../evidence/muse-frontend/dashboard/calendar-timeline-1440.png) | `/dashboard/calendar`, Team Timeline | FU owner | 1440×900 | Slice D — Team Timeline for Dec 11: FU Provider lane, 11:00 / 13:00 / 14:00 blocks |
| [dashboard/team-availability-1440.png](../evidence/muse-frontend/dashboard/team-availability-1440.png) | Team → Staff availability | FU owner | 1440×900 | Slice F / item 6 — FU Provider weekly availability Mon–Sat 09:00–17:00 and the 2026-12-12 time-off entry (whose public-slot effect, 30 → 0 offered slots, item 6 proved) |
| [dashboard/staff-queue-1440.png](../evidence/muse-frontend/dashboard/staff-queue-1440.png) | `/staff` | staff-a (Rachel Kim, Acme Studio) | 1440×900 | Slice B / item 4 — staff portal: "My queue" with inline actions (Confirm appointment, Mark completed, Mark no-show) on assigned bookings; own weekly-availability and time-off panels |
| [customer/customer-token-page-1440.png](../evidence/muse-frontend/customer/customer-token-page-1440.png) | `/u/acme-studio/booking/<token>` | anonymous (booking holder) | 1440×900 | Slice C — token page for booking `bfd990be`: status `pending`, confirm-by deadline (Fri Dec 4, 2026, 3:30 PM), Confirm / Reschedule / Cancel actions |
| [customer/customer-account-1440.png](../evidence/muse-frontend/customer/customer-account-1440.png) | `/u/acme-studio/account` | customer-a | 1440×900 | Slice C / item 5 — linked account ("Linked to this business", Unlink offered), profile + 2FA, read-only "Your bookings" history. The absence of booking actions on this page is the recorded owner product decision in item 5 |
| [customer/customer-account-390.png](../evidence/muse-frontend/customer/customer-account-390.png) | `/u/acme-studio/account` | customer-a | 390×844 | Slice C at mobile width |

Notes on how the waitlist captures were produced (full chain, no
staged states beyond the disposable fixtures):

- A visitor booking (`46e9e616`, Acme Consultation, Dec 11 16:15 UTC)
  was made through the public flow, and a waitlist entry (`afb21973`)
  was staged tokenless (`notify_token` NULL, window ±30 min around the
  slot) — the same born-dead shape as the item-1 defect fixture.
- owner-a cancelled the booking in the dashboard (persisted
  `cancelled`, v2). The branch sweep was then triggered against the
  branch preview: outcome `offersMade: 1`; the entry read back
  `notified` with a minted 32-hex token and an expiry — the screenshots
  above are that live offer, inside its 15-minute window.
- First-attempt disclosure: an earlier cycle (booking `4bc7e45f`,
  entry `398e4e4f`) was claimed by the shared staging sweep — main
  code, which does not carry the mint fix — at a timer boundary,
  reproducing the original empty-token defect (entry `notified`,
  token empty). The successful cycle was sequenced inside the staging
  timer's 5-minute window so the branch sweep made the offer. No
  timer or shared service was stopped or altered.
- The FU owner fixture's password was reset through the staging
  GoTrue admin API (the follow-up round's UI-signup password was not
  recorded anywhere); the account is a disposable staging fixture
  created by the follow-up round. No production data, account or
  service was touched.


---

## INTEGRATION READINESS — 2026-12-03

Synchronization and integrated acceptance for review against the Codex lane.
This section supersedes the earlier "awaits review/merge" status lines: the
branch is now synchronized with the Codex tip and carries a draft PR into it.

### Synchronization (normal merge — no rebase, cherry-pick or force-push)

- Codex tip merged: `0a4f8a6b74625a7dd05b063b601092fd4dad3aa6`
  (`codex/phase01-staff-customer-29`). Merge commit: **`9bd15f47`**.
  The Codex delta past the original base `282b51e5` was exactly one
  docs-only commit (`docs/handoffs/codex.md`, +28); the merge was clean.
- Verified after the merge: **0 commits behind** the Codex tip; the Codex
  tip is an ancestor of this branch; the diff of this branch against the
  Codex tip is **47 paths** — the pre-merge Muse path list (46, vs
  `282b51e5`) reproduced exactly, plus `scripts/scope-guard/scope.config.json`
  from the scope registration below. `docs/handoffs/codex.md` on this branch
  is byte-identical to Codex's own version (0-line diff). **No Codex-owned
  implementation or evidence file was modified.**

### Scope-policy readiness

- What existed: PR #27 (`muse/scope-guard-for-codex`) carries the
  selected-declaration guard mechanism and the `dashboard-ui` type. Codex's
  `.scope/codex.json` declares type **`phase01-staff-customer-ui`**, which
  was registered **nowhere** — every remote branch's
  `scripts/scope-guard/scope.config.json` was searched; the id appears in
  none of them, so his declaration failed closed.
- What this branch adds (commit `a14f1337`): the minimal registration his
  declaration requires — the type with **exactly the 8 paths** of his
  staff-customer delta against his declared base `a61f6deb`
  (`.scope/codex.json`, `docs/handoffs/codex.md`,
  `src/routes/_authenticated/staff.tsx`, `src/routes/u.$slug.account.tsx`,
  `src/routes/u.$slug.booking.$token.tsx`, and his three e2e specs). No
  globs, nothing broader; default-deny untouched; backend surfaces and
  Muse's coordination files are explicitly forbidden under the type to
  preserve exact-path ownership. No duplicate/competing policy was created.
- `.scope/muse.json` base rebased `282b51e5` → `0a4f8a6b` so the guard
  diffs exactly Muse's changes against the PR base.
- Guard outputs on the synchronized tree (both with the intended
  declaration selected — no pass is claimed under any other declaration):
  - Muse (`.scope/muse.json`, type `mixed`): **47 changed paths, 47 in
    scope, 0 violations.**
  - Codex (`.scope/codex.json`, type `phase01-staff-customer-ui`, run in a
    worktree at his tip with the synchronized policy file): **8 changed
    paths, 8 in scope, 0 violations.**

### Integrated acceptance — fresh runs on the synchronized tree only

Preview: `build:staging` of the synchronized tree on port 3221 (staging
DB, disposable tenants/actors). Health: `{"status":"ok","db":"ok"}`.

- **Canonical suite** (`vitest run tests/unit`): **3953 passed / 0 failed /
  9 skipped** (3962 tests; 281 files passed, 4 skipped).
- **TypeScript baseline**: PASS — **176 sites = baseline, 0 added,
  0 removed**.
- **Staging build**: `build:staging` exit 0; SSR verified.
- **Chromium E2E** (20 spec files targeted). Runner disclosure: the first
  run did not load the staging env into the test process, and the
  direct-REST specs failed 48 tests with `supabaseUrl is required` — a
  runner-environment miss, not product behaviour; those files were re-run
  with the env loaded. Multi-file parallel runs also intermittently timed
  out persona sign-ins (30 s `waitForURL`) on this shared host (load
  ~5–7); a direct sign-in probe against the same preview completed in
  1.3 s with zero console errors, and single-worker re-runs pass.
  Consolidated best verified result per file on the synchronized tree:
  - `public-hydration` 3/3 · `customer-portal-hydration` 1/1 ·
    `calendar-views` 1/1 · `public-booking-smoke` 1/1 ·
    `visitor-journey` 3/3 · `security-headers` 8/8 ·
    `locations-containment` 1/1 · `personas` 48/48 ·
    `cross-tenant` 16/16 · `cross-tenant-isolation-proof` 4/4 ·
    `release-smoke` 10/10 · `rbac` 20 passed / 1 data-gated skip ·
    `role-dashboards` 9 passed / 1 failed (below) ·
    `rls-regression` 19 passed / 2 failed (below) ·
    `staff-self-service` 1 passed / 2 fixture-gated skips.
  - Fixture-gated skips (the specs self-skip without their tagged
    disposable staging fixtures; the behaviours were live-proven with
    disposable fixtures in the two muse-frontend rounds above):
    `customer-booking-lifecycle` 1, `operator-booking-lifecycle` 1,
    `owner-availability` 1, `recovery-waitlist-staging` 1,
    `team-access-staging` 1.
  - Remaining E2E failures, stated plainly:
    1. `rls-regression` — `marketing_leads: missing form_id is rejected`:
       the known spec-vs-chain divergence (the chain has no `form_id`
       column by design; recorded since the WS20 era, left unchanged).
    2. `rls-regression` — `platform_errors: anonymous cannot inject
       arbitrary error rows`: the anon insert was accepted on staging.
       Pre-existing staging DB state; **this branch contains no migration
       or RLS changes**, so it is not an integration regression.
    3. `role-dashboards` — `super-admin sees admin surfaces`: the spec
       waits only for body length > 40, then reads while the page still
       shows "loading workspace…". The sibling reachability test, which
       waits for the skeleton to clear, passes in the same run; `/admin`
       itself is verified reachable. A weak wait in the spec, not a
       product failure.
- **Authorization at the server boundary** (fresh, combined tree): the
  `rbac`, `rls-regression`, `cross-tenant-isolation-proof` and
  `cross-tenant` results above — cross-tenant mutations blocked, anon
  reads of `user_roles`/`company_secrets` denied, deliberate definer
  grants answer false, unguessable management tokens return nothing,
  email-mismatched customer cancel rejected.
- **Database readback** (staging, service-role REST): booking
  `46e9e616` — status `cancelled`, `operation_version` 2, with a
  `booking_lifecycle_events` row `pending → cancelled`, version 1 → 2,
  `actor_kind=operator`, timestamp identical to the booking row. The
  success-copy booking `bfd990be` persists `pending`, version 1, with its
  `confirm_deadline` — matching the committed screenshot evidence.

### Diff review against the Codex tip

47 files, +1375 / −82. Every path is Muse's intended change: the two
rounds' fixes and tests, the 15 screenshots + this handoff, the crosswalk
reconciliation, the scope registration, and Muse's declaration. The five
modified pre-existing unit tests are the recorded pin resolutions, each
carrying its reason comment. The account-page booking-actions decision is
**unchanged** (see below). Stripe remains parked; the diff contains no
fabricated delivery, payment or revenue claims.

### Remaining non-blocking decisions

1. **Account-page session-authenticated booking actions** — owner product
   decision, recorded not built: session contracts are read/bind-only; all
   customer actions are `management_token`-based; wiring the account page
   needs a NEW session mutation contract.
2. **Owner-deferred trio** (2026-11-30, "optional for now"): SMTP
   placement (release gate 7), the two GitHub PAT revocations, the
   OpenRouter confirmation.
3. **Stripe un-park** — an explicit owner decision; migration
   `20261125061000` stays unapplied and checkout fails closed until then.
4. **Audit-immutability governance** — accept the inert audit-locked
   retentions (production Acme shell + staging fixtures) or authorize a
   governed purge mechanism.
5. **Scope registration reconciliation** — the `phase01-staff-customer-ui`
   registration now exists on this branch; if the PR #27 line later lands
   a registration for the same id, reconcile it to this exact-path set.
6. **Staging/spec-side items** — the `platform_errors` anon-insert state
   and the `form_id` spec divergence live outside this branch (DB/spec
   owners).

### Review PR

Draft PR from `muse/phase01-core-completion` into
`codex/phase01-staff-customer-29` (Codex's branch is the base and merges
first; this follows it; `main` is not a target). Final branch SHA is the
commit carrying this section; the PR number/URL are recorded in the PR
itself and in the round's closing report.

---

## PRE-MERGE ACCEPTANCE CLOSURE (2026-12-03)

Closes the three non-integration E2E failures from the integration round and
the fixture-gated skips, on the synchronized tree. No merge, no deploy, PR
stays in draft.

### 1a. marketing_leads — test corrected to the real contract

The chain (20260625112342, 20260627103756, 20260728122932, 20260728123405)
creates marketing_leads with NO form_id column in any state; grants INSERT to
anon+authenticated and ALL to service_role only; the INSERT policy "Anyone can
submit a marketing lead" requires a non-null, <=320-char, well-formed email;
SELECT/DELETE are super-admin-only policies; there is no UPDATE policy. The
application writer (src/routes/api/public/marketing.lead.ts) inserts via the
anon key with rate limiting, honeypot and a body cap. The old test ("missing
form_id is rejected", email-only insert expecting an error) contradicted that
contract on both axes. It is replaced by six tests asserting the true contract:
a well-formed lead IS accepted; malformed email rejected; over-length email
rejected; missing email rejected; anon cannot read submitted leads; anon
cannot update or delete leads (denial accepted as an error or a zero-row
outcome, since the refusing layer varies). rls-regression: 28/28 passed.

### 1b. platform_errors — staging grant drift; chain intent restored

SECURITY TRUTH: anonymous INSERT into platform_errors succeeded on staging NOT
because the product permits it, but because staging's table grants diverge
from the migration chain. The chain (20260625071124 and the full-schema replay
20260728122648, in agreement) grants anon SELECT only, authenticated
SELECT+INSERT, service_role ALL; an isolated database built from the current
chain (disposable supabase/postgres container, 153 migration files) refuses an
anon insert with "permission denied for table platform_errors". Staging
instead carried ALL privileges (arwdDxtm) for both anon and authenticated —
residue of the hosted-era application of the schema outside the migration
files. The INSERT policy ("anyone can report errors", WITH CHECK user_id IS
NULL OR user_id = auth.uid()) is inert for anon without the grant. The
application never writes this table with the anon key: browser reports go
through the reportClientError server function (zod-capped, internal-URL
scrubbed) writing via the admin client; server capture likewise uses the admin
client. REMEDIATION: new migration
20261128160000_platform_errors_restore_chain_grants.sql revokes ALL from anon
and authenticated and re-grants exactly the chain state (anon SELECT;
authenticated SELECT, INSERT; service_role untouched; policies unchanged).
APPLIED TO STAGING ONLY — staging relacl is now byte-identical to the
isolated chain build; post-apply probes: anon INSERT denied, authenticated
own-user INSERT allowed, authenticated non-admin SELECT still returns 0 rows.
**Production application is PENDING AN OWNER DECISION** (production is
expected to carry the same hosted-era grants). The E2E test keeps its original
assertion (now true) and adds anon read/update/delete denials.
Residual observations (flagged, not changed): staging grants also exceed chain
text on marketing_leads and bookings, but RLS enforces the tested contracts
there; normalizing leads' grants needs a decision on the super-admin
read/delete grants (the chain grants authenticated only INSERT on leads yet
defines super-admin SELECT/DELETE policies — a pre-existing chain
inconsistency). The authenticated INSERT policy on platform_errors does not
constrain company_id; only authenticated users hold the grant and all app
writes are service-role.

### 1c. role-dashboards — readiness condition + reachable admin fixture

/admin redirects authenticated users to /root; the gate (checkIsAdmin) is
has_role(super_admin) AND email in ADMIN_EMAIL_WHITELIST {admin@qubickle.com,
devrahmanbd@gmail.com} — deliberate defense-in-depth, NOT weakened.
admin@test.local holds the role but is not whitelisted, so it lands on the
"Restricted area" surface by design, and the old test's body-length wait read
during that state. Fix (spec-side only): a staging fixture persona
admin@qubickle.com (super_admin) satisfying both gate halves, exported as
SUPER_ADMIN_CONSOLE_EMAIL in tests/e2e/fixtures/tenants.ts, and a real
readiness condition — URL becomes /root, heading "Super admin console"
visible, "Platform operations" navigation visible, no 403 text. Verified:
"super-admin reaches /admin" passed 3/3 consecutive targeted runs; the full
spec passed 10/10 in the final battery.

### 2. Fixture-gated specs — isolated tagged fixtures provisioned (staging only)

Dedicated PMC fixtures on the shared staging tenant (tagged names, no shared
persona or fixture modified): bookings "PMC Ops 0/1" (operator lifecycle),
"PMC Staff Pending" (staff confirm), "PMC Customer Lifecycle" (linked
customer-a account, token via env), a cancelled donor + notified waitlist
entry + offered released slot + a followup_tasks row titled "PMC Recovery
Marker" (the Recovery queue reads followup_tasks), a dedicated availability
staff member, and a disposable staff auth account for team access. Round-2
fixtures (PMC2/PMC3) were provisioned for the final battery re-runs of the
one-shot lifecycle specs. Results on the final tree: operator-booking-
lifecycle PASS, customer-booking-lifecycle PASS (twice: rounds 1 and 2),
staff-self-service PASS 3/3, recovery-waitlist-staging PASS,
team-access-staging PASS, owner-availability PASS (full add/edit/remove
cycle). The rbac media-asset skip was not provisioned: it belongs to the
shared tenant-A fixture family, which this round does not modify; it remains
skipped with that reason.

### 3. Final acceptance (exact final tree)

- Unit suite (vitest run tests/unit): 3951 passed / 2 failed / 9 skipped. Both
  failures are tests/unit/window-properties.test.ts property tests exceeding
  the 5s timeout under host load (load average peaked at 26.9); the file
  passes 9/9 standalone. Zero assertion failures.
- tsc baseline: PASS — 176 = 176 sites, 0 added, 0 removed.
- Scope guards: Muse declaration 48 paths / 0 violations (pre-commit count;
  re-run on the committed tree recorded in the PR); Codex declaration 8/8,
  0 violations.
- Staging build of the final tree: exit 0; preview restarted from it;
  healthz {"status":"ok","db":"ok"}.
- Chromium E2E (serial, workers=1): personas 48/48 PASS; release-smoke 10/10
  PASS; cross-tenant 16/16; cross-tenant-isolation-proof 4/4; security-headers
  8/8; public-hydration 3/3; visitor-journey 3/3; rbac 20 passed / 1 skipped
  (media asset, shared-fixture family, see above); role-dashboards 10/10;
  rls-regression 28/28; customer-portal-hydration 1/1; calendar-views 1/1;
  public-booking-smoke 1/1; locations-containment 1/1; plus the six fixture
  families above, all PASS.
- DB readback: PMC/PMC2/PMC3 booking versions and booking_lifecycle_events
  match the spec-driven transitions exactly (operator confirm/complete/no-show;
  customer_token confirm/reschedule-to-pending/cancel; staff confirm), actors
  correctly attributed.
- ENVIRONMENT DISCLOSURE: the shared host (8 CPUs, ~59 users) repeatedly
  entered high-load windows (load average 10–27) in which the browser sign-in
  flow intermittently stalls client-side — the bootstrap server function
  returns 200, then supabase.auth.signInWithPassword never issues its token
  request within the 30s test timeout. Direct probes show the same sign-in
  completing in ~2s in healthy windows and every server path (GoTrue 0.16s,
  preview SSR 0.04s) fast throughout. Every spec above has a full passing run
  on this tree from this round; failed attempts are recorded in the round
  report with this classification, not hidden. No spec or product file was
  changed to accommodate the environment (auth code is untouched by this
  branch).

### 4. Diff vs Codex tip (0a4f8a6b)

51 paths after this round's commit: the integration round's 47 + the new
migration + the two corrected specs + the tenants fixture export. The 15
screenshots under docs/evidence/muse-frontend/ and their index above are
intact. The scope-policy reconciliation carries ONLY the
phase01-staff-customer-ui registration in scripts/scope-guard/scope.config.json
— no guard-mechanism code, and PR #27 was not merged; if PR #27's line later
registers the same type id, the two registrations must be reconciled.
**The 20261128160000 migration is staging-applied only; production is pending
an owner decision.**

## PRODUCTION APPLY — 20261128160000 platform_errors grant restoration (2026-12-03)

- **Owner approval:** 2026-12-03 — the owner directed the production
  application of this migration. Grants-only change; no code deploy, no
  service restart.
- **Applied:** `supabase/migrations/20261128160000_platform_errors_restore_chain_grants.sql`
  exactly as committed on this branch (sha256
  `a9049645098a0b3ec527d4957f4b63fde968b2f8bae87bb7297d9ebc0605caa9`), in a
  single transaction: REVOKE / GRANT / GRANT, exit 0.
- **Pre-state — production WAS drifted, the same as staging:** relacl
  `{postgres=arwdDxtm/postgres, anon=arwdDxtm/postgres, authenticated=arwdDxtm/postgres, service_role=arwdDxtm/postgres}`;
  anon and authenticated both held ALL privileges (SELECT/INSERT/UPDATE/DELETE
  all true in the pre-apply privilege matrix).
- **Reversal:** the exact pre-state is restorable with the statements saved
  server-side at `/var/lib/que/backups/platform-errors-grants-reversal-20261203.sql`
  (mode 600): `REVOKE ALL ON public.platform_errors FROM anon, authenticated;`
  then `GRANT ALL ON public.platform_errors TO anon;` and
  `GRANT ALL ON public.platform_errors TO authenticated;`.
- **Post-state = the chain state, matching staging post-apply:** relacl
  `{postgres=arwdDxtm/postgres, service_role=arwdDxtm/postgres, anon=r/postgres, authenticated=ar/postgres}`.
  Matrix: anon SELECT only (INSERT/UPDATE/DELETE false); authenticated
  SELECT+INSERT (UPDATE/DELETE false); service_role ALL true.
- **Live probe:** an anonymous INSERT against production PostgREST
  (`quebase.qubickle.com`, public anon key) was rejected — HTTP 401, Postgres
  42501 "permission denied for table platform_errors"; the table row count was
  unchanged (1) and no probe row persisted.
- **Legitimate writers unaffected:** service_role retains ALL (the
  `reportClientError` server-function/admin path); the RLS policy set is
  identical pre/post ("anyone can report errors" INSERT policy; "super admin
  reads errors" SELECT policy). Production healthz returned
  `{"status":"ok","db":"ok"}` and the home page served 200 after the apply.
- The migration file lives on this branch (`muse/phase01-core-completion`)
  pending its merge through PR #30 (still draft); the production database now
  already carries the state the file restores, so the file is a no-op if the
  chain is applied there later. Out of scope and untouched: the
  marketing_leads/bookings staging grant-drift residuals (observation only).

## GRANT RESTORATION — marketing_leads + bookings (2026-12-03)

Follow-up to the platform_errors restoration above. The owner approved a
read-only production grant check (2026-12-03), which found both tables
drifted in production, byte-identical to staging; the owner then approved
preparing the restoration (migration + staging apply). **Production
application is NOT part of that approval and has NOT happened — it awaits
a separate owner go-ahead.**

- **Target state, ground-truthed on an isolated chain build** (disposable
  `supabase/postgres:17.6.1.136` container, full migration chain applied
  via `scripts/run-core-merge-disposable.sh`, 2026-12-03): bookings
  relacl `{postgres=arwdDxtm, authenticated=r, service_role=arwdDxtm}` —
  anon holds NO privileges, authenticated SELECT only, service_role ALL;
  marketing_leads relacl `{postgres=arwdDxtm, anon=a, authenticated=a,
  service_role=arwdDxtm}` — INSERT only for anon and authenticated. This
  matches the statement-trail computation from the chain files exactly
  (marketing_leads: 20260625112342 + replay 20260728122932; bookings:
  20260621123443 → 20260627041000 → 20260728092023 → 20260827093000 +
  20260827110000 → 20261125050000 admission hardening). platform_errors
  on the same isolated build reads anon=r / authenticated=ar, as before.
- **App dependencies checked before revoking:** bookings reads run
  through the authenticated user client (SELECT — preserved); every
  direct bookings mutation in `src/` uses the service-role admin client,
  and creation/reschedule go through definer RPCs (RPC-only since
  admission hardening); marketing_leads is written only by the public
  lead endpoint (`src/routes/api/public/marketing.lead.ts`) via
  `createPublicClient` — the anon/publishable client (INSERT —
  preserved); no client path reads marketing_leads; neither table has
  realtime subscriptions. No live path depends on a grant the chain does
  not intend.
- **Migration:** `supabase/migrations/20261128170000_restore_chain_grants_marketing_leads_bookings.sql`
  — grants only, no policy/data/schema changes: REVOKE ALL from anon and
  authenticated on both tables; GRANT INSERT on marketing_leads to anon
  and authenticated; GRANT SELECT on bookings to authenticated;
  service_role untouched (ALL in every state), mirroring 20261128160000.
- **Isolated-chain proof:** the migration applied to the chain-built
  database leaves every role's privilege set unchanged — it is a no-op
  on a chain-pure database.
- **Staging apply:** pre-state captured first (marketing_leads
  anon=arwdDxtm, authenticated=arwdDxtm; bookings anon=rwdDxtm,
  authenticated=rDxtm — the hosted-era drift); reversal SQL saved BEFORE
  applying at `/var/lib/que/backups/marketing-leads-bookings-grants-reversal-20261203.sql`
  (mode 600). Applied in a single transaction; post-state is identical
  to the isolated chain: bookings `{postgres, service_role=arwdDxtm,
  authenticated=r}` with no anon entry; marketing_leads `{postgres,
  service_role=arwdDxtm, anon=a, authenticated=a}`.
- **Probes (staging PostgREST, after the apply):** anonymous lead INSERT
  → 201 (the public form contract; probe row deleted afterwards);
  anonymous bookings INSERT → 401 / 42501 permission denied; anonymous
  bookings SELECT → 401 / 42501 (grant-level denial — no rows
  reachable); authenticated owner-a bookings SELECT → 200 with
  RLS-scoped rows; authenticated direct bookings INSERT → 403 / 42501
  (RPC-only creation preserved). The committed rls-regression E2E spec
  re-run against staging post-apply: **28/28 passed**. Staging healthz
  `{"status":"ok","db":"ok"}`; branch preview (:3221) root and
  /dashboard/bookings both 200.
- **Battery:** scope guard (`.scope/muse.json` selected): 52 changed
  paths, 51 in scope, 1 human review (the by-design RLS flag on
  `tests/e2e/rls-regression.spec.ts`), 0 violations; the declaration's
  ownerNote now records this round. Canonical unit suite: **3953 passed
  / 0 failed / 9 skipped (3962)** — fully green on this tree (the
  window-properties load flake did not fire; the a79576ca baseline was
  3951/2/9 with both failures that flake, 9/9 standalone).
- **Production: NOT APPLIED.** Production still carries the drifted
  grants on both tables (marketing_leads anon+authenticated ALL;
  bookings anon rwdDxtm, authenticated rDxtm — verified read-only
  2026-12-03). RLS still enforces the tested contracts there, so this
  remains grant-layer drift (defence in depth), not a live row-access
  hole. Applying this migration to production awaits the owner's
  separate go-ahead.

---

## BACKEND SECURITY HARDENING — 2026-12-04

Branch `muse/backend-security-hardening`, descending from
`codex/phase01-qa-fixture-runner` @ b2b3c05d (stack: … →
`muse/phase01-core-completion` → PR #32 runner branch → this branch).
Scope declared in `.scope/muse.json` (registered `backend` type, base
b2b3c05d). Backend, database, authorization and acceptance work only —
no frontend/UI files touched. **All migrations are STAGING-APPLIED
ONLY; production is untouched and every migration below is
production-pending the owner's separate authorization.**

### Commits

- `6c428b24` WS1: close Q2 API-layer findings (waitlist columns, time-off, follow-up tasks)
- `8d829ae3` WS1d: durable self-unlink via link suppressions (F-Q1-1)
- `9f5b6687` WS1e: sweep fixes — member-manage narrowed to the role model on 8 surfaces
- `35c9e384` WS2: transactional guarantees proven adversarially (10/10)
- (this handoff commit)

### Migrations (all staging-applied; production-pending)

| Migration | Purpose |
|---|---|
| 20261204090000 | Waitlist column discipline: table SELECT revoked from anon/authenticated; authenticated re-granted SELECT on all columns EXCEPT notify_token, customer_email, customer_phone (OD-Q2-3) |
| 20261204100000 | staff_time_off: member-manage replaced with owner-manage + self-manage policies mirroring staff_availability (OD-Q2-4) |
| 20261204110000 | followup_tasks: member-manage replaced with owner-manage + assignee read/update (OD-Q2-2) |
| 20261204120000 | customer_link_suppressions table (service-role only, RLS on, no API policies) — the unlink tombstone (F-Q1-1) |
| 20261204130000 | Sweep fixes: company_secrets + company_ai_settings → owner-only; subscriptions member UPDATE dropped; payment_accounts + outbound_webhooks → owner-only; phone_numbers → owner + entry owner; tenant_domains → owner-only; external_calendar_feeds → owner + feed owner; customer_accounts member branch → owner (D7) |

Recorded consequence of 20261204110000: `createManualFollowUp`
(ops-briefing) resolves its company at member level and inserts via the
user client — non-owner member callers are now DB-denied there (owner
callers unaffected; the follow-up generator/lifecycle paths run on the
service-role client). Endpoint code deliberately unchanged; the policy
now matches the product role model (Recovery is owner-only).

Recorded UI follow-up from WS1d (frontend lane, not this round):
`u.$slug.account.tsx`'s Link action should call
`bindCustomerAccount({ slug, relink: true })` — until it does, a
customer who unlinked sees "could not be linked" from that button,
because the backend now (correctly) refuses to treat a plain bind as a
re-link after an unlink.

### WS1 — findings closed, with before/after probes (real JWTs)

Probe harnesses committed under `scripts/qa/security/`
(`test:qa:security`, `test:qa:unlink`, `test:qa:sweep`); evidence under
`docs/evidence/security-hardening/`.

- **OD-Q2-3 waitlist (1a):** before — staff JWT read notify_token +
  contacts via PostgREST (200, token in body). After — 403
  (column-level), wildcard select denied, the six-field dashboard
  projection still works for staff and owner, anon gets 401/0 rows,
  and the token remains intact in the DB for the sweep. 16/16 probes.
- **OD-Q2-4 staff_time_off (1b):** before — staff PATCHed another
  staff member's row ("HIJACKED" persisted) and DELETEd another's.
  After — cross-staff PATCH is a no-op, DELETE leaves the row, own-row
  writes and owner management work. 16/16 probes (same run as 1a/1c).
- **OD-Q2-2 followup_tasks (1c):** before — staff read 16 rows and
  created one (201). After — unrelated staff read 0 rows and create is
  RLS-denied; owner read/manage works; an assignee can read and update
  their assigned task. 16/16 probes (same run).
- **F-Q1-1 self-unlink (1d):** live proof through the real tenant
  login/account pages on this branch's preview with DB readback at
  every step — 7/7: login bind creates + backfills → UI unlink deletes
  the account, writes the suppression, de-links the booking → second
  login does NOT re-create the link and the history stays invisible →
  explicit re-link (bind with relink:true) restores the account and
  history and clears the suppression. 10 unit tests pin the gate, the
  filter, and the migration's no-API-surface shape.
- **Q1/Q2 harness regression:** Q2 improves from 12 qualified / 4
  owner-decisions to **15 qualified / 1 owner-decision** (OD-Q2-1 only).
  Q1 runs **26/30**: every security check passes; the 4 failures are
  the session-reschedule + sweep-offer checks, reproduced directly as
  **P0001 "Plan limit reached for bookings this month"** — Acme is on
  the Free plan (50/month) and December already holds 166 fixture
  bookings (83 live) accumulated by the accept1–13 + Q1 runs. The
  quota gate is working as designed against accumulated fixture
  history; it is not a regression from this round (no admission/quota
  code or data changed). The durable fix is for the Q1 harness to
  provision its own tenant like the acceptance runner does — a
  base-branch item, recorded here, not silently patched around.

### WS1e — full direct-API sweep

Method: enumerated all 150 public tables (grants + RLS + policies)
and all public RPCs from the live staging catalog and the migration
chain; probed the plausible-risk set with real JWTs
(`scripts/qa/security/sweep-probes.ts`). BEFORE: **8 findings** —
staff JWT could read the company_secrets row (provider secret
material, plaintext legacy + encrypted columns), company_ai_settings
(gateway key material), payment_accounts credentials, outbound_webhooks
signing secrets; PATCH the company subscription (cancel_at_period_end
flipped and persisted); read another staff member's calendar-feed
password and phone-registry entry; and bulk-read the company's
customer accounts against the D7 model. AFTER (20261204130000):
**21/21 secure, 0 findings**, legitimate owner/self paths verified
in the same run.

Classification of the remaining surface (every table/RPC reviewed;
the full grant/policy enumeration is reproducible from
`pg_policies`/`information_schema` on staging):

- **Checked-safe (policy enforces the role model; probed where
  plausible):** bookings (SELECT-only for authenticated + RLS, the
  settled restoration), booking_lifecycle_events + the other
  booking_* read models (authenticated SELECT-only, membership +
  permission-scoped policies), services (owner-manage), staff_members
  (owner-manage + public read of display fields only — no email/phone
  columns exist), staff_availability (owner + self), profiles (public
  read exposes id/display_name/avatar_url only — no email column),
  api_keys (role-scoped manage; staff read 403), api_key_usage /
  api_key_abuse_log (member read of own company), mfa_secrets +
  recovery_codes (self-only), oauth_tokens + tenant_blocklists
  (service-role only), user_roles (self read, writes denied),
  platform_settings + plans writes (super_admin), subscriptions read
  paths (owner/member read retained), audit_log + security_events
  (super_admin), job_queue (super_admin read), erasure_requests
  (super_admin; explicit anon deny), wallet_ledger (owner read),
  company_members (owner-manage + self read), companies (public read
  of published rows + owner write), customer_accounts writes
  (self-only manage), marketing_leads + platform_errors (the settled
  grant restorations — not reopened), rate_limits + released_slots +
  invite_tokens + oauth_state + user_sessions +
  step_up_confirmations + payment_attempts + payment_disputes +
  governed_developer_keys/events + inbound_webhook_events +
  booking_cancellation_delivery_controls + carding_velocity_config +
  company_settings (RLS on, zero API policies = deny-all for
  anon/authenticated), customer_link_suppressions (deny-all by
  design, this round).
- **Fixed this round:** waitlist, staff_time_off, followup_tasks,
  company_secrets, company_ai_settings, subscriptions (member
  UPDATE), payment_accounts, outbound_webhooks, phone_numbers,
  tenant_domains, external_calendar_feeds, customer_accounts (member
  read branch).
- **Intentional (broad by design, justification recorded):**
  callback_requests + form_submissions + support_tickets +
  newsletter_subscribers public INSERT (public forms; submissions
  carry the submitter's own data), analytics_events anon INSERT
  (user_id pinned to caller), conversation_sessions public INSERT
  (chat intake), platform_errors anon INSERT (settled, BE-2),
  companies public read of published tenants (the public booking
  surface resolves tenants this way), plans public read (pricing is
  public), staff_members public read (public booking pages show
  staff display data; no contact columns), the four helper RPCs
  has_role / is_company_member / can_edit_cms / has_permission with
  anon EXECUTE (the chain's deliberate final state, OD3 BE-1 — not
  reopened), check_rate_limit (service-role only), the protected
  operator/session/token RPC family (authorization + derivation
  inside the definer boundary, proven in Q1 + WS2).
- **Owner decisions (not fixed; product calls):**
  (i) conversation_messages/sessions "Training vault" policies let
  PUBLIC read rows with company_id IS NULL (decoupled messages) —
  zero such rows exist on staging today; the surface is Phase 03 AI
  territory, but the policy would expose any future decoupled
  content to anon. (ii) The CMS/marketing member-manage family
  (forms/form_submissions, newsletter_subscribers, media, pages/
  posts and related Phase 02 tables) grants members — including
  staff — read/write within their company; the Core role model does
  not define staff entitlements for Phase 02 surfaces, so narrowing
  them is a Phase 02 product decision, not a Core security fix.
  (iii) workflows/workflow_runs member-manage (Phase 03 automation
  surface; same reasoning).

### WS2 — transactional guarantees

Harness `scripts/qa/security/concurrency.ts` (`test:qa:concurrency`)
on a fresh disposable tenant (highest-cap plan), evidence
`docs/evidence/security-hardening/ws2-run2/`: **10/10 PASS.**

- T1: 8 parallel admissions for one slot (distinct idempotency keys)
  → exactly 1 success, 1 row; losers get P0001 "That time is no
  longer available."
- T2: 6 parallel admissions with ONE idempotency key → exactly 1
  booking row, every response returns the same id.
- T3: five-actor lifecycle race on one pending booking (session
  confirm, token confirm, operator cancel, session cancel,
  cross-tenant session confirm — all carrying expected_version 1) →
  exactly one transition lands, version 1→2, exactly one lifecycle
  event; the second HTTP 200 is the idempotent already_confirmed
  no-op (T4b proves it writes nothing). Cross-tenant racer: refused.
- T4: stale versions rejected on session (PT409), token reschedule
  (PT409 booking_reschedule_conflict), and operator surfaces.
- T5: session cancel → released_slots row visible in the same commit
  (booking cancelled + slot open, no held-and-offered intermediate);
  the sweep then offers the slot — waitlist notified with a
  persisted non-empty notify_token.
- T6: booking_lifecycle_events cannot be PATCHed or DELETEd under
  owner/staff JWTs (403; value unchanged) — append-only holds.
- T7: admission naming another tenant's service is refused
  ("Service not available.").
- Recorded honestly: the operator racer's RPC calls returned 403 in
  T3/T4 even with an owner company_members row — the operator RPC's
  positive authorization path needs the provisioner's full
  permission seeding, so the operator surface is proven fail-closed
  here and proven functional by the acceptance specs (WS3) on
  provisioned tenants. No genuine transactional gap was found; WS2
  changed no code. Run1 (7/9) is kept in evidence: its two failures
  were harness defects (wrong cron header; an expectation that
  ignored token-confirm's designed idempotency), both analyzed and
  corrected in run2.

### WS3 — two consecutive green acceptance runs

**Standard NOT MET — stated plainly.** Three full attempts on this
branch's tree, all with fresh fixture run IDs, zero skipped required
tests in every run, and no timeouts, assertions or fail-closed rules
weakened anywhere:

- Pre-flights (units `phase01-ws3-a1` / `phase01-ws3-a2`): the runner
  refused to start — its default port 3222 is held by another
  worktree's preview, and 3227 by the base branch's own preview (left
  running by design). Runs moved to `QUE_QA_PORT=3231`; nothing was
  disturbed. Zero specs ran in either pre-flight.
- Attempt 1 — run `rmx80b4qd866681`, unit `phase01-ws3-a3`, commit
  35c9e384: host load 11.2 at launch, 19.5 peak. **FAIL** — specs
  4 passed / 4 failed / 0 skipped; DB verification 7/10.
- Attempt 2 — run `rmx80mbd2739d43`, unit `phase01-ws3-a4`: load ~11
  at launch, 7.5 at end. **FAIL** — specs 1 passed / 7 failed /
  0 skipped; DB verification 6/10.
- Attempt 3 — run `rmx80ykkefb6f3c`, unit `phase01-ws3-a5`: load
  ~9–11 throughout. **FAIL** — specs 3 passed / 5 failed / 0 skipped;
  DB verification 7/10.

Failure analysis (per-spec Playwright output preserved in each run's
`tests/.artifacts/phase01/<run>/`): every failure is a 30s
test/navigation timeout or a mid-flow browser stall; no product
assertion failed on content, and every server-side action that was
attempted persisted correctly — the DB checks fail exactly where the
browser never completed the action (operator bookings still pending
v1 with 0 events; the customer lifecycle landed its confirm, then
stalled on the reschedule step). This is the same host-load flake
family the base round recorded across accept1–13 (load 5–20 on 8
cores); this window's load never dropped below ~7.5 and was driven by
other tenants' jobs. Notably, the outcomes most sensitive to THIS
round's changes — team-access unlink persistence and the
recovery+waitlist offer readback — PASS in all three attempts. The
two-consecutive-green standard remains open: re-run
`bun run test:e2e:phase01` in a healthy host window. Nothing in the
failures implicates this round's changes, and the standard is not
claimed.

### WS4 — entitlement enforcement matrix

Plans (staging `plans`): Free — 50 bookings/mo, 2 staff, 3 services;
Pro — 500/mo, 10 staff, 3 services; Premium — 5000/mo, 50 staff, 3
services; Enterprise — bookings/staff unlimited (NULL), 3 services.
features jsonb: ai (Premium+), page_builder (Pro+), custom_domain
(Premium+), sso + white_label (Enterprise). max_locations is NULL on
every tier; most Phase 02/03 cap columns (max_forms, max_pages,
max_customers, …) are NULL on every tier.

| Capability | Entitlement source | Enforcement point | Verdict |
|---|---|---|---|
| Bookings / month | plans.max_bookings_per_month | Inside `create_public_booking_serialized` under the quota advisory lock (DB) | **Enforced (strongest)** — proven live (Acme Free cap binds: 166 Dec fixture bookings → P0001). Known counting split: admission excludes cancelled/no_show, reschedule counts them — the pending C-1 owner pick (QUOTA-LIVE recommended in the register) |
| Services | plans.max_services (3, all tiers) | `enforceQuota` in the create-service server function | Enforced server-side at the product surface (proven live in the muse-frontend round: a Free fixture's 4th service refused). Residual: non-atomic count-then-insert; an owner can bypass via direct PostgREST INSERT (owner-manage RLS) — see note below |
| Staff seats | plans.max_staff (2/10/50/NULL) | `enforceQuota` in the staff create/invite server function | Enforced server-side at the product surface. Same residuals. Note: Acme already holds 17 staff rows on a 2-staff Free plan (historical accumulation), so the cap binds new creates only |
| Locations | plans.max_locations — NULL on all tiers | `enforceQuota` wired in locations.functions, no-ops on NULL | **Owner decision:** no tier defines a locations cap — declare unlimited or set caps; nothing invented here |
| Custom domains | plans.max_custom_domains (1, all tiers) | `enforceQuota` in tenant-domain-billing.server | Enforced server-side |
| Forms / pages | max_forms / max_pages — NULL on all tiers | `enforceQuota` wired (forms-builder, pages) | Wired but unbounded (NULL caps); Phase 02 surfaces |
| Blog posts, customers, newsletter, submissions/mo, branches | plan columns NULL / absent semantics | Not wired | Undefined entitlements — owner decisions if Phase 02/03 wants them capped (`customers` counting marketing_leads is semantically unclear) |
| Feature flags (ai, page_builder, custom_domain, sso, white_label + builder/api/webhooks keys) | plans.features jsonb + boolean columns | `hasFeatureFor` exists server-side with **zero callers**; UI reads `hasFeature` to show/hide | **Owner decision — the entitlement model itself is inconsistent:** code FeatureKeys (allow_custom_domain, feature_ai_composer, …) do not match the jsonb keys (ai, page_builder, custom_domain, sso, white_label), and boolean columns contradict the jsonb (Premium features.custom_domain=true but allow_custom_domain=false; planHas checks columns first). No server-side feature enforcement was invented on top of an ambiguous model. Trial rule also noted: an `active` subscription with a future trial_ends_at unlocks all features in hasFeatureFor |
| No-subscription companies | — | enforceQuota: limit NULL → allowed; features: plan null → off | Posture per the recorded A5 default (unlimited bookings without a subscription); the feature/quota asymmetry is recorded, not changed |
| Stripe / billing | — | — | Parked (unchanged). Entitlements are read from plans/subscriptions only; no checkout or billing code touched |

Note on the residuals: closing the direct-API bypass + the count
race for services/staff would take a DB trigger or an admission-style
RPC. It was NOT built: tenants already sit over cap on staging (Acme:
17 staff on a 2-staff plan), so a hard DB cap changes live behavior
for existing tenants the moment it lands — a commercial/policy call
for the owner, with the mechanism ready to build on request.

### WS5 — OD-Q2-1 location-scoped scheduling (decision recorded, nothing built)

Recorded in the decision register
(`~/workspace/que-core-first/decisions/decision-register.md`, OD-Q2-1)
and here: **no location-scoped scheduling model exists.** Locations
carry name + timezone only; bookings, services, availability and
time-off have no location reference; the evaluator has no location
dimension. `staff_members.location_id` exists as a label and is read
by nothing. The missing contract, precisely: (1) location on
availability/time-off; (2) `bookings.location_id` set on every entry
point and carried through reschedule; (3) the authoritative evaluator
taking location as an admission dimension under the strict
offered-set rule; (4) an effective staff–location assignment the
evaluator consumes (+ D7 consequences); (5) company- vs
location-timezone day-boundary semantics. Owner pick requested:
DEFER (recommended for Core) or DESIGN. No behavior invented or
implemented.

### Battery

Final tree (after the last code commit, `35c9e384` + this handoff):

- Canonical suite (`vitest run tests/unit`): **3973 passed / 0 failed
  / 9 skipped** (287 files) — base branch was 3963/0/9; the +10 are
  this round's WS1d unit tests.
- tsc: **176 error sites = the 176 baseline**; zero errors in any
  file this round touched.
- Scope guard (`SCOPE_DECLARATION=.scope/muse.json bun run
  check:scope`): **exit 0 — 20 changed paths, 20 in scope, 0 human
  review, 0 violations** (declaration type `backend`, base b2b3c05d).

### Unresolved / owner decisions

- OD-Q2-1 (WS5): DEFER vs DESIGN the location-scoped scheduling contract.
- WS4: locations caps undefined; feature-flag model inconsistent
  (keys + column/jsonb conflict) with zero server-side enforcement —
  needs an authoritative entitlement ruling before enforcement is built.
- WS1e owner decisions: conversation training-vault public-read
  policy (Phase 03); Phase 02 member-manage family; Phase 03
  workflows member-manage.
- F-Q1-1 is FIXED by WS1d; the account page's Link button needs the
  one-line `relink: true` follow-up in the frontend lane.
- Q1 harness tenant provisioning (base-branch item): the harness's
  reschedule/sweep checks now fail on Acme's exhausted Free quota —
  provision a dedicated tenant like the runner does.
- Production application of 20261203210000 (Q1) and this round's
  20261204090000 / 100000 / 110000 / 120000 / 130000 remains
  owner-authorized-only; nothing in this round touched production.

---

## PLATFORM AUTH & SESSION ENFORCEMENT — 2026-12-04 (Muse, backend lane)

Branch `muse/auth-session-enforcement` @ 58cc43b3 (pre-handoff head) (descends from
`muse/backend-security-hardening` @ 1164b96e). Draft PR into
`muse/backend-security-hardening`. Production NEVER touched. Staging changes:
two migrations applied + two recorded config corrections (below). All proofs
ran against a disposable GoTrue/PostgreSQL/PostgREST lab at staging-identical
versions (gotrue v2.189.0, postgres 17.6.1.136, postgrest v14.12) plus a live
staging probe — evidence in `docs/evidence/auth-enforcement/`, reproducible
via `scripts/qa/auth/run.sh`.

### Item 1 — Revoked-session rejection: FIXED + PROVEN

Definitions covered: logout, refresh revocation/reuse, password change,
admin ban, session-row deletion. Audit of the "before" state (lab baseline
phase, staging-equivalent config):

- Server functions: `requireSupabaseAuth` validates signature+expiry via
  `getClaims` only — no revocation or ban visibility. A revoked token passed
  every protected function until expiry (staging `GOTRUE_JWT_EXP=3600`).
- Data API (PostgREST): signature+expiry only. Baseline lab: logged-out,
  session-deleted, password-changed-sibling and banned tokens ALL still read
  data (HTTP 200).
- GoTrue's own `/user` DOES reject after logout / session deletion /
  password change (403), but does NOT reject a banned user's live token
  (200) — ban only blocks fresh sign-in (400).

Fix (two layers, one source of truth):
- Migration `20261204140000_session_revocation_enforcement.sql`
  (**staging-applied; production-pending**): `public.current_session_active()`
  — no-arg SECURITY DEFINER probe deriving session+user from the caller's own
  verified JWT (cannot probe anyone else); a session is inactive when its
  `auth.sessions` row is gone or the user is banned.
  `public.enforce_active_session()` — PostgREST `db_pre_request` hook
  rejecting any session-bound token whose session is inactive (42501 →
  HTTP 403). Non-session tokens (anon, service_role) pass untouched.
- Server functions: `requireActiveSession` middleware
  (`src/lib/session-guard.server.ts`, fail-closed) added after
  `requireSupabaseAuth` at **all 375 protected sites across 89 files**
  (`src/lib/*.functions.ts` + `ops-briefing.ts`). Route-file server functions
  (frontend lane, e.g. `account.security.tsx`) are not in this lane's scope;
  their data access is still covered by the DB hook, and the guard is
  available for adoption.
- Staging wiring (reversible, recorded): staging compose backup taken, then
  `PGRST_DB_PRE_REQUEST: public.enforce_active_session` added to the rest
  service and rest recreated. Live staging probe (fresh disposable user,
  deleted after): anon 200, service_role 200, live session 200 + RPC true,
  post-logout replay **403**, banned live-session replay **403**, staging
  healthz ok.
- Lab enforced phase: R1b/R2b/R3b/R4b all PASS (403). Residual limitation,
  stated precisely: **refresh-token reuse is NOT detected by GoTrue v2.189
  in this configuration** — a rotated-away refresh token stayed exchangeable
  past the reuse grace (tested at 0s and 13s), and reuse does not revoke the
  family (lab R5a/R5c GAP). Bound: explicit logout/session deletion kills
  refresh immediately (R5b PASS, 400) and — with this round's hook — kills
  the access token at the Data API + server functions at once. Compensating
  controls: 3600s access-token expiry; session deletion is now effective
  platform-wide. Closing the refresh-reuse gap itself is a GoTrue
  configuration/version question — **OD-AUTH-3**.

### Item 2 — GoTrue MFA + assurance: MACHINERY ESTABLISHED, mandate = owner decision

Inventory: **two parallel MFA systems, neither enforced anywhere.**
(a) Legacy custom "Phase 27": hand-rolled TOTP + `mfa_secrets` table storing
**plaintext Base32 secrets** (the migration comment claiming Vault encryption
is false) + hashed recovery codes; enrollment-only wiring; its verify /
recovery-consume / required-check functions have zero production callers.
(b) Native GoTrue MFA: `auth.mfa_factors` exists, **0 factors enrolled** on
staging; client-side enrollment pages exist; nothing reads AAL afterwards.
No `aal`/`amr` check existed anywhere in the codebase.

Established this round:
- Native GoTrue TOTP proven end-to-end in the lab: enroll → challenge →
  verify → token carries `aal2` + `amr [password, totp]` (M1/M2 PASS);
  an AAL2-gated RPC accepts AAL2 and rejects AAL1, unenrolled users, and a
  forged-`aal` token signed with a wrong key (M3/M4/M5 PASS).
- Server-side machinery: `requireAal2` / `assertAal2`
  (`src/lib/session-guard.server.ts`, +8 unit tests) reading the `aal` claim
  from the signature-verified token, ready to compose into any protected
  function's middleware chain; the DB-layer pattern (claims-checking RPC) is
  proven by the lab probe.
- **OD-AUTH-1 (owner decision): mandatory-MFA scope.** The surfaces that
  should require AAL2 once the owner rules (from the audit, all currently
  AAL1): super-admin console (`admin.functions.ts` assertAdmin family,
  `platform-settings.functions.ts` incl. provider/SMTP settings via
  service-role client, `sso-scim.functions.ts` incl. SCIM token issuance),
  company-secret writes (`integrations.functions.ts saveCompanySecrets`),
  subscription/plan changes (`setTenantPlan`, `upsertPlan`, `deletePlan`),
  role management (`permissions.functions.ts`). Recommended default: require
  AAL2 for the super-admin family first (the platform's own keys to the
  kingdom), owners next. NOT applied unilaterally: gating the owner's own
  console before they have a GoTrue factor enrolled would lock them out —
  enrollment must come first, and "who must enroll" is product policy.

### Item 3 — Auth entry-point audit: COMPLETE (inventory)

- Business login (`auth.tsx`): GoTrue email+password, email OTP code, magic
  link, sign-up — all AAL1 sessions; app-level rate-limit guard present
  (5/email+IP, 50/IP per 15 min via `auth-protection.functions.ts`).
- Customer login (`u.$slug.login.tsx`): same mechanisms + tenant binding;
  **no app-level rate-limit guard on this route** (cross-lane fix: call the
  existing `checkAuthRateLimit` — route file is frontend lane; recorded for
  Codex) — provider posture is Item 4.
- Lovable OAuth (Google, customer login only): token exchange happens inside
  the external `@lovable.dev/cloud-auth-js` package — **not auditable from
  this repo**; result installed via `setSession`. No OAuth provider is
  configured in staging GoTrue itself. **OD-AUTH-4**: the production auth
  path for Google sign-in depends on an external hosted broker; owner to
  confirm that's the intended long-term posture vs native GoTrue OAuth.
- Management tokens: bearer capabilities by design (not sessions) — one
  booking each, DB-side rate caps + policy in the RPCs (prior rounds).
- API v1 / developer keys: `authenticateApiV1` is a permanent 410;
  `admin.api-keys.functions.ts` delegates to retired stubs (enabled-but-dead
  surface — can only produce unusable keys); governed developer keys can be
  *issued* but no code path *verifies* them (containment state, Phase 03).
- SCIM bearer: live machine auth, super-admin-minted, constant-time
  compare — classified as designed.
- SSO/SAML: config storage only; no login flow exists (nothing to enforce).
- Phone auth: **was enabled in staging GoTrue with autoconfirm and no SMS
  provider and zero code usage** — corrected on staging (below).
- Test-access codes: HMAC-gated mechanism, fail-closed — as designed.

### Item 4 — Provider-side protections: VERIFIED (lab, staging-equivalent config)

Staging GoTrue sets NO `RATE_LIMIT_*`, `PASSWORD_*` or `SECURITY_*` keys —
v2.189 built-in defaults are the effective posture. Lab probes:
- **Password grants: no 429 in 45 rapid attempts** (L1) — provider-side
  password-guessing throttling does not fire at defaults at this volume;
  the app-level guard (business login only) is the current compensating
  control. **OD-AUTH-2**: set explicit `GOTRUE_RATE_LIMIT_*` values (and a
  password policy, below) on staging + production — values are a policy
  pick, so not set unilaterally.
- Recovery (`/recover`): aggressively limited by default (429 from the 2nd
  rapid request in sequence, L2 PASS-as-observed).
- Enumeration: `/recover` existing vs nonexistent indistinguishable (200/200,
  E1 PASS); sign-in wrong-password errors identical (E2 PASS); **re-signup
  of an existing email returns 422 under `GOTRUE_MAILER_AUTOCONFIRM=true`**
  (E3) — an enumeration signal that exists *because* autoconfirm is on;
  changing autoconfirm changes the signup product flow → part of OD-AUTH-2.
- Password policy: GoTrue default minimum length **6**, no composition —
  5-char rejected (P1 PASS), 6-char letters-only accepted (P2). Email
  change: GoTrue default requires confirmation via the mailer paths
  (secure email change is NOT enabled in staging config — single
  confirmation); recorded under OD-AUTH-2.
- Staging correction applied (reversible, recorded): `ENABLE_PHONE_SIGNUP`
  true→false in the staging stack `.env` (backup taken), auth service
  recreated, full staging probe re-run green. Rationale: no code path uses
  GoTrue phone auth and no SMS provider is configured — an enabled-but-
  unintended public signup surface. Production untouched (same template
  default likely; owner's call under OD-AUTH-2).

### Item 5 — Invitations + recovery: CLASSIFIED, two defects fixed

- **Team invitations: the feature is NOT wired in production.** A complete
  library exists (`invite-hygiene.server.ts`: 256-bit tokens, SHA-256 at
  rest, 72h expiry, service-role-only table) with **zero production
  callers**, no acceptance route, and no server function writes
  `company_members` anywhere in `src/lib/*.functions.ts`. Wiring it needs a
  route (frontend lane) + a product decision → **DEFERRED with reason**
  (OD-AUTH-5), not silently half-built here.
- Fixed within backend scope anyway (the library must not be a trap when
  wired): **invite consumption is now atomic** — conditional update
  (`consumed=false, revoked=false, expires_at>now`) + row check closes the
  two-accept race; regression test added (32/32 invite+guard tests green).
  Migration `20261204150000` (**staging-applied; production-pending**) fixes
  `cleanup_expired_invite_tokens()` — it referenced a non-existent
  `expired_at` column and would have errored on every call.
- Recorded defects NOT fixed (design-level, owner-visible):
  `verifyStepUp()` records a step-up confirmation **without verifying any
  credential** (its own comment admits it) — must never be wired as an auth
  control in this state; the custom `user_sessions` registry in the same
  module does not reflect GoTrue sessions (revoking a row there terminates
  nothing — Item 1's hook is now the real session-revocation path);
  `email_exists_globally()` is never called; the claimed global-email rule
  is unimplemented.
- **Password recovery: COMPLETE as designed** — pure GoTrue recover flow
  (issuance/expiry/single-use are GoTrue's), triggers in both login routes +
  a service-role support trigger. One frontend-lane observation: the
  reset-password page gates on *any* session rather than specifically a
  recovery session (recorded for Codex). **MFA recovery codes: DEFERRED**
  — GoTrue has none natively; see the plan (§6 of
  `docs/auth-mfa-key-rotation-plan.md`).

### Item 6 — Legacy MFA migration + key-rotation plan: DELIVERED (plan only)

`docs/auth-mfa-key-rotation-plan.md`: inventory (plaintext legacy secrets,
0 enrollments on staging, Vault-encryption comment false), the retirement
path (census → freeze → re-enroll into GoTrue MFA → drop tables as the
point of no return), and the rotation plan with honest blast radii —
**JWT-secret rotation signs out every user and makes all TOTP factors
unreadable**; anon/service_role re-issuance must land in the same window.
Nothing executed; the standing owner deferral on rotation is respected.

### Item 7 — Adversarial proof environment: DELIVERED

`scripts/qa/auth/` — disposable compose stack (placeholder secrets, loopback
ports), `setup.sql` fixtures, `enforcement.sql` (byte-identical to the
migration), the `adversarial.ts` harness (30 checks: S/R/M/E/P/L families),
`run.sh` orchestration, README with recorded deviations. Final run:
**baseline phase** — 4 Data-API GAPs (the Item 1 problem), GoTrue-layer
behaviour mapped; **enforced phase** — all revocation replays rejected,
MFA suite green, harness exit 0. Known GAPs carried openly: R4a (GoTrue
`/user` ignores ban — covered by the DB layer instead), R5a/R5c (refresh
reuse, above). Lab containers torn down after the run; the definition is
committed for reproduction.

### Battery

Canonical suite **3982 passed / 0 failed / 9 skipped** (base 3973/0/9 —
delta exactly the +9 new tests: 8 session-guard + 1 invite-race). tsc
**176 sites = baseline** with per-file+code diff 0 and 0 sites in new files
(baseline recomputed independently at 1164b96e in a scratch worktree).
`build:staging` exit 0 (SSR verified). Scope guard
(`SCOPE_DECLARATION=.scope/muse.json`, backend, base 1164b96e): **110
changed paths, 110 in scope, 0 human review, 0 violations**. Note: the
mechanical middleware change initially broke 3 payments auth pins
(`core-deferrals-gating`, `payments-owner-guards`) that string-match the
middleware array; the pins were updated to the session-guarded chain with
their intent (auth-gated, fail-closed, middleware before handler)
preserved — commit `58cc43b3`.

### Staging changes made by this round (all recorded, all reversible)

1. Migration `20261204140000` applied (functions + grants; catalog-verified).
2. Migration `20261204150000` applied (cleanup function recreation).
3. Staging rest service: `PGRST_DB_PRE_REQUEST` added (compose backup at
   `/var/tmp/staging-compose-backup-*`); rest recreated.
4. Staging auth: `ENABLE_PHONE_SIGNUP=false` (`.env` backup at
   `/var/tmp/staging-env-backup-*`); auth recreated; probe re-run green.
   Both migrations are **production-pending**; production config untouched.

### Owner decisions outstanding from this round

- **OD-AUTH-1** — mandatory-MFA scope (recommended: super-admin family first).
- **OD-AUTH-2** — explicit GoTrue rate-limit + password-policy values;
  secure email change; autoconfirm posture; production phone-signup flag.
- **OD-AUTH-3** — refresh-token reuse posture (accept the documented bound,
  or fund a GoTrue config/version investigation).
- **OD-AUTH-4** — Google sign-in via the external Lovable broker vs native
  GoTrue OAuth.
- **OD-AUTH-5** — wire the team-invitation feature (route + this library,
  with the step-up module redesigned or excluded) or retire the library.
- Production application of migrations `20261204140000` + `20261204150000`
  and the production `PGRST_DB_PRE_REQUEST` wiring.
