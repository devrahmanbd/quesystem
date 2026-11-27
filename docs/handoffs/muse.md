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

**Backend hardening round (2026-11-27): COMPLETE** — auth bypass
removed, layered rate limiting landed, DST self-exclusion edge
proven (WS8). One new finding, **F-H1**, requires a migration and
was recorded, not implemented (no migrations this round). Codex's
handoff and scope declaration now exist and are answered (WS8 /
Incoming handoffs); F-1's rendered verification was supplied by
Codex and accepted (H-1 updated).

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
| `5dc42124` | **Hardening round (WS8):** auth bypass removal + layered rate limiting (atomic Redis EVAL, hashed keys, trusted-proxy IPs, accurate Retry-After); 31 new tests in 5 files; SO-6 DST self-exclusion proof; personas spec corrections; `listWaitlist` projection fix |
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

## WS8 — Backend hardening round (2026-11-27): COMPLETE (one finding requiring a migration, F-H1)

Round brief: rate limiting + test reliability. Sub-branch
`muse/backend-hardening` from `ab4e7299`, landed by fast-forward.
**No migrations authored or applied; no deploy; no UI files touched**
(forbidden-path check on the final diff: backend sources, API routes,
tests, and this file only).

### WS-A — `@test.lovable.dev` bypass: REMOVED

- **What it was:** `src/lib/auth-protection.functions.ts` (old line
  24): `if (/@test\.lovable\.dev$/i.test(data.email)) return { allowed: true }`
  inside `checkAuthRateLimit` — an unconditional exemption from the
  auth brute-force RATE LIMIT (5 attempts / 15 min per email+IP via
  the `check_rate_limit` RPC). It did **not** bypass email
  verification, role checks, or sign-in itself: `verified-email.ts`
  contains no domain logic, and the only other tree-wide hit for the
  domain was one historical migration. Sole caller:
  `src/routes/auth.tsx` (`guardLimit`, before every sign-in/sign-up
  submit).
- **Dependents:** the seed personas (owner-a/-b, staff-a, customer-a)
  sign in through GoTrue with real passwords and are genuinely
  verified in the staging dataset — nothing depended on the bypass
  for verification. E2E specs that sign in via the Supabase client
  (rbac, rls-regression) never passed through it. UI-flow sign-ins
  now consume the real limit; the full personas + rbac runs below
  stayed well under it (no tripping observed).
- **Replacement:** the check is layered and fail-closed —
  `evaluateAuthRateLimit` (exported, unit-tested): per email+IP
  **5 / 900s**, then per-IP across all emails **50 / 900s**; denial
  carries the exact seconds to window reset; RPC failure denies with
  a 60s retry ("temporarily unavailable"), never a silent allow. The
  client IP now comes from trusted-proxy resolution (WS-B), not a
  raw forwarding header.
- **Proof:** `tests/unit/auth-rate-limit.test.ts` — a persona-domain
  identity is limited exactly like a control identity (5 allowed,
  6th denied, both), the IP layer trips at 50 across rotating
  emails, a different IP is unaffected, RPC failure fails closed,
  retry seconds are exact, and a source-level guard asserts **no
  file under `src/` references the persona domain** (regression
  tripwire if a shortcut is ever reintroduced).

### WS-B — Layered rate limiting: COMPLETE

Pre-existing map (inspected before changes): tiered limiter
(ANONYMOUS 60/60, AUTHENTICATED 300/60, API 120/60, INTERNAL
1000/60); Redis first with a **non-atomic INCR-then-EXPIRE**; Postgres
`check_rate_limit` RPC fallback (epoch-aligned fixed windows, atomic
upsert); fail-closed prefixes incl. `auth*`, `booking.create`,
`payment`; circuit breaker (5 failures / 30s); the triggered-event
payload carried the **raw key**; `clientIp()` trusted
`cf-connecting-ip` → `x-forwarded-for[0]` → `x-real-ip` blindly;
`tooManyRequests()` hardcoded `Retry-After: 60`. Booking creation was
IP-only (10/3600) keyed on the **raw XFF string**; waitlist join and
SCIM had **no limit**; API v1 limits are dormant config (v1 routes
are retired with 410s — nothing to wire).

Changes:

- **Atomicity:** `cacheIncrWindowEx` (adapters/cache.ts) — Redis
  path is a single `EVAL` (Lua: INCR; PEXPIRE on first hit; PTTL
  with in-script repair of a TTL-less counter). One round trip; a
  crash cannot leave a counter without TTL. `cacheIncrWindow` keeps
  its signature on top of it. The Postgres fallback and the
  fail-closed posture are unchanged.
- **Key hashing:** rate-limit-triggered security events now record
  `{ bucket, key_hash }` — SHA-256 hex truncated to 16 chars
  (`hashRateLimitKey`). Raw emails/IPs/tokens never appear in the
  event payload (unit-asserted by serialization scan).
- **Trusted proxy:** `resolveClientIp` implements the verified
  chain — HAProxy (`option forwardfor`, appends the real client IP)
  → OpenResty (`$proxy_add_x_forwarded_for`; X-Real-IP is always
  127.0.0.1 here and is **not** used) → app. Chain =
  [...XFF entries, socket peer]; client = entry at depth
  `TRUSTED_PROXY_COUNT` (default **2**) from the trusted tail, only
  when the peer is in `TRUSTED_PROXY_IPS` (default `127.0.0.1,::1`);
  otherwise the socket peer governs; unverifiable → `"unknown"`.
  Peer from `getRequestIP()` (h3 socket address). There is no
  Cloudflare in this chain, so `cf-connecting-ip` is no longer
  trusted. A spoofed XFF prefix never changes the selected entry
  (unit-asserted). Note: the app ports bind 0.0.0.0, so a caller
  bypassing the proxies entirely is treated as a direct peer —
  correct, but the proxies are not a hard boundary today.
- **Accurate Retry-After:** results carry `retryAfterSec` (Redis:
  remaining TTL; Postgres: exact seconds to the epoch-window reset;
  fail-closed: 60) and the wired 429 responses emit it.
  `tooManyRequests(extraHeaders, retryAfterSec)` keeps the old
  default (60) and explicit-header precedence — existing tier tests
  pass unchanged.
- **Layered wiring (every threshold set this round):**

  | Surface | Layers (bucket → limit / window) |
  |---|---|
  | Auth attempts | `auth.{action}` email+IP → 5 / 900s; `auth.ip` IP → 50 / 900s (both fail-closed) |
  | Booking creation | `booking.create` IP → 10 / 3600s (unchanged); `booking.create.tenant` company → 300 / 3600s (closed); `booking.create.email` company+email → 10 / 3600s (closed) |
  | Waitlist join (was unlimited) | `waitlist.join` IP → 10 / 3600s; `waitlist.join.email` company+email → 5 / 3600s (closed); `waitlist.join.tenant` company → 200 / 3600s (closed) |
  | SCIM (surface verified present: `src/routes/api/public/scim.v2.$.ts`) | `scim` IP → 300 / 60s (closed, counted **before** token auth); `scim.token` SHA-256(token) → 600 / 60s (closed) |
  | Newsletter subscribe | IP → 8 / 60s (unchanged); `newsletter.subscribe.email` company+email → 3 / 3600s (closed, new) |
  | Track / marketing lead | unchanged limits (120/60, 10/3600); now on trusted-IP identity + accurate Retry-After |

  Admission's own DB rate caps (20261125050000) are untouched, as
  required. Thresholds are code-level constants beside each surface,
  matching the existing limiter's conventions; no platform-settings
  schema was invented for them.

### WS-C — Rate-limit tests: COMPLETE (31 tests in 5 new files)

- `rate-limit-hardening.test.ts` (17): exact limits on Redis **and**
  Postgres paths; expiry after window roll; tenant/key isolation;
  IP-layer vs account-layer independence; Redis-down → Postgres
  enforces exactly; both-down → sensitive bucket fails **closed**
  with the `abuse.rate_limit_fail_closed` event recorded,
  non-sensitive fails open (documented posture); triggered events
  carry only the key hash; Retry-After exactness (window math ±0)
  and header precedence; the full `resolveClientIp` spoofing matrix.
- `cache-concurrency.test.ts` (3, **no mocks — real adapter**):
  50 simultaneous increments hand out 1..50 exactly once, all with
  TTLs; the limiter's rule over a 25-burst admits exactly 10;
  per-key isolation under parallel bursts.
- `cache-incr-window.test.ts` (3): exactly **one** EVAL per increment
  (fails against the old two-round-trip implementation), script
  contains INCR + PEXPIRE, TTL always present; memory-driver parity.
- `auth-rate-limit.test.ts` (6) and `waitlist-projection.test.ts`
  (2): see WS-A and WS-E.
- Method note: a burst driven through `rateLimit()` itself is not
  used — its per-call dynamic imports race this vitest version's
  module mocker under concurrency and resolve the real modules
  instead (measured; a loader artifact, not limiter behavior).
  Concurrency is therefore proven at the store seam the limiter's
  admission rule consumes, which is where atomicity lives.

### WS-D — Dispositions + DST edge

- **F-1 (Locations pin):** Codex has now supplied the rendered
  verification H-1 asked for (see Incoming handoffs): populated
  Locations at five viewports, PASS, captures on his branch. The
  unit source-text pin still fails (it is the suite's 1 persistent
  failure) and was **not** re-pinned or edited this round, per the
  brief. Unblock: replace the pin with the browser assertion Codex
  requested (Muse follow-up, accepted — WS-E answer 2); until then
  the failure stands as the honest marker.
- **window-properties flake:** disposition = **evidence-based
  flake, no code change**. This round's two full-suite runs timed
  out 6 and then 2 of its 9 tests at the 5s default (durations
  5.2–7.3s, zero assertion failures — the failure mode is always
  the timeout, never a wrong bound); standalone it passed
  **9/9 three consecutive times** in this round (≈11ms of test
  time). The property cases are CPU-bound (fast-check over
  timezone math) and starve under parallel workers on this
  shared-CPU host. No timeout raised, no case deleted, no cause
  found that can be legitimately optimized without weakening the
  properties.
- **Personas endpoint contracts — root-caused, specs corrected:**
  both 403s are **correct product behavior**. The public POST
  endpoints enforce the CSRF origin gate (`checkOrigin`,
  `src/lib/csrf.server.ts`, hardened in fb019935): a POST with no
  `Origin` header is refused 403 `missing-origin` before any
  endpoint logic. Playwright's `request` fixture sends no Origin,
  so the specs were exercising the gate, not the endpoints. The
  newsletter spec additionally expected 400 where the endpoint's
  explicit ZodError branch deliberately returns **422**. Fixes are
  in `tests/e2e/personas.spec.ts`: both specs now send the served
  Origin and assert the evidenced behavior (track → 204;
  newsletter validation → 422), with the reasoning recorded in
  comments. The origin gate was **not** weakened. Result below.
- **DST reschedule self-exclusion edge (SO-6): PROVEN.**
  `tests/security/strict-offered-slot.local.sql` gains SO-6a/SO-6b:
  a booking rescheduled into its own occupied window (target
  on-grid; the arithmetic evaluator admits it **only** with
  self-exclusion — asserted as premises both ways; the offered set
  hides it precisely because of the occupancy) is refused
  `slot_not_offered` (P0001) on **both** the token and operator
  paths, with the booking fingerprint unchanged; the no-change
  exemption is re-asserted. The brief's "different duration/service"
  variant is **not expressible**: neither reschedule RPC accepts a
  service or duration parameter (signatures verified) — the instant
  is the only variable, and it is fully covered.
- **Finding F-H1 (NEW — requires a migration; none authored, per
  the round's constraint):** a **no-change token reschedule as a
  booking's first lifecycle action** (still at
  `operation_version = 1`) fails with
  `booking_lifecycle_events_previous_version_check` (SQLSTATE
  23514). Mechanism: `reschedule_booking_by_management_token`
  records the lifecycle event with
  `previous_version = operation_version - 1`; the normalize trigger
  bumps the version only when status or `scheduled_at` actually
  change, so a no-change move at version 1 writes
  `previous_version = 0`, violating the `>= 1` check. (A real move,
  or a no-change move at version ≥ 2, is unaffected — which is why
  SO-3a's no-change, taken after a real move, passed.) The first
  version of SO-6a tripped exactly this; the proof now re-asserts
  the exemption in the SO-3a shape and documents the defect rather
  than enshrining it. **Requirement for the fix (owner-gated,
  joins the migration queue):** in the token reschedule, make the
  version/event write consistent for the unchanged case — e.g.
  bump `operation_version` explicitly in the UPDATE as the
  operator path does, or skip the event when neither status nor
  instant changed — with a disposable-DB proof of the v1 no-change
  case. Blast radius is narrow (no-change token reschedule at v1
  only) but it sits on the DST-A exemption path the owner just
  approved, so it should ride with the next migration batch.

### WS-E — Codex reconciliation: his files EXIST; answered below

- `docs/handoffs/codex.md` and `.scope/codex.json` exist on
  `origin/integration/que-home-reporting` and local
  `codex/core-booking-ui` (identical declaration; both branch tips
  `0e062fd7`). Declaration: `type: "ui"`, base `3aeec7e4…`,
  ownerNote covering the Phase 01 Dashboard assignment.
- **Guard evaluation (read-only):** in a scratch worktree of his
  tip, with the current guard from this branch copied in as
  tooling: `SCOPE_DECLARATION=.scope/codex.json bun run check:scope`
  → **exit 0 — 37 changed paths, 37 in scope, 0 human review,
  0 violations** (declaration identified as `.scope/codex.json`,
  type `ui`, base `3aeec7e4…`). His report that the guard on **his**
  branch ignores the selection is accurate for his branch — it
  predates the selected-declaration support, which has existed on
  `muse-on-backend` since `31f654e6`. The scratch worktree was
  removed; none of his files were edited and nothing was pushed to
  his branches.
- His handoff's requests are answered in **Incoming handoffs**
  below, including one verified backend fix landed this round
  (`listWaitlist` projection) and one verified gap **not** built
  (operator-scoped offered slots — premises verified, one design
  tension flagged for his/owner's call).

### Test commands and results (this round)

- Targeted run of the five new test files → **31/31 passed**
  (plus the pre-existing rate-limit suites — tiers, identity,
  carding-velocity, security-events — all passing in the full run).
- `bun run test:db:core` → **144 migrations applied, identical 11
  known failures, all 8 proof files LOCAL_SQL_OK**, including
  strict-offered-slot with the new SO-6.
- Full canonical suite `bunx vitest run tests/unit` → **3749
  passed / 3 failed / 9 skipped (3761 tests, 271 files)** vs the
  continuation baseline 3720/1/9 (3730 tests, 266 files). Delta
  fully explained: +31 tests = the five new files, all passing;
  the 3 failures are F-1 plus 2 window-properties timeouts (the
  dispositioned flake — 6 in the round's earlier suite run,
  standalone 9/9 ×3).
- `bunx tsc --noEmit` → error site set **identical** to the
  `ab4e7299` baseline (176 sites / 44 files, LC_ALL=C sort + comm,
  zero delta).
- `bun run build:node` → exit 0.
- E2E (staging-config preview of this branch's build; runner
  `scripts/run-e2e-verification.sh` + a personas run):
  rbac **20/0/1 PASS** (baseline-identical), contact-submission
  6/0/1 PASS, embed-booking 4/0/0 PASS, personas **47/1/0** (the
  two corrected endpoint specs now pass; the sole failure is the
  pre-existing customer-`/dashboard` product question, assertions
  untouched), rls-regression 15/6/0 (exactly the known-divergent
  BE-1 ×4 + BE-2 + form_id set, unchanged), cross-tenant 15/1/0
  (failure: home-page canonical/og bot test, 33s timeout class),
  cross-tenant-booking 2/1/0 (failure root-caused: Beam Co is UTC,
  its 60-minute service's last slot starts 16:00 UTC, and the run
  executed after that — the wizard's default day had no future
  slots; the flow reached the time step with sign-in, service and
  provider steps green; the slot path is untouched by this round),
  public-booking-smoke 0/1/0 in the final run after passing the
  previous one (intermittent React hydration error #418 — the
  known pre-existing family). Environment notes: the runner needs
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE` pointed at the installed
  chromium-1194 and the staging Supabase env exported, or whole
  files fail on launch/`supabaseUrl is required` — harness
  invocation facts, not product behavior.

## WS9 — Integration round (2026-11-28): COMPLETE (two PRs open for Codex; F-1 closed; real-Redis verification; F-H1 migration prepared)

Base `e7bcbe6e` (muse-on-backend). Codex's current branch was
identified by tip: `integration/que-home-reporting` @ `0e062fd7`;
his `docs/handoffs/codex.md` + `.scope/codex.json` were read at that
commit (never modified, on any branch). DST-A behavior maintained
exactly: no reschedule self-exclusion change, no operator slot API,
no booking-exclusion picker logic (owner decision still pending,
see Incoming item 5).

### WS9-1 — Waitlist security PR (targets Codex's branch; NOT merged)

**PR #26 — https://github.com/devrahmanbd/quesystem/pull/26**
(base `integration/que-home-reporting`, head
`muse/waitlist-projection-for-codex` @ `cc8fbc95`, state: OPEN,
not merged, no auto-merge).

- His tree's `listWaitlist` still used `select("*")`. All callers
  verified: the only consumer is `src/components/booking-waitlist.tsx`
  (`BookingWaitlist`), which reads exactly `id`, `customer_name`,
  `service_id`, `status`, `offer_expires_at`, `party_size`
  (tree-wide search of `src/` + `tests/` — no other callers). His UI
  does NOT read phone/email from this function, so the owner's
  never-return rule conflicts with nothing.
- The PR narrows the projection to exactly those six fields —
  `notify_token`, `customer_phone`, `customer_email` are never
  returned. Diff: `src/lib/workflows.functions.ts` (+11/−1) + new
  `tests/unit/waitlist-projection.test.ts` pinning the exact select
  string and the absence of the credential/PII columns.
- Tests on the PR branch: new projection test **2/2**; adjacent
  suites (`confirm-release-waitlist`, `booking-lifecycle-contract`
  + projection) **82/82 passed**.
- Recorded divergence: the projection on `muse-on-backend` (WS8)
  still returns the broader operational column list (incl.
  customer_email/customer_phone, still no token). The dashboard
  surface now has the owner-directed narrow set via PR #26; whether
  the backend branch's operational projection should narrow to
  match is an owner/Codex integration call — flagged, not made
  unilaterally.

### WS9-2 — Scope-guard PR (targets Codex's branch; NOT merged)

**PR #27 — https://github.com/devrahmanbd/quesystem/pull/27**
(base `integration/que-home-reporting`, head
`muse/scope-guard-for-codex` @ `fd3499d4`, state: OPEN, not merged).

- Ports from muse-on-backend, byte-identical: `check-scope.mjs`,
  `check-scope.d.mts`, `scope.config.json`, `scope-guard.test.ts`
  — with ONE config change: the `dashboard-ui` allowlist gains the
  three workspace components his branch added
  (`availability-settings.tsx`, `booking-waitlist.tsx`,
  `operator-reschedule.tsx` — all verified present on his tree) and
  his browser-evidence directory `docs/evidence/codex-phase1/**`.
  `.scope/codex.json` and `docs/handoffs/codex.md` are untouched.
- Verification on the PR tree (ported code):
  - His acceptance run: `SCOPE_DECLARATION=.scope/codex.json` →
    `declaration=.scope/codex.json type=ui
    base=3aeec7e40685c7808fb74c753b22b501de2dd231 — 37 changed
    path(s): 37 in scope, 0 human review, 0 violation(s)`, exit 0.
    The command now identifies the selected declaration, type=ui,
    and the assignment's starting HEAD — his request-1 acceptance
    criteria met.
  - Same range under a temporary `dashboard-ui` declaration: all
    of his paths in scope except `.scope/codex.json` itself, which
    is default-denied under any non-selected declaration and
    exempt when it is the selected one (the run above) — the
    complete selected declaration verifies.
  - Fail-closed re-verified with the ported code: missing
    declaration → exit 1; malformed JSON → exit 1; unknown change
    type → exit 1 (explicit refusal, no fallback).
  - Guard unit tests on his branch: **38/38 passed**.

### WS9-3 — F-1 closed: browser-behavior coverage replaces the pin

- The stale source-text assertion in
  `tests/unit/dashboard-shell-containment-contract.test.ts` is
  retired in place (pointer comment left); the file's other four
  tests are untouched and pass (4/4). Codex's five-viewport
  rendered evidence stands as the H-1 verification (H-1 COMPLETE).
- New `tests/e2e/locations-containment.spec.ts`: signs in as
  owner-a, creates a location with long unbroken name (108 chars)
  and address (180 chars), then at 1440×900, 1280×800, 1024×768,
  390×844 and 375×812 asserts the row renders with the long
  content, its box stays inside the viewport, and the page never
  overflows horizontally; at 375px it focuses the row and opens
  the editor with Enter (keyboard-reachable), then removes the
  probe location through the same editor. Run against a
  staging-config build of this branch (preview :3233, healthz
  gated): **1 passed (11.0s)**. The spec is added to the FS-6
  runner subset (`scripts/run-e2e-verification.sh`).
- `docs/regressions.md` carries the 2026-11-28 F-1 resolution row
  (disposition (c), behavioral regression test).

### WS9-4 — Real-Redis rate-limit verification + public endpoint audit

Disposable stack (created for this run, REMOVED afterwards and
verified gone): `redis:7-alpine` on 127.0.0.1:6399 + Webdis
(the adapter's `webdis` REST flavor) on 127.0.0.1:7379 with a
mounted config pointing at the disposable container. The host's
own Redis on 127.0.0.1:6379 was not touched. (An Upstash-flavor
proxy image was tried first and crashed on startup; Webdis is the
adapter's other supported flavor and exercises the same
`redisCommand` / EVAL path.)

New gated integration tests (`tests/integration/`, skipped unless
`REDIS_IT_REST_URL` is set; runner:
`scripts/run-redis-rate-limit-it.sh`) — **6/6 + 1/1 passed**
against the real Redis:

- (a) 50 concurrent `cacheIncrWindowEx` increments of one key
  returned exactly 1..50, each once, all TTLs in (0, 120s] — the
  atomic EVAL under true concurrency. The hardening round's
  in-memory caveat is RETIRED (the two unit-test headers now point
  here).
- (b) Exact limits at the limiter level: 10 admitted, 11th/12th
  denied, denial `retryAfterSec` in [1, 60]; a 25-request burst
  through `rateLimit()` admitted exactly 10.
- (c) Expiry: the same key counts 1, 2, then — after the 2s TTL —
  1 again (real TTL, not an epoch artifact); a denied caller is
  admitted after the window reset.
- (d) Fallback: with the Redis REST URL pointed at a dead port,
  the Postgres `check_rate_limit` RPC (staging Supabase) enforced
  limit 3 (4th denied, exact epoch retry). With BOTH stores dead,
  the sensitive `booking.create` bucket failed closed
  (`ok=false`, `retryAfterSec=60`, degradation logged). The
  fallback test wrote counters only under `it.*` buckets on
  staging.

**Public endpoint audit** (every file in `src/routes/api/public/**`
+ `src/routes/api/v1/**` + unauthenticated server-function
surfaces), against the hardening map:

| Surface | State |
|---|---|
| booking.create (server fn) | IP 10/3600 + tenant 300/3600 + email 10/3600 ✓ |
| waitlist.join (server fn) | IP 10/3600 + email 5/3600 + tenant 200/3600 ✓ |
| auth (checkAuthRateLimit) | email+IP 5/900 + IP 50/900, fail-closed ✓ |
| SCIM `/api/public/scim/v2/*` | IP 300/60 pre-auth + hashed-token 600/60 ✓ |
| newsletter.subscribe | IP 8/60 + email 3/3600 ✓ |
| marketing.lead | rateLimit bucket `marketing.lead` ✓ |
| track | rateLimit bucket `track` ✓ |
| cron.* live (confirm-release, domain-recheck, domain-verify, tenant-domain-verify, workflows) | Bearer secret + timing-safe compare, fail-closed when unset — machine-gated, limiter n/a ✓ |
| metrics | Bearer token gate ✓ · healthz open by design ✓ |
| webhook.stripe | signature-verified ✓ · webhook.alertmanager | optional shared secret, constant-time compare (accepts unauthenticated only when no secret is configured — internal alerting hook, by design) |
| ops-briefing | authenticated (`requireSupabaseAuth`), not anonymous ✓ |
| Retired 410 (no live surface, no limiter needed) | cron.reminders, cron.webhooks, hooks/backup, embed.$, embed.analytics, embed.check-origin, ALL of api/v1 (`retiredDeveloperPlatformResponse`) |
| og.$slug.svg, tenant-sitemap/rss/robots | No limiter; responses are CDN-cacheable (`public, max-age=86400` / `300`) — accepted cache-fronted pattern, recorded |
| oauth google/microsoft callbacks | No limiter; state validated against `oauth_state` — recorded as a finding (an IP limit on a sign-in path is a product judgment: shared-NAT lockout risk) |
| **getAvailableSlots (public availability read)** | **FINDING — no rate limit.** It is dual-use: the public book page AND authenticated operator flows (reschedule picker, calendar) share this one function, so the right keying/limit is a product judgment, not a clean pattern application. Not wired. |

No endpoint was wired this round: the only live unlimited
surfaces are the dual-use availability read (product judgment)
and cache-fronted/state-bound surfaces (recorded above).
`API_V1_ENDPOINT_LIMITS` in rate-limit.server.ts has no live
consumer (the v1 surface is retired) — registry kept for the
record, noted here so it is not mistaken for live coverage.

### WS9-5 — F-H1: reproduced, migration prepared, proven (NOT applied)

- **Reproduction** (disposable DB, chain through 20261127120000 —
  baseline re-confirmed in the same run: 144 applied / identical
  11 known failed files / 8 proofs OK): a no-change token
  reschedule as the first lifecycle operation on a version-1
  booking raised exactly:
  `new row for relation "booking_lifecycle_events" violates check
  constraint "booking_lifecycle_events_previous_version_check"`
  with the failing row showing `previous_version=0, next_version=1`,
  via `record_booking_lifecycle_event` ←
  `reschedule_booking_by_management_token`.
- **Root cause / fix side:** the events table's
  `CHECK (previous_version >= 1)` (20260827093000) is correct —
  versions start at 1 and every event is a real (v → v+1)
  transition. The writer was wrong: the token reschedule
  unconditionally recorded an event computed as
  `updated_version − 1`, but the normalize trigger
  (20260827140000) advances the version only when status or
  scheduled_at changed, so a no-change reschedule produced 0. At
  version ≥ 2 the same write was already a conflict no-op (the
  event's derived operation_id), which is why SO-3a's version-2
  no-change call passed.
- **Migration:** `supabase/migrations/20261127130000_fh1_no_change_token_reschedule_event.sql`
  — the governing 20261127120000 body copied verbatim (diff-verified:
  the ONLY change is the guard) with the event write wrapped in
  `IF updated_row.operation_version > b.operation_version`. Number
  choice recorded in its header: next clean timestamp after
  20261127120000; 20261125070000 remains reserved by the held D-1
  fix. DST-A behavior and self-exclusion semantics unchanged.
- **Proof:** new `tests/security/fh1-no-change-reschedule.local.sql`
  wired into the harness proof list — FH-1 no-change at v1
  succeeds, booking untouched, zero events; FH-2 repeat no-op;
  FH-3 a changed reschedule still records exactly one (1 → 2)
  event; FH-4 no-change at v2 adds none. Full `test:db:core`:
  **145 applied / identical 11 known failed files / all 9 proofs
  LOCAL_SQL_OK** (incl. strict-offered-slot SO-1..SO-6 unchanged).
  The migration is NOT applied to staging or production; the
  apply set under H-6 is now **13 migrations**.

### Test commands and results (WS9, muse-on-backend landing tree)

- Canonical suite `bunx vitest run tests/unit` → **3750 passed /
  1 failed / 9 skipped (3760 tests, 271 files)** vs WS8's
  3749/3/9 (3761). Delta explained per failure: −1 test = the
  retired F-1 pin; failures 3 → 1 because F-1 is gone and the
  remaining failure is the dispositioned `window-properties`
  5000ms timeout flake (one case this run; zero assertion
  failures; standalone re-run **9/9 passed**).
- `bunx tsc --noEmit` → 176 errors / 44 files — baseline-identical
  counts (the pre-existing red baseline; no new sites).
- `bun run build:node` → exit 0.
- `bun run test:db:core` → 145 / identical-11 / 9 proofs OK
  (above).
- Integration (real Redis) → 6/6 + 1/1 (above); F-1 e2e → 1
  passed (above); PR-branch tests → WS9-1/WS9-2 (above).
- Scope guard on the landing range
  (`SCOPE_DECLARATION=.scope/muse.json`, base afb7fb82): **exit 0 —
  53 changed paths, 53 in scope, 0 human review, 0 violations.**
  Forbidden-path check on this round's diff: no UI source (the
  only dashboard-adjacent change is the F-1 unit-test retirement),
  no Codex-owned files, no root change-scope.json edits.

### Remaining release blockers (unchanged in kind)

Release NOT CLEARED: migration apply set now **13** (H-6, incl.
F-H1 `20261127130000`), BE-1 ruling, gate 7 Resend inputs, timer
install, deploy — all still owner-gated. PRs #26/#27 await Codex
review on his branch; nothing was merged this round.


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

**From Codex** (`docs/handoffs/codex.md` on
`origin/integration/que-home-reporting` and `codex/core-booking-ui`,
tip `0e062fd7`; received and answered in WS8, 2026-11-27). His
declaration was evaluated with the current guard: **exit 0, 37/37
in scope** (WS-E in WS8).

1. **Selected-declaration guard on the integration branch** —
   ANSWERED: the selected-declaration guard exists on
   `muse-on-backend` since `31f654e6` and evaluates his declaration
   clean (above). His branch's guard predates it; bringing it over
   is an integration step on the authorized integration path, not
   something this round merges unilaterally. His "BLOCKED" note is
   accurate for his branch and now explained.
2. **F-1 — replace the stale table-source assertion with a browser
   assertion** — ACCEPTED as a Muse follow-up. His rendered
   verification (populated Locations, five viewports, captures in
   `docs/evidence/codex-phase1/`) is accepted as the H-1 evidence:
   **F-1 rendered behavior PASS** (H-1 updated below). The unit pin
   remains failing-and-documented until the browser assertion
   lands; it was not re-pinned or deleted this round.
3. **Staff staging login timeout (isolated preview)** — NOT
   REPRODUCED in this round's runs: staff-a sign-ins succeeded
   repeatedly against a staging-config preview of this branch
   (rbac 20/0/1 PASS, personas 47/1/0, cross-tenant staff
   isolation green), including after the auth rate-limit bypass
   removal. If his preview still times out, the differentiator is
   the preview build/env rather than the auth path; a concrete
   failing timestamp + build SHA would let me reproduce exactly.
   Own-customer masking / Calendar detail journey remain his
   browser-verification items (dashboard is his surface).
4. **Populated owner agenda fixture** — ANSWERED with dataset
   facts: staging holds 52 bookings across 4 companies, but they
   sit on seed-relative dates, so the default owner date can
   legitimately be quiet. No backend gap found: the agenda reads
   are the same listBookingsInRange path verified in WS4. A
   populated-date scan needs a date with known bookings in the
   fixture tenant; say the word if a dedicated fixture date should
   be seeded (staging test dataset only).
5. **Operator-scoped offered slots (follow-up section)** —
   premises VERIFIED, **not built this round**: `getAvailableSlots`
   is single-staff, requires the caller to supply
   company/service/staff/partySize, has no booking context, and
   sits on an optionally-authenticated public surface — it cannot
   serve a masked delegated operator or a multi-staff booking.
   One design tension must be settled before building: his
   acceptance asks for "the booking exclusion used by reschedule
   admission", but since DST-A (owner Option A) admission's
   offered-set check applies **no** exclusion — SO-6 proves a
   target overlapping the booking's own occupancy is refused
   `slot_not_offered`. A picker built with the arithmetic
   evaluator's exclusion would display instants admission then
   refuses. The picker must either mirror admission exactly
   (offered set, no exclusion) or the owner revisits the DST-A
   rule first. On his/owner's call, the backend shape is ready to
   build: an authenticated server function taking booking id +
   company-local date, checking tenant + `bookings.edit`,
   deriving service/staff-set/party from the booking row
   server-side, returning offered timestamps only (no customer
   PII), with admission remaining the concurrency authority (a
   concurrently taken slot is refused at reschedule with no
   lifecycle write — already the case).
6. **`listWaitlist` projection** — premise VERIFIED and **FIXED
   this round**: the handler used `select("*")`, returning the
   waitlist offer-token column (`notify_token`, the bearer
   credential for the offer accept/decline flow) to any
   authenticated company member. It now selects an explicit
   operational column list without the token; pinned by
   `tests/unit/waitlist-projection.test.ts`. Customer email/phone
   remain in the payload under the existing permission model —
   narrowing those too is an owner call, not made unilaterally.

**WS9 action update (2026-11-28, integration round)** — items 1, 2
and 6 above are now ACTIONED: item 1 (guard) is **PR #27**
(`muse/scope-guard-for-codex`, open, unmerged — his acceptance run
now identifies `.scope/codex.json`, type=ui, base 3aeec7e4, 37/37,
exit 0; dashboard-ui allowlist extended with his three new
components + evidence directory); item 2 (F-1) is COMPLETE — the
pin is retired and replaced by
`tests/e2e/locations-containment.spec.ts` (five viewports,
keyboard-reachable editor; 1 passed) — see H-1; item 6
(listWaitlist) is **PR #26** (`muse/waitlist-projection-for-codex`,
open, unmerged) carrying the owner-directed NARROW projection —
exactly the six fields his `BookingWaitlist` reads; the token,
phone and email columns are all excluded (this supersedes the
WS8 note that narrowing phone/email was an owner call: the owner
has now directed it for the dashboard surface; the broader
operational projection on muse-on-backend is recorded as a
divergence in WS9-1). Items 3 and 4 stand as answered. Item 5
(operator-scoped offered slots) remains NOT BUILT — owner decision
pending; DST-A semantics unchanged this round.

H-2's seed repairs were executed by Muse directly on the staging
fixture under the continuation brief (evidence in WS3) — H-2 is
updated below accordingly; Codex's own seed ownership is
unaffected for repo seeds.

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
- **Status:** RENDERED EVIDENCE SUPPLIED by Codex (2026-11-27,
  hardening round WS8): populated Locations at 1440×900, 1280×800,
  1024×768, 390×844, 375×812 — long unbroken address stayed within
  the row and page width; captures in `docs/evidence/codex-phase1/`
  on his branch. Accepted as the rendered verification: **F-1
  rendered behavior PASS**. Remaining: replace the stale unit
  source-text pin with a browser assertion (Muse follow-up,
  accepted in WS8); the pin still fails in the suite until then. **COMPLETE (WS9, 2026-11-28):** the pin is retired and replaced by `tests/e2e/locations-containment.spec.ts` (five viewports, long-content containment, keyboard-reachable editor; first run 1 passed, spec added to the FS-6 subset); the canonical suite's F-1 failure is gone.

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
- **Status:** PENDING (**13 migrations** now await the apply — the 11
  Core migrations plus DST-A `20261127120000` and F-H1 `20261127130000` (prepared + proven in WS9); all still NOT-APPLIED;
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

migration apply OD3 (now 13 migrations incl. DST-A `20261127120000` and F-H1 `20261127130000`)
+ BE-1 ruling (H-6) ·
gate 7: Resend API key + production sender address · CI sequence OD2
(H-7) · OD1: 17-3 evaluator port ratification · OD4: scope-guard
mandatory-at-integration ratification · payments branch merge approval ·
D-1 landing approval · C-1 pick (QUOTA-LIVE recommended) · C-3 pick
(UNIFY-FULL recommended) · operator-create / operator-cutoff semantics ·
alert rules + dashboard install (H-4) · release stamping (H-5) ·
customer landing for customer-only accounts (new, above) ·
~~public tracker endpoint contracts~~ — RESOLVED in WS8 (origin gate
by design; specs corrected to 204 / 422) ·
F-H1 migration: PREPARED in WS9 — `20261127130000` (the event write is guarded to real transitions), reproduced first (23514, previous_version=0) and proven in the disposable DB (145 applied / identical 11 / 9 proofs); joins the apply queue under H-6.

**Release status: NOT CLEARED.**
