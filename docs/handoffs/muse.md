# Handoff — Muse

**Agent:** Muse (sole writer of this file; every agent may read it).
**Policy:** `docs/handoffs/README.md` governs this file's structure.
**Branch:** `muse-on-backend` · **Common baseline:** `afb7fb82b80f672dcd2c9e3913590a825cba76e7`
**Branch start (this continuation):** `31f654e6c0c9cb64325539b3775fcc00464be568`
**DST-A round start:** `ae9482f81e228464337459bbb5c5d04c5ad7304e`
**Head:** the DST-A implementation commit (WS7) plus this file's record
commit, which changes only this file's text.
**Scope declaration:** `.scope/muse.json` — type **`backend`** (switched
from `mixed` in this continuation; selected explicitly via
`SCOPE_DECLARATION=.scope/muse.json bun run check:scope`).
**Last updated:** 2026-11-27.

> Phase 01 is **not cleared, not merged and not deployed**. `main` remains
> at the baseline. The release gate is **NOT CLEARED** — gates 1, 2, 4, 5
> stay conditional on the migration apply (H-6); gate 7 stays blocked on
> the Resend inputs.

## Current task and status

Phase 01 continuation — six workstreams: coordination policy (WS1),
scope-guard completion (WS2), browser-evidence repairs (WS3), Core API
contract review (WS4), DST-A owner record (WS5), observability
verification (WS6). **Status: COMPLETE** with the exceptions stated
plainly in each section (personas residue, failure traces, alerts).

**DST-A implementation round (2026-11-27, owner decision Option A
executed): COMPLETE at disposable-DB level** — the strict offered-slot
admission migration is written and proven (WS7) but **NOT applied to
staging or production**; applying it joins the OD3 set (H-6).

## Branch state

| Commit | What |
|---|---|
| `afb7fb82` | Common baseline |
| `1cfa2d24` | Phase 01 Assurance B — testing-baseline record |
| `b76874fe` | Phase 01 Assurance A — disposable-DB proofs (DST, rollback-state, true concurrency) |
| `8bba59ed` | Phase 01 browser verification — TM-1/TM-2/TM-3, sign-in fixture, failure traces |
| `22294500` | Phase 01 observability — correlation context, redaction, prepared ops artifacts |
| `fdd7f3bd` | Per-agent scope declarations — `SCOPE_DECLARATION` in the guard, `.scope/muse.json`, this handoff |
| `31f654e6` | Scope-tooling verification record (branch start for this continuation) |
| `017a7b66` | **Continuation:** coordination policy + `dashboard-ui` scope type + backend reconciliation + browser-evidence repairs |
| `ae9482f8` | Continuation verification record |
| `f1046cd8` | **DST-A fix (WS7):** migration `20261127120000_strict_offered_slot_admission.sql`; DA-4/DA-5 flipped to rejection proofs; new `strict-offered-slot.local.sql` (SO-1..SO-5); harness wiring; G1 contract-test correction |
| *(this record commit)* | This file only |

## WS1 — Coordination policy: COMPLETE

- `docs/handoffs/README.md` created (Muse is its sole writer per the
  brief): structure, sole-writer rule per file, read-all/write-own,
  required handoff-record fields, directed-handoff fields, the status
  vocabulary (PENDING / ACKNOWLEDGED / IN_PROGRESS / BLOCKED /
  COMPLETE), acknowledgment only in the receiver's own file, peer
  reading via `git show origin/<branch>:<path>`, and the rule that a
  handoff is not authorization. Antigravity files are **RESERVED** —
  role unassigned; nothing was invented for Antigravity.
- Repo `AGENTS.md` had no coordination pointer; exactly one concise
  "Multi-agent coordination" section was added. Nothing else changed.
- **Peer state (verified 2026-11-27):** no Codex handoff or scope files
  exist on any branch — `origin/integration/que-home-reporting`
  (3aeec7e4), local `codex/core-booking-ui`, and local
  `integration/home-handoff-work` contain no `docs/handoffs/` and no
  `.scope/` files. **There are no incoming Codex handoffs.** Absence
  recorded, not fixed — Codex's files are his to create.

## WS2 — Scope guard completion: COMPLETE

- **`dashboard-ui` type added** (for Codex) by enumerating the tree as
  it actually is: there is **no** `src/routes/dashboard/` directory —
  the authenticated dashboard lives at `src/routes/_authenticated/
  dashboard.tsx` + `dashboard/**`, and dashboard components are
  interleaved in `src/components/` with non-dashboard code, so the
  component allow-list enumerates the workspace components evidenced by
  the shell's imports (dashboard-shell, business-home, live-workline,
  owner-workspace-runway, staff-flow-view, team-shell, customer-shell,
  workspace-*, …) plus the component subdirectories. Also allowed:
  `src/styles/dashboard-fixes.css`, the visual contracts
  (`brand.ts` / `typography.ts` / `icon-policy.ts` / `icon.tsx`),
  `docs/handoffs/codex.md`, and the selected declaration file.
  Explicitly forbidden: `*.server.ts`, `*.functions.ts`,
  `src/lib/adapters/**`, `src/routes/api/**`, `supabase/**`, any SQL,
  `tests/**`, `scripts/**`, `ops/**`, `.github/**`, `public/**`,
  `AGENTS.md`, root `change-scope.json`, peer scope/handoff files.
  Honest gaps (recorded in the config comment, default-deny rather than
  broad allows): the `admin.*` / `account.*` route families (not part of
  the booking workspace surface), retired `dash`-prefixed routes,
  `package.json` / `bun.lock`, and the `src/styles.css` monolith.
- **`backend` type reconciled** to enumerate Muse's full surface
  without the `mixed` `**` escape hatch — now including `tests/**`
  (with `tests/e2e/**` deliberately un-forbidden), `ops/**`,
  `src/lib/adapters/**`, `AGENTS.md`, `.scope/muse.json`, `bombadil/**`.
  All 25 historical Phase 01 diff paths verified covered. Backend still
  forbids every dashboard-ui path, the visual contracts, and `*.css`.
  The guard code itself needed no changes (types are config-driven);
  root `change-scope.json` was **not** edited.
- **`.scope/muse.json` switched `mixed` → `backend`** (base unchanged).
- **Guard runs on the landed tree (exact):**
  - `SCOPE_DECLARATION=.scope/muse.json bun run check:scope` →
    **exit 0** — `declaration=.scope/muse.json type=backend
    base=afb7fb82… — 30 changed path(s): 30 in scope, 0 human review,
    0 violation(s)`. No path in the full branch diff falls outside the
    reconciled backend scope; no rule was weakened to pass.
  - Default mode (`bun run check:scope`, root declaration, landing
    range) → **exit 0** — 10 changed paths, 10 in scope, 0 review,
    0 violations.
- **Tests:** `tests/unit/scope-guard.test.ts` — **38 passed** (26 prior
  + 12 net new/changed): dashboard-ui allows a real dashboard path and
  denies a server function, an API route, a migration, a test file, and
  a public/marketing route (each a separate assertion); backend allows
  `tests/e2e/**` and `ops/**`; backend denies a dashboard route and
  `brand.ts`; one prior test that contradicted the brief (backend
  forbidding `tests/e2e/**`) was corrected, and the default-deny control
  now uses a peer scope file because `.scope/muse.json` is deliberately
  allow-listed as coordination metadata.

## WS3 — Browser-evidence repairs: COMPLETE (with stated residue)

Staging test dataset is the operative seed (no repo persona seed
exists). All data changes were staging-only, applied in one idempotent
transaction, and are exactly:

| Change | Table / id |
|---|---|
| Beam Co booking-accepting provider | `staff_members` id `be000000-0000-0000-0000-000000000001` (company Beam Co `458676d7-…`, display "Beam Provider", user_id = owner-b, sort_order 0) |
| Provider availability | `staff_availability` ids `be000000-…-0100` + weekday (0–6), 09:00–17:00 |
| customer-a customer linkage | `customer_accounts` id `be000000-0000-0000-0000-000000000301` (customer-a ↔ Acme) |

Verified after the change: the authoritative evaluator offers Beam Co
**20 slots today / 29 on +7d** (was 0 executable paths before).

- **Super-admin persona — spec-side repair, seed-side impossible.**
  `super@test.lovable.dev` can never hold the role: the trigger
  `guard_super_admin_assignment()` whitelists super_admin emails to
  `admin@qubickle.com`, `devrahmanbd@gmail.com`, `admin@test.local`
  (assignment as any other email raises). The staging seed's real
  super_admin is **`admin@test.local`** (exists, holds the role row,
  sign-in verified). Specs corrected to that account:
  `tests/e2e/fixtures/tenants.ts` (`SUPER_EMAIL`),
  `tests/e2e/rbac.spec.ts`, `tests/e2e/personas.spec.ts`. The guard was
  not weakened and no fake role row was planted.
- **customer-a — fixture completed; persona premise is a product
  question, not a data defect.** DB inspection found customer-a holds
  **no** `user_roles` row, **no** `company_members` row, **no** staff
  link, and owns **no** company — there is no workspace grant to remove.
  Its only defect was the missing `customer_accounts` link (now added).
  The personas failures come from the product itself: `/dashboard` is
  the universal post-auth landing for **every** authenticated user
  (route announcer "Workspace overview"; the shell renders), so a pure
  customer still "sees" the workspace home. The blocked-from assertions
  were **not** edited. This needs an owner/product decision (should a
  customer-only account land on `/dashboard` at all?) — see Open items.
- **TM-4 — repaired.** The `/_tanstack` tests passed vacuously on 404
  (that transport is retired in the current build — `src/start.ts`
  mounts no handler; the real server-function transport is
  `/_serverFn/<hash>`). `tests/e2e/cross-tenant-isolation-proof.spec.ts`
  was rewritten: (1) the browser probe uses the **real** Beam Co id
  resolved from the seed (the hardcoded UUID named no company); its
  secondary assertion now uses the product's measured denial vocabulary
  ("403 / you don't have access" — the page never said "forbidden"), and
  the body is read only after the app settles past its SSR shell;
  (2) the cancel test calls the real RPC `cancel_booking_by_customer`
  with a mismatched email against a real RLS-resolved booking and
  asserts rejection + unchanged status (was: a fake booking UUID via
  the retired endpoint); (3) the token test calls
  `booking_by_management_token` with an unknown token and asserts null;
  (4) a deliberately named test asserts `/_tanstack` POST+GET return
  404 — absence asserted as absence, never as route proof.
- **Booking walk completed** (`cross-tenant-booking.spec.ts`): the
  wizard requires an explicit staff pick, an exact "Continue" (the
  calendar's "Next month" also matches /next/i — measured), and the
  details name field is label-driven (`getByLabel(/full name/i)`; the
  old attribute/placeholder locator could never match). No assertion
  was weakened.
- **personas timing repair:** `expectBlocked` now polls for denial copy
  instead of reading the body immediately (measured race: the denial
  renders after the shell paints).
- **Re-run results** (FS-6 discipline: own preview on port 3232,
  healthz-gated, JSON + skip accounting; a first attempt with a broken
  Chromium path — the config's sandbox-only fallback — was diagnosed
  and discarded, not counted):
  - `cross-tenant-booking.spec.ts`: **3 passed / 0 failed / 0 skipped —
    PASS.** The previously skipped post-booking isolation assertions now
    EXECUTE: a real booking is created on Beam Co and both dashboards
    stay isolated (was 2/0/1).
  - `cross-tenant-isolation-proof.spec.ts`: **4/0/0 — PASS** (was 1/2).
  - `rbac.spec.ts`: **20/0/1 — PASS** (was 19/1/1; the super_admin test
    passes via `admin@test.local`; the 1 skip is the pre-existing
    conditional skip "owner B cannot delete owner A's media_assets").
  - `personas.spec.ts`: **45/3/0.** The 3 remaining failures, none
    hidden: (a) "customer blocked from /dashboard" — the product renders
    the universal workspace shell for a customer-only account (above;
    owner/product decision); (b) "can POST analytics event without
    auth" — `POST /api/public/track` returns 403, spec expects
    200/204 (pre-existing contract question, failing identically in
    Phase 01); (c) "cannot subscribe newsletter with invalid email" —
    returns 403, spec expects 400 (same class). (b)/(c) are endpoint
    contract questions, not fixture defects; their assertions were not
    edited to fit.

## WS4 — Core API contracts: review COMPLETE, no gaps implemented

No incoming Codex handoffs exist (WS1), so each contract was verified
against the code directly:

| Contract | State (verified by code read, 2026-11-27) |
|---|---|
| Booking list / date-range | `listBookingsInRange` (`src/lib/bookings.functions.ts`) is the canonical range contract — **preserved, no second range API created**; `listMyBookings` for the customer view |
| Booking details + lifecycle | `transitionBookingForOperator`, `rescheduleBookingForOperator` (operator, capability-gated, transactional RPCs); token family in `booking.functions.ts` (`getBookingByToken`, `cancelByToken`, `confirmBookingByToken`, `rescheduleByToken`) |
| Availability + admission | `getAvailableSlots` → `availability_slots_authoritative` (single evaluator for page + agent); admission shares the evaluator — and since the DST-A fix (WS7) also enforces offered-set membership at the DB boundary; that migration is **unapplied**, so live behavior changes only when the OD3 apply runs |
| Public booking | `createPublicBooking`, `getBookingConfig` |
| Services / staff / customers | `services.functions.ts`, `staff.functions.ts`, `customer-directory.functions.ts`, `customers.functions.ts` families present |
| Released capacity + waitlist | `workflows.functions.ts` (`listWaitlist`, `joinWaitlist`); offers are RPC/cron-driven (`offer_waitlist_slot`) — there is deliberately no separate read-side offer function |
| Tenant scope / roles | owner + staff only; **no manager role exists and none was introduced**; no location-to-booking/service/staff relationships added or implied |

No verified missing or defective backend behavior was found, so **no
backend code changed** in this workstream.

## WS5 — DST-A: OWNER_DECISION_REQUIRED (no implementation)

**Proposed invariant (verbatim in substance):** "A booking may be
admitted only when its exact submitted instant matches a currently
offered slot from the authoritative availability calculation for the
relevant company, service, staff member and party size. The comparison
must use the exact instant, not merely the displayed local time."

Consequences, plainly: (1) **Off-grid requests** (e.g. a 12:07 start
when the grid offers :00/:15/:30/:45) would be **rejected** instead of
admitted as today. (2) **API/agent bookings** submitting arbitrary
instants would have to submit an offered instant or be rejected —
integrations could no longer book "any time that is arithmetically
free". (3) **The fall-back repeated hour**: on the Toronto fall-back
day discovery offers 01:30 once (as EST, 06:30Z); the non-offered 01:30
EDT instant (05:30Z) would be rejected instead of admitted as today.
Unchanged either way: same-instant double-booking is already
impossible. Reproductions remain pinned as DA-4/DA-5 in
`docs/regressions.md`. No code and no migration were written.

**Decision taken (2026-11-27): Option A — strict offered-set
admission.** Implemented the same day; see WS7. This section is
retained as the decision record.

## WS6 — Observability verification: COMPLETE (repo-side; live read-only)

- **Targeted unit suites** (server-error-context,
  middleware-correlation, server-error-payload, unhandled-error,
  client-error-context, metrics-exposition): **41 passed / 0 failed**.
- **Alert rules:** `promtool check rules ops/prometheus/que-alerts.yml`
  → **SUCCESS, 20 rules**. **Dashboard:**
  `ops/grafana/que-backend-observability.json` parses (14 panels).
  **Metric cross-check** against the series the app actually emits
  (`# TYPE` declarations in `src/lib/metrics.server.ts` +
  `src/lib/tenant-domain-metrics.server.ts` = 20 `que_*` series + `up`):
  the alerts reference 18 series, the dashboard 19 — **every referenced
  series is emitted; no referenced-but-never-emitted series; no
  placeholder metrics created.** (The pre-existing in-repo rules over
  the never-emitted `http_requests_total` remain a known audit note
  under H-4.)
- **Release attribution: ABSENT** (re-verified by grep — no code reads
  any release variable; the adapter omits `release` deliberately and a
  test pins the absence). Owner action stands (H-5).
- **Live snapshot (read-only, taken 2026-11-27T11:05Z via
  `scripts/observe-snapshot.sh`; this is a fresh observation, not the
  2026-11-26 verification):** Metrics **OBSERVED** (`up{job="que-
  staging"}` = 1, 32 series / 27 app families,
  `que_companies_total` = 4) · GlitchTip **OBSERVED** (2 unresolved
  issues, latest event 2026-11-27 07:32Z) · `platform_errors`
  **OBSERVED, classification now flowing** (347 rows; 27 classified —
  26 hydration, 1 other; `source='server'` rows 0, i.e. no fallback) ·
  Logs **OBSERVED but quiet** (que-staging stream exists; 0 lines in
  the last hour, newest 2026-11-26T15:13Z; Alloy drops 0) · Alerts
  **NOT OBSERVED** (0 of 56 loaded rules reference QUE — the prepared
  rules are still not installed; H-4). Nothing was installed, imported,
  or mutated.
- **Failure-trace status (carried from Phase 01, unchanged):** 2 of 6
  end-to-end (malformed call → GlitchTip; hydration →
  `platform_errors` with `context.kind`); auth failure recorded only in
  GoTrue's log silo; DB failure proven in the disposable DB only;
  **authorization denials and 404s still leave no record** (unobserved);
  the correlation id's live end-to-end join remains proven by unit
  tests, not live.

## WS7 — DST-A implementation (owner decision Option A): COMPLETE (disposable-DB level; migration NOT applied)

- **Decision executed:** the WS5 invariant, verbatim — a booking or
  reschedule is admitted only when its exact submitted `timestamptz`
  instant equals a slot start returned by
  `availability_slots_authoritative()` for the relevant company,
  service, staff member and party size; comparison on the exact
  instant, never the displayed local time.
- **Migration:** `supabase/migrations/20261127120000_strict_offered_slot_admission.sql`
  (one forward-only file; the number `20261125070000` was deliberately
  NOT used — it is reserved by the held D-1 fix on
  `muse/d1-fingerprint-fix`). It adds the internal helper
  `public.is_offered_slot_authoritative(...)` (EXISTS over
  `availability_slots_authoritative` for the company-local date of the
  instant; EXECUTE revoked from PUBLIC) and re-creates three function
  bodies **verbatim from their governing definitions plus the check
  only** (builder-verified: admission +13 lines, token reschedule +11,
  operator reschedule +14; zero lines removed).
- **Entry points bound (inside the DB functions, so every caller is
  bound):** `create_public_booking_serialized_internal` — which binds
  the public admission wrapper, the recurring-series RPC
  (`create_public_booking_series` calls the internal per sibling), and
  the waitlist accept/refill path (which admits through the public
  wrapper); `reschedule_booking_by_management_token` (customer);
  `reschedule_booking_for_operator` (operator). No other
  booking-creating path exists: every `INSERT INTO bookings` in the
  chain belongs to this function family, and direct INSERT is revoked
  for anon/authenticated.
- **Rejection shape:** `RAISE EXCEPTION 'slot_not_offered'` with
  SQLSTATE `P0001` — the chain's availability-refusal convention,
  distinguishable from capacity/overlap refusals.
- **Ordering preserved:** the check sits AFTER the evaluator call and
  therefore after idempotency replay (A10) and duplicate collapse
  (A11) in admission, and after the operation-id replay in the
  operator reschedule — replays return the original booking without
  re-validation. A no-change reschedule is exempt (the booking's own
  occupancy hides its instant in the offered set, which has no
  exclusion parameter). Admission validates against the PRIMARY staff
  member's offered set (discovery's per-staff semantics); a NULL staff
  id now refuses as unoffered instead of passing to a NULL comparison.
  One nuance, recorded plainly: a reschedule whose target is grid-valid
  but unoffered *solely because of the booking's own current
  occupancy* is rejected — the owner's rule applied literally; the
  offered set cannot exclude the booking itself.
- **Proofs (disposable DB only):** `dst-admission.local.sql` updated —
  DA-1 (offered fall-back instant admitted), DA-2 (same-instant
  re-admission refused), DA-3 (spring-forward unchanged) still pass;
  **DA-4 (non-offered 05:30Z repeated-hour) and DA-5 (off-grid 12:07)
  now REJECTED** with `slot_not_offered`/P0001, no booking row, key
  not burned. New `tests/security/strict-offered-slot.local.sql`
  (harness-wired in `scripts/run-core-merge-disposable.sh`): SO-1
  staff modes (pinned-to-B at an A-only instant rejected; any-staff
  admitted with valid assignment), SO-2 idempotent replay after the
  slot ceased to be offered returns the original; a `slot_not_offered`
  refusal does not burn the idempotency key, SO-3 both reschedules
  (unoffered → rejected, booking fingerprint unchanged; offered →
  succeeds; no-change exempt; operator operation replay not
  re-validated), SO-4 waitlist (accept of the released offered slot
  succeeds; admission at an unoffered instant rejected), SO-5
  recurrence (offered weekly instances admitted; non-offered daily
  instances keep the preserved per-sibling rejected-with-reason
  outcome — no new recurrence policy).
- **Results:** `test:db:core` **exit 0 — 144 migrations applied, the
  identical 11 known failures, all 8 proofs LOCAL_SQL_OK** (incl. the
  flipped dst-admission and the new strict-offered-slot).
  Concurrency runner **CONCURRENCY_OK** (R1 20-way → exactly 1
  admitted; R2 offer race → 1; R3 6 identical concurrent submissions →
  1 booking, all callers returned its id). Rollback-state proof green
  in the same harness run (a rejected unoffered admission leaves no
  booking/lifecycle residue and does not burn the key — SO-2).
- **One contract-test correction (TypeScript):**
  `tests/unit/p3-availability-contract.test.ts` G1 asserted the literal
  `_exclude_booking_id` anywhere in the file last defining the token
  reschedule — in `20261125052000` that string occurs only in header
  comments, never in the reschedule body (the exclusion is passed
  positionally, `b.id`). With `20261127120000` as the defining file the
  proxy failed although the behavior is byte-identical. The assertion
  now checks the evaluator call's self-exclusion argument
  (`new_start, b.party_size, b.id`); the behavior is additionally
  proven at DB level (lifecycle proof + SO-3). No other TS changed.
- **NOT applied:** the migration has run only on the disposable DB. It
  joins the OD3 apply set (H-6) — now 12 migrations. Staging and
  production behavior is unchanged until that apply is authorized.

## Test commands and results (this continuation)

| Command | Result |
|---|---|
| `bunx vitest run tests/unit/scope-guard.test.ts` | **38 passed** |
| Targeted observability suites (6 files, above) | **41 passed** |
| `bunx vitest run tests/unit` (full canonical suite) | **3,720 passed / 1 failed / 9 skipped** (266 files) — delta vs the branch start (3,708/1/9) is exactly the +12 guard tests; the 1 failure is **F-1** (unchanged) |
| `bunx tsc --noEmit` (site set) | **176 sites**; site set **identical** to a fresh run on the unmodified `31f654e6` tree (LC_ALL=C sort + comm: 0 added, 0 removed) |
| `bun run build:node` | **exit 0** |
| `bun run build:staging` | **exit 0** |
| `SCOPE_DECLARATION=.scope/muse.json bun run check:scope` | **exit 0** — 30/30 in scope, 0 review, 0 violations (WS2) |
| `bun run check:scope` (default, landing range) | **exit 0** — 10/10 in scope |
| Playwright (chromium, port 3232 preview) | booking **3/0/0 PASS** · isolation-proof **4/0/0 PASS** · rbac **20/0/1 PASS** · personas **45/3/0** (3 = above) |
| `bun run test:db:core` (DST-A round) | **exit 0** — **144 applied** / identical 11 known failures / **8 proofs LOCAL_SQL_OK** (dst-admission DA-4/DA-5 flipped; strict-offered-slot SO-1..SO-5 new) |
| `bash scripts/run-assurance-concurrency-disposable.sh` (DST-A round) | **CONCURRENCY_OK** — R1 20-way → 1 admitted · R2 offer race → 1 · R3 6 identical → 1 booking |
| `bunx vitest run tests/unit` (DST-A round, final tree) | **3,719 passed / 2 failed / 9 skipped** (266 files) — the 2 = **F-1** (unchanged) + one `window-properties` 5000ms-timeout flake (a different case flaked in the pre-correction run; the file passes standalone — targeted re-run of both affected files **16/16**). Delta vs the continuation's 3,720/1/9 is exactly that flake; no test count change (the G1 change edits one assertion, adds none) |
| `bunx tsc --noEmit` (DST-A round) | **176 sites — set-identical** to a fresh run on the unmodified `ae9482f8` tree (LC_ALL=C sort + comm symdiff **0**) |
| `bun run build:node` (DST-A round) | **exit 0** |
| `SCOPE_DECLARATION=.scope/muse.json bun run check:scope` (DST-A landing range) | **exit 0** — 33/33 in scope, 0 human review, 0 violations (run on the implementation range; this record commit adds only this coordination file, itself in the declared backend scope) |

## Verified live vs verified locally vs unverified

- **Verified live (2026-11-27, staging only):** fixture repairs +
  evaluator slot counts; the four spec files' results above; the
  read-only observability snapshot; `admin@test.local` super_admin
  sign-in; peer-branch absence of Codex coordination files.
- **Verified locally (repo/worktree):** guard config + 38 tests; full
  suite; tsc site identity; both builds; promtool; metric cross-check.
- **Verified locally (DST-A round, disposable DB only):** the strict
  admission migration end-to-end — flipped DA-4/DA-5 rejections,
  SO-1..SO-5 entry-point coverage, concurrency runner, rollback-state
  proof — all on the disposable harness; **no live database was
  touched**.
- **Unverified / not established:** F-1's rendered containment behavior
  (H-1); the correlation id's live end-to-end join; browser-level
  behavior of any surface not in the four re-run spec files; production
  anything (untouched). **DST-A live behavior: admission/reschedule on
  staging and production still use arithmetic availability until the
  OD3 apply (H-6) runs the new migration — the fix is proven only
  against the disposable DB.**

## Incoming handoffs

**None.** No Codex handoff file exists on any branch (WS1). H-2's seed
repairs were executed by Muse directly on the staging fixture under
this continuation's brief (evidence in WS3) — H-2 is updated below
accordingly; Codex's own seed ownership is unaffected for repo seeds.

## Outgoing handoffs

A handoff is a request, **not permission**: it does not authorize
applying migrations, changing staging or production, installing live
alert rules, merging, deploying, or resolving owner decisions.

### H-1 → Codex — Verify the Locations containment against rendered behavior (F-1)
- **Requested action:** Determine from the rendered product whether the
  Locations table still keeps its width local to its own
  keyboard-focusable horizontal scroller; fix on the frontend branch if
  regressed.
- **Reason:** the unit pin fails (the suite's 1 failure) but a
  source-text pin cannot establish whether the behavior survived.
- **Acceptance:** rendered-behavior evidence, or a frontend fix with
  that evidence; regression-ledger F-1 entry updated.
- **Constraints:** do not restore the source-text pin as the fix.
- **Status:** PENDING (unchanged; still unverified)

### H-2 → Codex — Seed-data gaps blocking browser assertions
- **Status: COMPLETE (executed by Muse on the staging fixture under
  the continuation brief; recorded here for Codex's awareness).** Beam
  Co provider + availability and the customer-a `customer_accounts`
  link are in place (WS3, exact ids); the super_admin item was resolved
  spec-side to `admin@test.local` because the guard trigger makes the
  original persona impossible. The annotated skip now executes and
  passes (booking 3/0/0); rbac is 20/0/1. Remaining residue is the
  customer `/dashboard` premise — a product question for the owner,
  below, not a seed gap.

### H-3 → Owner — DST-A disposition
- **Status: COMPLETE.** Decision taken 2026-11-27: **Option A —
  strict offered-slot admission** (the WS5 invariant, verbatim).
  Implemented the same day on `muse-on-backend` (WS7): forward-only
  migration `20261127120000_strict_offered_slot_admission.sql`; proofs
  DA-1..DA-5 (DA-4/DA-5 flipped to rejections) and SO-1..SO-5 green on
  the disposable DB; concurrency runner still CONCURRENCY_OK.
- **Remaining:** the migration is **NOT applied to staging or
  production** — applying it is part of the OD3 set under H-6 and
  needs that authorization.

### H-4 → Owner — Install authorization for the prepared observability artifacts
- **Status:** PENDING (snapshot 2026-11-27 still shows 0 QUE alert
  rules loaded; nothing installed)

### H-5 → Owner — Release stamping for error attribution
- **Status:** PENDING (release still ABSENT, re-verified)

### H-6 → Owner — Migration apply (OD3) and the BE-1 ruling
- **Status:** PENDING (**12 migrations** now await the apply — the 11
  Core migrations plus DST-A `20261127120000`; all still NOT-APPLIED;
  release gates 1, 2, 4, 5 remain conditional on this)

### H-7 → Owner — CI restoration sequence (OD2)
- **Status:** PENDING (not re-queried in this continuation; last
  verified 2026-11-26: Actions disabled, stale Deploy runs
  44725151608 + 44726677856 queued — cancel before re-enabling)

### New owner item (from WS3) — customer-only accounts and `/dashboard`
- A customer-only account lands on the business workspace home
  (`/dashboard`) because it is the universal post-auth landing; the
  personas premise expects a block. Decide the intended customer
  landing, or accept the shell as the customer home. Evidence: personas
  45/3/0 with this as failure (a); customer-a holds no workspace grant
  of any kind.

## Outstanding owner decisions (register)

migration apply OD3 (now 12 migrations incl. DST-A `20261127120000`)
+ BE-1 ruling (H-6) ·
gate 7: Resend API key + production sender address · CI sequence OD2
(H-7) · OD1: 17-3 evaluator port ratification · OD4: scope-guard
mandatory-at-integration ratification · payments branch merge approval ·
D-1 landing approval · C-1 pick (QUOTA-LIVE recommended) · C-3 pick
(UNIFY-FULL recommended) · operator-create / operator-cutoff semantics ·
alert rules + dashboard install (H-4) · release stamping (H-5) ·
customer landing for customer-only accounts (new, above) · public
tracker endpoint contracts (`/api/public/track` 403 vs 200/204;
newsletter 403 vs 400 — personas residue).

**Release status: NOT CLEARED.**
