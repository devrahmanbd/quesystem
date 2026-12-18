# Backend → Frontend Contract Matrix — refreshed 2026-12-16 (PR #63 integrated)

- **Two states, never conflated.** Every contract below is in exactly
  one of: **(a) on main** @ `3d4689741b773ddab87778f9287acc7e63656c92` (integrated
  Phase 01 release candidate: PR #55 scoped Manager/F4.1/F4.2, PR #62,
  PR #65 matrix refresh, PR #66 invitation-replay harness, PR #64 SQL
  contract signatures + semver audit fix, PR #67 `test:qa:sweep` seed
  fix, PR #68 `/admin/permissions` route fix, PR #69 docs, PR #63
  security boundary, and PR #70 E2E MFA-setup fix integrated into #63
  are all merged); or **(b) production**, which still runs the
  2026-12-07 beta `3dc3dd6478d60c41bdbd2758b38c6bb438aa933c`. PR #63 is
  **merged**: DB-layer AAL2 for direct PostgREST super-admin access
  (`20261216100000`), Recovery lock order / released-slot location
  (`20261216110000`), and lifecycle operation-ID payload identity
  (`20261216120000`) are in the main chain (§14.16, §16) and proven on
  disposable stacks; they do not exist in the production database until
  the owner-approved apply + deploy.
- **Production reality (state plainly):** the December migration tail
  through `20261204190000` (13 files, 2026-12-03/04) was applied to
  production for the beta. **202 migrations are on main; 22 of them are
  NOT applied to production** (the Dec 7-16 set, §16, filename order,
  recomputed by filename diff against the beta tree's 180 migrations at
  integrated main `3d468974`; no beta migration removed or renamed). Read-only production verification 2026-12-16
  established: **production has no QUE migration ledger**
  (`supabase_migrations.schema_migrations` does not exist — a
  ledger-baseline decision is owed before apply, §14.1); F4.1 drift is
  live (`anon` holds all 7 privileges on `companies`, `locations`,
  `services`, `staff_members`, `staff_time_off`, RLS enabled;
  `20261215140000` is the restoration and the post-apply ACL re-query is
  the acceptance check); calendar feeds **0 rows** (no legacy
  reconnection or password rotation owed); MFA **0 legacy rows, 0 native
  factors** (legacy drop has zero user impact). Everything depending on
  the 22 — scoped Manager (incl. lifecycle mutation), operator
  admission, location-scoped scheduling, booking-assignment admission,
  team invitations, manual recovery, notification provider secrets,
  F4.1/F4.2, per-user admin session revoke — exists on main and in
  disposable-stack proofs, but **does not exist in the production
  database** until the owner-approved apply + deploy. Production
  limitations that remain true regardless: notification channels ship
  OFF (dispatch records `suppressed`, §12), SMTP values not placed /
  production email unproven (gate 7), no SMS provider (link-based
  confirmation only), Stripe parked with checkout fail-closed (§14).
  Staging was torn down 2026-12-05; there is no staging catalog.
  **Production deployment remains NO-GO** pending owner inputs + explicit
  release approval (checklist: `docs/phase01-production-deploy-checklist.md`).
- **Verification / acceptance:** rows were re-verified against main
  `70f48382` handler + validator + gate helpers + last-defining
  migration for every contract that changed since `cb040baf` (PR #55
  merge + `20261215170000` assignment admission + PR #62 test fixes);
  unchanged rows carry their `cb040baf` verification forward. This final
  refresh re-pins the state to main `3bd66820`; PRs #64/#66/#67/#68
  changed no server-function or RPC contract below (test signatures,
  QA harness, route reachability only).
  Independent Phase 01 acceptance **PASS** on main `70f48382`
  (2026-12-16, fresh disposable loopback stacks only): Phase 01 runner
  three fresh-stack runs **10 passed / 0 failed / 0 skipped** each with
  10/10 DB readbacks; Q1 30/30; Q2 16 qualified / 0 findings;
  role/isolation/responsive spec tests 30/30; manual Recovery
  (manual mode) PASS; security 16/16, unlink 7/7, concurrency 10/10;
  unit 4110 passed / 9 skipped / 0 failed; lint 0 errors; tsc baseline
  added=0; hardening 65/65; `build:node` clean; Release Validation run
  49634232061 success 16/16 on exact head (war-game job not counted as
  evidence). Migration replay on a fresh disposable stack: **199/199**
  applied, ledger count = repo count; focused SQL contracts **17/17
  PASS**. The three closeout findings recorded at acceptance are all
  **closed on main** since: invitation replay denial is proven by the
  retained harness merged in PR #66 (**13/13**, incl. concurrent
  double-accept proving atomic single-use); PR #64 merged the SQL
  contract signature/fixture repairs (plus the semver
  GHSA-rfgr-cjwv-66j6 audit fix, lockfile-only 6.3.2/7.8.6, gate not
  weakened), so the stale-signature suites pass on main; PR #67 fixed
  the `test:qa:sweep` seed to go through the F4.2 envelope (**21/21
  secure, 0 findings** on a fresh disposable stack); PR #68 made
  `/admin/permissions` reachable for AAL2 super admins (layout-escape
  route, e2e 4/4). §14.2-14.5 record the closures; none of them changes
  production, which still runs the beta.
- **Scope:** Core = the 36 `src/lib/*.functions.ts` files that carry the
  booking-led operation (booking read/lifecycle, public booking, operator
  admission, scoped Manager, customers, services, team + team
  invitations, availability, locations, recovery actions, company,
  calendar sync, notifications, workspace access, permissions, quota,
  tenant resolution). That is **146 server functions** on main (143 at
  `cb040baf` + `mutateManagerBooking` +
  `getManagerRescheduleOfferedSlots` + `getScopedRoundRobinSlots`),
  each with a row below. The tree holds 105
  `*.functions.ts` files in `src/lib` on main; the other 69 files
  (builder/CMS, admin, payments, experiments, marketing, governed
  publishing, …) are non-Core and out of scope except where a Core
  contract touches them. Core RPCs are inventoried in §15; Core-relevant
  API routes in §17.
- **Auth conventions (verified in code):**
  - `requireSupabaseAuth + requireActiveSession` is the standard protected
    chain. `requireActiveSession` (`src/lib/session-guard.server.ts`,
    migration `20261204140000`) rejects tokens whose session was revoked
    (logout, admin sign-out, ban) and fails closed when the check cannot
    complete; the PostgREST `db_pre_request` hook
    `enforce_active_session()` enforces the same at the API layer. The
    former sole Core exception is closed: `changeCustomerBooking` now
    carries `requireActiveSession` too (PR #60, §18.17).
  - **Native MFA / AAL2 (PR #60, on main):** `requireAal2` gates the
    super-admin family (47 server functions: admin tenants/plans/audit/
    security/erasure/moderation/partner/domain-health, backup,
    experiments, observability, retention, commission/payout-record,
    and `listRolePermissions`/`setRolePermission` in §13;
    `listPayouts` AAL2-gates only its super-admin branch).
    `listRolePermissions`/`setRolePermission` carry `requireAal2`, and
    their UI route `/admin/permissions` is reachable on main since
    PR #68 (TanStack layout-escape `admin_.permissions.tsx`, URL
    unchanged; page gate = super_admin + admin email whitelist + AAL2,
    AAL1 directed to step-up; §13, §14.3). Production beta still has
    the unreachable route until deploy.
    `checkIsAdmin` stays reachable at AAL1 and reports `mfaRequired`
    so the admin shell directs to enrollment/step-up. Legacy QUE
    authenticator enrollment/verify/disable/recovery are retired in
    code (plaintext-secret acceptance removed); its tables/data are
    untouched pending the owner-gated census + drop (census done
    read-only 2026-12-16: 0 legacy rows, 0 native factors). Residual:
    direct PostgREST access under RLS super-admin policies is not
    AAL2-gated at the DB layer on main (`has_role` semantics
    deliberately unchanged) — PR #63 (Codex, unmerged) is the named
    fix; its `20261216100000` extends `enforce_active_session()` to
    deny AAL1 super-admin Data API access except the exact
    `/rpc/current_session_active` and `/rpc/has_role` boolean paths.
    Explicit GoTrue provider protections (password min 8
    letters+digits, rate limits, secure email/password change, refresh
    rotation 10s reuse interval, phone/anonymous signup off, native
    TOTP on) are stated in `supabase/config.toml` +
    `docs/auth-provider-config.md` — **production GoTrue was not
    changed**; applying the `GOTRUE_*` mapping is an owner operations
    step. Customer login now calls the same fail-closed
    `checkAuthRateLimit` as business login (5/email+IP, 50/IP per
    15 min) before password/magic-link/email-code/reset.
  - `resolveCallerCompanyId` (`src/lib/company-access.ts`): company the
    caller **owns**, else a `company_members` row whose role is **not**
    `manager`. Throws `"No company found for this account."` Scoped
    Managers are deliberately excluded from every legacy resolver — they
    act only through the manager RPCs (§5). `isCompanyMember` has the
    same manager exclusion in its fallback.
  - `resolveOwnedCompanyId`: owner-only (workspace configuration).
    `requireCompanyOwner`: owner or super_admin.
    `resolveBookingOperationsCompanyId`: owner, or a member row with role
    `owner` — Manager is **not** authorized on the operations/recovery
    surfaces today (§18.14).
  - Local `myCompanyId` helpers differ by file and the difference is the
    contract: in `bookings.functions.ts` it is an alias of
    `resolveCallerCompanyId` (owner OR non-manager member); in
    `services` / `staff` / `business-hours` / `company-holidays` it is a
    local owner-only lookup.
  - **D7 masking** (`maskBookingRowsForViewer` + `resolveBookingNameScope`,
    `bookings.functions.ts`): scope `company` (owner/super_admin) unmasked;
    scope `own` (staff) keeps `customer_name/customer_email/customer_phone/
    question_answers` only on rows assigned to the viewer — primary
    `staff_id` **or** any `assigned_staff_ids` entry (WS33 parity);
    scope `none` (unresolvable staff identity) masks every row, fail
    closed. `party_size`, `assigned_staff_ids`, `assigned_staff` are
    operational, never masked.
  - **Concurrency vocabulary:** optimistic `expectedVersion` +
    client `operationId` on operator lifecycle mutations; SQLSTATE
    `PT409` (and `40001`) = version/operation conflict, mapped to
    `BOOKING_VERSION_CONFLICT` / `request_conflict`; transaction-scoped
    advisory locks inside admission RPCs; fingerprint idempotency on
    public booking (§3). A queued message is never a delivered message:
    reminder states are exactly `pending/sent/failed/suppressed/cancelled`
    — there is no `delivered` state anywhere (§12).

---

## 1. Booking read / list (`bookings.functions.ts`, `today-schedule.functions.ts`)

| Function | Input | Output / projection | Tenant + permission / PII | Concurrency / errors | Proof / notes |
|---|---|---|---|---|---|
| `listMyBookings` (GET) | `bookingQueueInputSchema`: `{limit?: int 1–100 (default 100), day?: CompanyLocalDate, status?: lifecycle enum, serviceId?: uuid, professionalId?: uuid, locationId?: uuid \| "unassigned", cursor?: {scheduled_at, id}}` | `BookingQueuePage {rows, total, returned, nextCursor}` — keyset page in queue order (`scheduled_at ASC, id ASC`), exact company total, one lookahead row decides `nextCursor` (null exactly when the walk is complete). Row projection incl. `party_size`, `assigned_staff_ids`, `assigned_staff[{id,display_name}]` (complete set, deduped, primary first), `operation_version` | Company via `resolveCallerCompanyId`; RPC `can_view_booking_queue(_company_id)` — error → `BOOKING_OPERATIONS_UNAVAILABLE`, false → `BOOKING_TRANSITION_FORBIDDEN`. Read via service-role client after the gate; D7 mask applied before rows leave | Read-only. Day filter bounds computed in company timezone; invalid day → `BOOKING_RANGE_INVALID`, span guard → `BOOKING_RANGE_TOO_WIDE` | `tests/unit/booking-queue-pagination.test.ts`, `bookings-masking.test.ts`, `bookings-privacy-boundary.test.ts`; e2e `booking-queue-pagination.spec.ts`. **Changed since Nov 30** (§18.2): was `{limit}` DESC with no pagination |
| `listBookingsInRange` (GET) | `bookingRangeInput {from, to: CompanyLocalDate, professionalId?, locationId?: uuid \| "unassigned"}`; span ≤62 days | `{from,to,timezone,rows,total,returned,truncated,truncatedDays}`; same projection + D7 mask; rows ASC; cap 500 rows with exact count so truncation is explicit, never silent | Same resolver + `can_view_booking_queue` gate; bounds in company timezone (invalid/missing tz → UTC) | `from>to` → `BOOKING_RANGE_INVALID`; wider → `BOOKING_RANGE_TOO_WIDE` (rejected, not truncated) | `tests/unit/calendar-range-contracts.test.ts` + masking tests |
| `getMyCompanyTimezone` (GET) | none | `{timezone: string \| null, currency: string \| null}` from `companies` | `resolveCallerCompanyId` | Read-only | Missing/invalid tz → `null`; consumers fall back to UTC |
| `getBookingHistory` (GET, `today-schedule.functions.ts`) | `{bookingId: uuid}` | Lifecycle events (`booking_lifecycle_events`) + booking/reminder context for one booking | Caller must own a company containing the booking OR be a staff member of it (owned companies + staff memberships checked for containment) | Read-only | `tests/unit/booking-lifecycle-contract.test.ts` (indirect). Complete field-by-field return shape not line-audited — fields not named here are uncontracted (§19) |
| `getTodaySchedule` (GET, `today-schedule.functions.ts`) | `{day?: CompanyLocalDate}` (optional, defaults `{}`) | The caller's company day run sheet (schedule rows + day context) | Owner-resolved company (`companies.owner_id = caller`); workspace rate bucket, fail-closed quota error | Read-only | Return shape documented at verified level only (§19) |

## 2. Home / decision deck / operations / reporting

All GET, `requireSupabaseAuth + requireActiveSession`, workspace rate
bucket (fail-closed `WorkspaceError` klass `quota` when limited) unless
noted. These are owner surfaces: a scoped Manager gets no access here
(§18.14); the Manager's equivalents are the §5 RPCs.

| Function | Input | Output | Tenant + permission / PII | Proof / notes |
|---|---|---|---|---|
| `getOwnerDecisionDeck` (`decision-deck.functions.ts`) | `{day?: CompanyLocalDate}` | Owner decision deck for the company day (bookings, reminders, waitlist aggregates) | Owner-resolved company | Return shape at verified level (§19) |
| `getStaffFlowView` (`flow-view.functions.ts`) | `{day?: CompanyLocalDate}` | Staff member's flow view: own assigned bookings (primary OR secondary, `staffAssignmentOrFilter`), reminders, availability | Caller resolved to a `staff_members` row by `user_id`; absence is a governed unlinked state, not an error | Secondary-assignee parity is the contract (audit item #1) |
| `getStaffTodaySchedule` (`flow-view.functions.ts`) | `{day?: CompanyLocalDate}` | Staff member's day schedule in company timezone | Same staff-row resolution | — |
| `getBookingOperationsSnapshot` (`booking-operations.functions.ts`) | none | Lifecycle + reminder-window snapshot; follow-up summary via RPC `booking_operations_followup_summary(_company_id,_limit)` (redacted aggregate; raw follow-up rows stay under the narrower recovery RLS) | `resolveBookingOperationsCompanyId` (owner / owner-role member only); null → 403 `WorkspaceError` | `tests/unit/booking-operations-contract.test.ts`; RPC migration `20261204180000` (applied to production with the Dec 4 tail) |
| `getRecoveryQueue` (`recovery-queue.functions.ts`) | none | `RecoveryQueueSnapshot` — active `followup_tasks` projected as `id, kind, title, description, priority, status, due_at, created_at`, priority-ordered | `resolveBookingOperationsCompanyId`; the queue reader stays read-only — mutations are the §7 recovery commands (PR #61) | `tests/unit/recovery-workspace-contract.test.ts`; e2e `recovery-workspace-fixture.spec.ts`. Task titles can contain customer names — owner surface only; API-layer narrowing `20261204110000` |
| `getHomeReporting` (`reporting.functions.ts`) | `{referenceDate?: YYYY-MM-DD}` | Home reporting aggregates over bookings/staff availability; money figures only from `wallet_ledger` rows / `payment_accounts` presence — never fabricated revenue, unavailable is never presented as zero | Owner-resolved; reporting is owner-only for initial Core (settled 2026-11-25) | `tests/unit/home-reporting.test.ts` |
| `getOwnerBookingReport` (`reporting.functions.ts`) | `{days: 7 \| 30, locationId?: uuid}` | Booking-count report for the window (status/service/staff/location breakdowns), company-timezone day bounds; exact-count guard rejects ranges too large to count exactly | `resolveOwnedCompanyId`; supplied `locationId` must belong to the workspace (`"Choose a location from your workspace."`) | New since Nov 30. Counts only — no revenue claim |
| `getOwnerWorkspacePulse` / `getStaffWorkspacePulse` / `getWorkspaceWorkline` (`workspace-pulse.functions.ts`) | none | Workspace pulse / workline aggregates (today's bookings, next-up, capacity context) for owner resp. staff resp. shared workline | Owner-resolved resp. staff-row-resolved; booking rows projected without contact fields (`id, customer_name, scheduled_at, status` + service/staff names) | Dashboard composition reads; not a substitute for §1 projections |
| `getPersonaContextCheck` (`persona-context.functions.ts`) | none | Which personas (owner/staff/customer) the caller holds, from companies/memberships/staff/customer_accounts | Caller-scoped only | — |
| `getPersonaWorkline` (`persona-context.functions.ts`) | `{persona: "manage" \| "customer"}` | Workline for the chosen persona | Caller-scoped only | — |
| `getMyWorkspaceAccess` (`workspace-access.functions.ts`) | none | `{status: "ready" \| "unlinked" \| "first_run", roles}` — roles incl. `manager` when a manager membership exists; reveals no company records | Caller-scoped only; not an authorization check | Manager role surfaces here even though legacy resolvers exclude it |

## 3. Public booking (`booking.functions.ts`) — unauthenticated, optional context

Middleware `attachOptionalSupabaseContext` (anonymous allowed; a signed-in
customer context is attached when present). Admission authority is the
database: `create_public_booking_serialized` / `create_public_booking_series`
hold transaction-scoped advisory locks and re-check quota/availability/
capacity in the same transaction as the insert.

| Function | Input | Output | Tenant / abuse / PII | Concurrency / idempotency | Proof / notes |
|---|---|---|---|---|---|
| `getBookingConfig` (GET) | `{slug}` | Published company's public booking config: company identity fields, active services, staff (`id, display_name, title`), staff availability windows, **active `locations` plus service/staff `location_id`, service `assignment_mode`/`assigned_staff_ids`**; only active services and active staff (`staff_members.is_active`, `20261215170000`) are projected. The public page renders a location picker when more than one eligible location remains and sends the choice through slots + admission (§14) | Public read of published company only; no customer PII | Read-only | — |
| `getAvailableSlots` (GET) | `{companyId, staffId: uuid \| null, serviceId: uuid, date: CompanyLocalDate, partySize?: int 1–50, locationId?: uuid}` — `staffId: null` is the round-robin "any available" read (offered set collapses duplicate instants across eligible active professionals, `20261215170000`) | Offered slots from the single authoritative evaluator (`queryAuthoritativeSlots` → RPC `availability_slots_authoritative(…, _location_id)`, location-scoped per §11) — booking page and agent tool share it | Public; timestamps only, no PII | Advisory only — admission re-checks under lock; a shown slot can still lose the race | wrapper last defined `20261215120000` (trailing optional `_location_id`); exclusion-aware generator last defined `20261215170000` (assignment-aware offered set); EXECUTE to anon/authenticated/service_role |
| `createPublicBooking` (POST) | `{companyId, slug?, serviceId, staffId: uuid \| null, expectedStaffIds?: uuid[] (≤100, collective only), scheduledAt, locationId?: uuid, customerName (1–120), customerEmail?, customerPhone?, notes?, partySize?: int 1–500, questionAnswers?, repeatCount?: 0–52, repeatIntervalDays?: 1–180, idempotencyKey?: uuid}` — slug, when supplied, must resolve to the same company | Admitted booking `{id, …, status, confirm_deadline}`; series returns per-sibling outcomes (`recurrence.siblings`), parent returned regardless; events never repeat | Layered rate limits (per-IP 10/h, per-tenant 300/h, per-email+tenant 10/h, trusted-proxy IP). **Blocklist checked** via `checkBlocklist` → RPC `is_email_blocklisted` on the **service-role client** (PR #56 fix, §18.9); hit or infra failure → generic `"Booking could not be completed…"` (fail closed, no enumeration oracle). Verified-email signed-in customer auto-links `customer_account_id` unless owner/staff of the tenant | **Fingerprint idempotency:** same `idempotencyKey` + same request identity (service/time/party/contact, phone-normalized) replays the original booking via `find_booking_by_idempotency_key`; same key, different identity → `"This idempotency key was already used for a different booking."` A chosen `locationId` is part of request identity (`find_booking_by_idempotency_key` returns `location_id`); an unscoped retry still replays a derived location. Assignment admission (`20261215170000`) is decided inside the serialized transaction: round-robin professional selection happens there (a sent professional still requests automatic assignment), collective requires the full active assigned team (`expectedStaffIds` mismatch → "team changed" refusal), single requires an assigned active professional. Confirm deadline = per-company hours before start (default 24h), never sooner than now+60m grace; booking born `pending` awaiting two-step confirmation. Reminder waves planned best-effort after admission, never fail the booking | `tests/unit/blocklist.test.ts` (12/12 incl. anon-client-never-used), `confirm-release-waitlist.test.ts`; Phase 01 acceptance (§15). No SMS provider in production → confirmation is link-based (§14) |
| `cancelPublicBooking` (POST) | booking id + customer email (+ reason) | `{ok: true}` | RPC `cancel_booking_by_customer` enforces the service cancellation window server-side | Window/fee rules in SQL | `tests/unit/booking-cancellation-contract.test.ts` |
| `getBookingByToken` (GET) | `{token: uuid}` | Booking snapshot via RPC `booking_by_management_token` | Management token is the bearer secret; unknown token indistinguishable | Read-only | Token RPCs EXECUTE to anon/authenticated |
| `cancelByToken` (POST) | `{token: uuid, reason?: ≤500}` | `{ok: true, fee}` | RPC `cancel_booking_by_management_token`; cutoff + fee + `allow_self_cancel` enforced in SQL | — | Fee is computed and returned; with Stripe parked it is **collected nowhere** (§14) |
| `confirmBookingByToken` (POST) | `{token: uuid}` | Confirmed booking snapshot | RPC `confirm_booking_by_management_token` (expected-version aware) | `PT409`/`40001` → `BOOKING_VERSION_CONFLICT` | Two-step confirmation step 2 (link-based) |
| `rescheduleByToken` (POST) | `{token: uuid, scheduledAt, …}` | Rescheduled booking snapshot | RPC `reschedule_booking_by_management_token`; admission parity re-checked in SQL | `PT409`/`40001` → `BOOKING_VERSION_CONFLICT`; invalid time rejected | — |
| `getRescheduleSlotsByToken` (GET) | `{token: uuid, date}` | Offered timestamps via RPC `reschedule_offered_slots_by_management_token` | Rate-limited (token bucket); timestamps only | Advisory; commit re-checks | `BOOKING_SLOTS_UNAVAILABLE` on RPC failure |

## 4. Lifecycle (operator) + reschedule

Operator mutations share one shape: `{id: uuid, expectedVersion: int ≥1,
operationId: uuid, …}` → protected RPC → row `{id, status,
operation_version, …}`. The RPC re-derives actor/company/scope in SQL
(WS12 standing rule: authorization + derivation + computation inside one
definer boundary; no arbitrary-parameter helpers are client-callable).
Error mapping is uniform: `PT409`/`40001` → `*_CONFLICT` (stale version or
replayed operation), `42501` → `*_FORBIDDEN`, `22023` → `*_INVALID`,
anything else → `*_UNAVAILABLE`. Lifecycle statuses:
`pending, confirmed, completed, cancelled, no_show`.

Migration `20261214120000` (on main, unapplied to production) redefines
`transition_booking_for_operator`, `cancel_booking_for_authorized_operator`,
`reschedule_booking_for_operator`, `get_reschedule_offered_slots_for_operator`
and `search_manager_booking_schedule` in place (same signatures/grants):
scoped Managers gain lifecycle authority bounded by
`lock_manager_booking_scope` (membership + active location scope held
FOR SHARE through commit, stored booking `location_id` compared,
NULL-location bookings are company-scope/owner only, inactive location
refused, suspended company refused, active session required); Staff
authority is narrowed by `operator_booking_scope` — permission alone no
longer confers tenant-wide authority: owner, owner-role member,
explicit custom-role delegated grant for the permission, or linked
assignee (primary OR `assigned_staff_ids`) is required, with the
revocable rows locked when `_lock` is set; helpers
`operator_booking_scope` / `lock_manager_booking_scope` have NO client
grants (revoked from PUBLIC/anon/authenticated/service_role). The
`bookings staff read` RLS policy is likewise narrowed to linked
assignees who are company members (D7 at the API layer). Protected
offered slots keep the WS12 shape (booking id + date only, missing vs
unauthorized indistinguishable) and admit Manager scope as an
alternative to `bookings.edit`. Manager lifecycle mutation is
`mutateManagerBooking` (§5).

| Function | Input | Output | Tenant + permission | Proof / notes |
|---|---|---|---|---|
| `transitionBookingForOperator` (POST, `bookings.functions.ts`) | `{id, expectedVersion, status: lifecycle enum, operationId}` | Updated row via RPC `transition_booking_for_operator` | `resolveCallerCompanyId` pre-check; RPC enforces membership + `bookings.edit`-class authority against the booking's company; audit event written in SQL | `tests/unit/booking-lifecycle-transitions.test.ts`; RPC last defined `20261214120000` (Manager scope + Staff narrowing above; PT409 sqlstate), EXECUTE authenticated/service_role; production still has the `20261128130000` definition |
| `cancelBookingForAuthorizedOperator` (POST, `booking-cancellations.functions.ts`) | `authorizedOperatorBookingCancellationInput {id, expectedVersion, operationId, reason}` | `{id, status: "cancelled", operation_version, cancelled_at, cancel_reason, updated_at, cancellation_work_id, cancellation_work_status}` via RPC `cancel_booking_for_authorized_operator` | Membership resolved before the RPC so an unlinked session fails closed even with a valid booking UUID; cancellation work (slot release / waitlist recovery) is durable-work truth from SQL | Errors `BOOKING_CANCELLATION_{CONFLICT,FORBIDDEN,INVALID,UNAVAILABLE}` |
| `getRescheduleOfferedSlots` (GET, `bookings.functions.ts`) | **Strict** zod `{bookingId: uuid, date: CompanyLocalDate}` — exactly two fields; client-supplied company/service/staff/party-size is rejected | `{supported: true, slots: string[]}` or `{supported: false, reason: "booking_not_reschedulable" \| "event_booking" \| "no_primary_staff"}`; unknown vs unauthorized booking → `BOOKING_NOT_FOUND` (no enumeration) | RPC `get_reschedule_offered_slots_for_operator(_booking_id,_local_date)` resolves booking + company in SQL, enforces Manager scope OR the `bookings.edit` delegated/assignee path (`operator_booking_scope`, `20261214120000`), derives service/all assigned staff/party size server-side, timestamps only, no PII. Offered set excludes the booking itself; under `20261215170000` the exclusion layer resolves target staff from the excluded booking's `assigned_staff_ids` (non-primary time off blocks the slot at every layer) | `tests/unit/reschedule-offered-slots.test.ts`, `tests/security/reschedule-*.local.sql` (signatures/fixtures repaired on main by merged PR #64, §14.2); RPC last defined `20261214120000` |
| `rescheduleBookingForOperator` (POST, `bookings.functions.ts`) | `{id, expectedVersion, scheduledAt, operationId}` | Updated row via RPC `reschedule_booking_for_operator`; a taken slot is rejected without a lifecycle write | Same SQL gate as the slot read — read and commit cannot drift | Errors as lifecycle shape above |


## 5. Scoped Manager (`manager-workspace.functions.ts`, `operator-booking.functions.ts`) — new since Nov 30

A Manager is a `company_members` row with `role = 'manager'` and a scope:
`manager_scope = 'company'`, or `'location'` with `manager_location_id`
(composite FK to `locations(company_id, id)`, CHECK-enforced shape on both
`company_members` and `invite_tokens`; migration `20261208110000`).
Location scope sees only that location's bookings (NULL-location rows are
company-scope/owner triage only); `20261212160000` additionally excludes
managers from six legacy member-manage RLS policies so a location-scoped
JWT cannot read/write company-wide through PostgREST. Managers are
excluded from `resolveCallerCompanyId` / `isCompanyMember` fallback and
from owner surfaces (§2) — every manager read below is a SECURITY DEFINER
RPC that re-derives scope from `auth.uid()` in SQL, EXECUTE to
`authenticated` only (revoked from PUBLIC/anon/service_role), and the
server function zod-parses the RPC result before returning it, so the
projection is pinned on both sides. **None of this is in production yet**
(§16: `20261208110000`–`20261208150000`, `20261212153000`, `20261212160000`,
`20261214120000`, `20261215170000` unapplied). Manager booking
**lifecycle mutation** (`mutateManagerBooking`) and manager
reschedule-slot reads (`getManagerRescheduleOfferedSlots`) are on main
(rows below); manager writes remain booking admission + lifecycle only
(§14).

| Function | Input | Output / projection | Scope enforcement | Proof / notes |
|---|---|---|---|---|
| `getMyManagerScopes` (GET) | none | `[{company_id, company_name, timezone, scope: "company"\|"location", location_id, location_name}]` via RPC `get_my_manager_scope()` | Caller's own memberships only | Empty array = not a manager anywhere |
| `getManagerOverview` (GET) | `{companyId: uuid, day?: CompanyLocalDate}` | `{day, total, statuses{}, services[{service,count}], bookings[{id, customer_name, scheduled_at, service, status}]}` via `get_manager_overview` | RPC checks manager membership + location scope for the company/day; customer **name only**, no contact fields | — |
| `issueManagerInvitation` (POST) | `{email, locationId: uuid \| null}` | `{token: string \| null}` — raw invite token returned once to the issuing owner; only its hash is stored (`issue_manager_invitation(_email,_hash,_location_id)`; null location = company scope) | Owner-issued; location must be active in the owned company | Token delivery (email) is not wired — the owner conveys it (§14) |
| `acceptManagerInvitation` (POST) | `{token: /^[A-Za-z0-9_-]{43}$/}` | `{accepted: boolean}` via invite-token acceptance (`accept_account_invitation(_hash)`, last defined `20261212160000`) | Authenticated caller; hash lookup, expiry + email binding in SQL | — |
| `listManagerBookingSchedule` (GET) | `{companyId, from, through: CompanyLocalDate, page: int 0–10000, status?, search?: ≤120, professionalId?}` | `{total, rows[{id, customer_name, scheduled_at, service, status, professional}]}` via `search_manager_booking_schedule` (rows carry `operation_version`; a `professionalId` outside the manager's location scope returns an empty page rather than leaking) | Scope-filtered in SQL (location managers see their location only); name-only PII | `20261212153000` added search/professional filters; redefined `20261214120000`; older `list_manager_booking_schedule` RPC remains defined but has no TS caller |
| `mutateManagerBooking` (POST) | Discriminated union `{action:"transition", id, expectedVersion, operationId, status:"confirmed"\|"completed"\|"no_show"}` \| `{action:"cancel", …, reason}` \| `{action:"reschedule", …, scheduledAt: datetime+offset}` | `{ok:true}` \| `{ok:false, reason:"conflict"\|"forbidden"\|"rejected"}` (PT409/40001 → conflict; 42501/P0002 → forbidden) via the caller's JWT into the §4 lifecycle RPCs — authorization against the locked booking + membership in SQL | Manager scope enforced in SQL (§4); no client-supplied company/scope | `tests/security/manager-booking-lifecycle.local.sql`, `manager-scope-concurrency.local.py`, e2e `manager-workspace.spec.ts`; acceptance manager-workspace 1/1 incl. concurrent-transition race (one winner, one PT409, one event) |
| `getManagerRescheduleOfferedSlots` (GET) | Strict `{bookingId: uuid, date: CompanyLocalDate}` (shared `rescheduleOfferedSlotsInputSchema`) | Same `{supported, slots?\|reason?}` shape as `getRescheduleOfferedSlots` (§4), via the same protected RPC | Manager scope OR `bookings.edit` path inside the RPC; timestamps only | Shared resolver `resolveRescheduleOfferedSlots` — manager and operator reads cannot drift |
| `getManagerDirectory` (GET) | `{companyId}` | `{team[{id,name,title,owner}], services[{id,name,description,duration_minutes,price_cents,currency,is_active,professionals}]}` via `get_manager_directory` | Scope-checked in SQL; no contact PII | — |
| `listManagerCustomers` (GET) | `{companyId}` | `{customers: WorkspaceCustomer[], truncated}` — RPC `get_manager_customer_bookings` returns booking rows **including customer email/phone** for in-scope bookings, aggregated server-side by `aggregateWorkspaceCustomers` | This is the one manager surface with contact PII, bounded by manager scope in SQL; `truncated` is explicit when rows < total | Manager customer visibility is scope-bound, not D7-masked — a deliberate difference from staff (§1) |
| `getManagerAvailabilityInputs` (GET) | `{companyId, staffId: uuid}` | `{weekly[], companyHours[], overrides[], timeOff[]}` via `get_manager_availability_inputs` | Scope-checked in SQL; read-only inputs, no manager availability **write** exists (§14) | Location-scoped scheduling is on main (§11) |
| `getManagerBookingOptions` (GET, `operator-booking.functions.ts`) | `{companyId: uuid}` | `{companyId, timezone, available, returnTo: "/manager/bookings", restrictedLocationId, locations[], professionals[{id,display_name,location_id}], services[{id,name,assignedStaffIds,assignmentMode,locationId,questions,maxPartySize}]}` via `get_manager_booking_options` (last defined `20261215170000`: active professionals only, collective services only when the full active team is in scope) | Options are scope-filtered in SQL (location manager: own location, `restrictedLocationId` set) | Feeds `createOperatorBooking` + `getScopedRoundRobinSlots` (§6) |

## 6. Operator booking admission (`operator-booking.functions.ts`) — new since Nov 30

Owner decisions A/A/A (2026-12-11, migration `20261212161000`): **A1**
operator bookings are **born confirmed** (operator attests agreement; no
confirm deadline, no auto-release; audit actor + source `operator`);
**A2** the blocklist is checked in the operator path — a match is surfaced
and admission requires an explicit override **with reason**, audited with
actor, reason and matched entry, never silent; **A3** `location_id` is
stamped at admission (explicit operator choice > derived sole/staff/service
location > NULL; ambiguous multi-location requires the operator to choose).
Admission runs the same transaction path as public booking (advisory
locks, quota/availability/capacity re-checks) and, since PR #59, the
resolved location is an admission input to the location-scoped
evaluator (§11), not only a post-admission stamp; the operator form's
location picker scopes its offered-slots query and clears the chosen
time on location change. **Not in production yet**
(`20261208100000`, `20261208150000`, `20261212161000`, `20261215120000`,
`20261215170000` unapplied).

| Function | Input | Output | Tenant + permission | Proof / notes |
|---|---|---|---|---|
| `getOperatorBookingOptions` (GET) | none | `{companyId, restrictedLocationId: null, timezone, available, returnTo, locations[], professionals[{id,display_name,location_id}], services[{id,name,assignedStaffIds,assignmentMode,locationId,questions,maxPartySize}]}` (active professionals/services only; collective services included only when the full assigned team is in the caller's options; `maxPartySize` clamped by group/capacity) | `resolveCallerCompanyId`; owner sees all professionals, staff caller needs `bookings.create` permission **and** staff membership and sees only themselves (`returnTo` `/dashboard/bookings` vs `/staff/bookings`) | Managers use `getManagerBookingOptions` instead (§5) |
| `createOperatorBooking` (POST) | `{companyId, serviceId, staffId: uuid \| null, expectedStaffIds?: uuid[] (≤100), scheduledAt: datetime+offset, customerName (1–200), customerEmail ("" or email), customerPhone, notes, partySize: int 1–50, answers{}, operationId: uuid, locationId: uuid\|null, blocklistOverride: boolean, blocklistOverrideReason: ≤500}` | Discriminated result, never a raw throw: `{status:"booked", booking:{id, scheduled_at}}` \| `"slot_conflict"` \| `"request_conflict"` (PT409: operation replay/hash mismatch) \| `"forbidden"` (42501) \| `"questions"` (required answers missing) \| `"blocklisted"` + `match{scope,entryType,entryValue}` \| `"location_required"` \| `"invalid"` (22023/P0001) \| `"unavailable"` | RPC `admit_booking_for_operator(…15 args, trailing `_expected_staff_ids`…)` (last defined `20261215170000`) re-derives actor/company/scope in SQL: owner, staff with `bookings.create`, or scoped Manager (location manager's bookings are forced to their location; staff/service must be in scope). `staffId: null` requests round-robin automatic assignment inside the transaction; collective admission checks `expectedStaffIds` against the current active team. Override without reason is invalid in SQL. Reminder waves planned best-effort after admission | `tests/unit/operator-booking-decisions.test.ts`; e2e `operator-booking-lifecycle.spec.ts`. `operationId` + request hash make retries idempotent: same operation + same payload replays the receipt, different payload → `request_conflict` |
| `getScopedRoundRobinSlots` (GET, `operator-booking.functions.ts`) | `{companyId, serviceId: uuid, date: CompanyLocalDate, partySize: int 1–50, locationId?: uuid, managerWorkspace: boolean}` | `{slots: string[], scheduleVersion}` — deduplicated offered instants across the service's eligible professionals via the authoritative evaluator | Auth + active session; re-derives options through `getManagerBookingOptions` (managerWorkspace) or `getOperatorBookingOptions`, refuses non-round-robin services and any `locationId` other than a location manager's `restrictedLocationId` ("Booking setup is unavailable.") | Advisory only — admission re-decides assignment under lock (§3/§6) |

## 7. Recovery + waitlist

The automatic loop is real, and since PR #61 the manual commands are
too (owner-governed, migration `20261215160000`, unapplied to
production). Sweep
driver: `POST /api/public/cron/confirm-release` (§17) →
`runConfirmReleaseSweep` (`confirm-release.server.ts`): releases overdue
unconfirmed bookings (RPC `release_unconfirmed_booking`, service-role
only), reconciles lost release notices, expires stale offers, offers freed
slots to the waitlist per-slot under an advisory lock (RPC
`offer_waitlist_slot`, service-role only), marks no-shows
(`mark_booking_no_show_system`), dispatches due reminders through the
§12 router. Offer hold is advisory — accept re-checks admission.

| Function | Input | Output | Tenant / PII | Proof / notes |
|---|---|---|---|---|
| `listWaitlist` (POST, `workflows.functions.ts`) | `{companyId: string}` (identity-cast validator — no zod; RLS on the caller's client is the tenant boundary, named honestly) | **Exactly six fields:** `id, customer_name, service_id, status, offer_expires_at, party_size`, newest first. `notify_token`, email, phone never leave the server through this function | Auth + active session; company filter in query, RLS behind it. API-layer column discipline (`20261204090000`): table SELECT revoked, re-granted minus `notify_token/customer_email/customer_phone`, so a member JWT cannot read them via PostgREST either | `tests/unit/waitlist-projection.test.ts` (exact six, token/wildcard forbidden) |
| `joinWaitlist` (POST, public) | `{companyId, serviceId, staffId?, name, email, phone?, preferredFrom?, preferredTo?}` (identity-cast; target validated server-side: published company, active service in company, staff assigned to service, sane window) | `{id}` only — the `notify_token` is generated and stored server-side, never returned | Public write, layered fail-closed rate limits (per-IP 10/h, per-email+tenant 5/h, per-tenant 200/h); service-role insert after validation | — |
| `getWaitlistOffer` (GET, public, `confirm-release.functions.ts`) | `{token}` | Offer by notify token, null when unknown | Token is the bearer secret | — |
| `acceptWaitlistOffer` (POST, public) | `{token}` | `{ok: true, bookingId}` or `{ok: false, unavailable: true}` (expired/gone; entry re-queues) | Token-gated; admission re-checked at accept | `tests/unit/confirm-release-waitlist.test.ts`; e2e `recovery-waitlist.spec.ts` |
| `declineWaitlistOffer` (POST, public) | `{token}` | Declined; entry will not be offered again | Token-gated | — |
| `getRecoveryOfferBoard` (GET, `recovery-actions.functions.ts`) | none | `RecoveryOfferBoard {slots[{bookingId, serviceId, serviceName, staffName, scheduledAt, releasedAt, status:"open"\|"offered", waitingCount, offeredEntryId, offeredCustomerName, offerExpiresAt, notificationStatus, notificationChannel}], waiting[exact six-field waitlist rows], fetchedAt}` via RPC `list_released_slots_for_recovery()` (owner derived in SQL; board caps 50 slots / 50 waiting) | `resolveBookingOperationsCompanyId` + owner re-check in RPC; no token/contact fields; recorded notification state shown as recorded (`pending` = queued, never sent) | `tests/unit/recovery-actions.test.ts`; MR-1..8 disposable proof |
| `offerReleasedSlotToWaitlist` (POST) | `{bookingId, waitlistEntryId, operationId: uuid}` — opaque ids only; tenant/recipient/channel/provider/expiry/idempotency derived in SQL | `ManualOfferResult`: `{offered:true, entryId, bookingId, offerExpiresAt, channel, notificationStatus:"pending", replayed}` \| `{offered:false, reason, message}` (reasons: `not_available` indistinguishable for staff/manager/other-tenant, `not_waiting`, `no_open_slot`, `slot_not_open`, `entry_does_not_match_slot`, `slot_already_offered`, `slot_unavailable`, `operation_conflict`) via RPC `offer_released_slot_to_waitlist_for_operator` | Owner only (companies.owner_id or owner-marked member), enforced inside the definer boundary; active session re-checked; fail-closed bucket `workspace.recovery-actions` 20/min | Offer semantics = sweep's: entry `waiting → notified`, expiry = `waitlist_hold_minutes` (default 15, validated 5..120), slot not reserved (accept-time admission atomic), one live offer per slot, authoritative-availability re-check, lock order matching the sweep. Notification is a `waitlist_offer` reminders row `pending` — router records suppressed/sent/failed on dispatch (§12); payload carries no accept_url/token/contact (dispatch builds the link server-side at send time) |
| `offerWaitlistEntryToNextSlot` (POST) | `{waitlistEntryId, operationId: uuid}` | Same `ManualOfferResult`; oldest matching open released slot derived in SQL via `offer_waitlist_entry_to_next_slot_for_operator` | Same owner boundary | Bookings waitlist-disclosure entry point over the same core (`manual_waitlist_offer_core`, no client grants) |
| `transitionRecoveryTask` (POST) | `{taskId, action:"start"\|"complete"\|"dismiss", operationId: uuid}` | `RecoveryTaskResult {ok:true, taskId, status, replayed}` \| `{ok:false, reason, message}` via `transition_recovery_task_for_operator`; start `open → in_progress`, complete `→ closed` (closed_at set), dismiss `→ cancelled` | Same owner boundary; task-only — no booking lifecycle write, no message | Audit: append-only `recovery_action_events` (UPDATE/DELETE rejected by trigger, owner-read RLS, detail has no contact/token); operation ids replay idempotently, reuse for a different target conflicts |
| `listWorkflows` / `upsertWorkflow` / `deleteWorkflow` (POST, `workflows.functions.ts`) | `{companyId}` / workflow payload / `{id}` | Workflow rows / `{id}` / `{ok: true}` | Auth + active session; RLS-scoped table access | Legacy workflow definitions; dispatch honesty is §12's contract, not this table's |
| `listRoutingForms` / `upsertRoutingForm` (POST) | company-scoped payloads | Routing form rows / `{id}` | Auth + active session; RLS-scoped | — |
| `submitRoutingForm` (POST, public) | form submission payload | Submission receipt | Public; form must exist (`"Form not found"`) | — |

## 8. Customers

| Function | Input | Output / projection | Tenant + permission / PII | Proof / notes |
|---|---|---|---|---|
| `listWorkspaceCustomers` (GET, `customers.functions.ts`) | `listWorkspaceCustomersInput {ownOnly?, limit?: 1–100, offset?, cursor?, search?…}` | `WorkspaceCustomersEnvelope`: `{linked, scope: "company"\|"own", customers[], totalBookings (exact count), totalCustomers, truncated, nextCursor, fetchedAt}` aggregated from bookings (fetch cap `MAX_LIST_BOOKING_ROWS = 5000`, truncation explicit) | `resolveCallerCompanyId` + `can_view_booking_queue` gate (same error codes as §1); D7 scope: owner/super_admin company-wide, staff own-assigned only; `ownOnly` selects the caller's own history even when they own the company | `tests/unit/customers.test.ts`, `customers-privacy-phase01.test.ts` |
| `listMyCustomerBookings` (GET, `customer.functions.ts`) | none | Caller's bookings across companies, newest first, limit 200; projection `MY_CUSTOMER_BOOKINGS_SELECT` = `id, scheduled_at, status, notes, customer_name, customer_email` + company/service/staff names | **Account-FK only** (`customer_account_id IN caller's accounts`) with link-suppression filter — the old verified-email read fallback is gone (§18.7); no accounts → `[]` | `tests/unit/customer-link-suppression.test.ts` |
| `changeCustomerBooking` (POST, `customer.functions.ts`) | Strict discriminated union `{slug, bookingId, expectedVersion, action: "confirm" \| "cancel" (+reason 3–500) \| "reschedule" (+scheduledAt)}` | `{ok: true, booking: snapshot}` or `{ok: false, …bookingAccountError}` via RPC `change_customer_account_booking`; reschedule replans reminder waves best-effort | Signed-in customer; ownership join + version checked in SQL (`20261203090000`, lock ordering hardened `20261204170000`). Middleware `requireSupabaseAuth + requireActiveSession` (gap closed PR #60, §18.17) | `tests/unit/customer-session-booking-actions.test.ts`; e2e `customer-account-actions.spec.ts` |
| `bindCustomerAccount` (POST) | `{slug, relink?: boolean}` | void; creates/refreshes the `customer_accounts` link and backfills history by verified email on every bind | Verified email from the user record, never JWT claims; refuses privileged members (owner/staff/super_admin) of the tenant; rate-limited 10/h per (user, ip), fail-closed. Automatic login-page bind never sets `relink`; only a deliberate re-link clears a suppression tombstone | Suppression table `customer_link_suppressions` is service-role only (`20261204120000`) |
| `unbindCustomerAccount` (POST) | `{slug? \| accountId? \| email?}` (at least one) | `{unbound: true, alreadyUnbound?}` — idempotent; self mode unlinks the caller, owner mode unlinks a customer of the caller's company | Rate-limited 10/h fail-closed; writes the suppression tombstone so the next automatic bind cannot resurrect the link (F-Q1-1) | — |
| `hasMyCustomerAppointmentContext` (GET) | none | `boolean` — caller has ≥1 account-linked booking (suppression-filtered) | Caller-scoped | — |

Customer-session RPC family (migration `20261203210000`, applied):
`confirm/cancel/reschedule_booking_for_session_customer` +
`reschedule_offered_slots_for_session_customer` exist in SQL with
authenticated EXECUTE but have **no TypeScript caller on main** — the
wired session path is `changeCustomerBooking` above plus
`list_customer_account_bookings` / `get_customer_account_reschedule_slots`
via `src/lib/customer-booking-account.ts` (account page). Named in §14.

## 9. Services

Owner-gated configuration (`myCompanyId` = local owner-only lookup);
staff read is the one member surface.

| Function | Input | Output | Tenant + permission | Proof / notes |
|---|---|---|---|---|
| `listMyServices` (GET) | none | All company services ordered by `sort_order`, `booking_questions` parsed | Owner-only | — |
| `listServicesForStaff` (GET) | none | `id, name, description, duration_minutes, price_cents, is_active, sort_order` | `resolveCallerCompanyId` (non-manager member) | Narrow projection, no questions/assignment internals |
| `upsertMyService` (POST) | `serviceInput {id?, name (1–120), description?, duration_minutes (5–480), price_cents, is_active, sort_order, buffer_before/after_min (0–240), capacity (1–500), is_recurring, assignment_mode, assigned_staff_ids, booking_questions, allow_group, max_party_size, location_id, …}` | Upserted service | Owner-only; assigned staff must belong to the workspace (`"Assigned staff includes members who do not belong to this workspace."`) | e2e `service-catalogue.spec.ts` |
| `deleteMyService` (POST) | `{id: uuid}` | Deleted | Owner-only; refused while upcoming bookings exist (count in message) | — |

## 10. Team / staff

| Function | Input | Output | Tenant + permission / PII | Proof / notes |
|---|---|---|---|---|
| `listMyStaff` (GET, `staff.functions.ts`) | none | All `staff_members` rows, `sort_order` | Owner-only (`myCompanyId` local) | Full rows incl. `user_id`, `location_id`, `is_active` (column added `20261215170000`, default true; inactive professionals are excluded from public/operator/manager options and admission) — owner surface |
| `listStaffForStaff` (GET) | none | `id, display_name, title, bio, avatar_url, sort_order` | `resolveCallerCompanyId` | Narrow projection for staff team view |
| `upsertMyStaff` (POST) | `staffInput {id?, display_name (1–120), title?, bio?, avatar_url?, location_id?: uuid\|null, sort_order}` | Upserted staff row | Owner-only; `location_id` must be a location of this workspace. **No availability rows are auto-provisioned** — creating staff inserts only the `staff_members` row (§18.13) | — |
| `deleteMyStaff` (POST) | `{id: uuid}` | Deleted | Owner-only; refused with upcoming bookings; membership cleanup handled server-side | — |
| `linkStaffByEmail` (POST) | `{staffId, email}` | Linked membership | Owner-only; user must already have signed up; one staff profile per user per workspace; provisions workspace access (retry-safe error if provisioning fails after link) | e2e `team-access.spec.ts` |
| `claimOwnerBookingProfile` (POST) | `{staffId}` | Owner linked to their own professional profile | Owner-only; one profile per account per workspace | — |
| `issueTeamInvitation` (POST, `team-invitations.functions.ts`) | `{email: ≤254}` | `{token: string \| null}` — raw 256-bit token returned once to the owner; only SHA-256 hash stored via RPC `issue_team_invitation(_email,_hash)` (migration `20261215130000`, unapplied) | Owner resolved from `auth.uid()` inside the definer boundary (no tenant parameter), active session required, 72h single-use, 20/24h ceiling under the manager-issuance advisory lock, active invites never silently replaced (re-issue only replaces revoked/expired staff invite), current members and self refused, audited `staff.invitation_issued`; EXECUTE authenticated only | Token delivery is owner-conveyed as a `/join` link fragment (never query param); no email delivery wired (§14) |
| `acceptTeamInvitation` (POST) | `{token: /^[A-Za-z0-9_-]{43}$/}` | `{accepted: boolean}` via atomic `accept_account_invitation` (verified email must match; membership + `user_roles` staff row; replay/expired refused) | Authenticated caller; hash lookup + expiry + email binding in SQL | Acceptance route `/join`; disposable proof 11/11 with auth-ingress suite; retained replay harness merged in PR #66 proves replay denial **13/13** incl. same-user and different-user replay, expired/revoked denial, and concurrent double-accept atomic single-use (§14.5) |
| `getMyStaffProfile` (GET, `staff-portal.functions.ts`) | none | Caller's staff row + `company{id,name,slug,accent_color}` | Staff-row resolution by `user_id` | — |
| `updateMyStaffProfile` (POST) | `{display_name (1–120), title?, bio?, avatar_url?}` | Updated profile | Own row only | — |
| `listMyAssignedBookings` (GET) | none | `STAFF_ASSIGNED_BOOKING_SELECT` = `id, staff_id, customer_name, customer_email, customer_phone, notes, scheduled_at, status, operation_version` + service/location names; newest first, limit 500; unlinked → `[]` | Complete assignment model: primary OR `assigned_staff_ids` (`staffAssignmentOrFilter`). Contact PII present because every row is the caller's own appointment (D7-consistent) | `tests/unit/booking-assignment.test.ts` |
| `updateMyAssignedBookingStatus` (POST) | `{id: uuid, status: pending\|confirmed\|completed\|cancelled\|no_show, expectedVersion: int ≥1, operationId?: uuid, reason?: 1–500}` | Updated row via `transition_booking_for_operator` / `cancel_booking_for_authorized_operator` | Fail-closed `isBookingAssignedToStaff` (primary OR secondary) before the RPC; default cancel reason states the channel when none typed | Same PT409 error vocabulary as §4 |
| `listMyAssignedServices` (GET) | none | Services assigned to the caller (+ location names) | Staff-row + membership verified; errors are explicit, never empty-on-failure | — |
| `getMyStaffSchedule` (GET) | none | Caller's schedule in company timezone (`id, scheduled_at, status, customer_name` + service) | Assignment-filtered; oversize schedule is an explicit error, not silent truncation | e2e `staff-self-service.spec.ts` |

## 11. Availability, business hours, holidays, locations

Two availability families, no RPC layer: owner family gated by
`companyForStaff` (caller owns a company **and** the staff row belongs to
it — owner-only in effect), self family gated by the caller's own staff
row. Overlap and time-range validation (`assertNoAvailabilityOverlap`,
`assertTimeRange`) run server-side on every write.

**Location-scoped scheduling (PR #59, migration `20261215120000`,
unapplied): locations are scheduling capacity, not only attribution.**
Effective location resolves in ONE internal helper
(`resolve_scheduling_location`, no client grants): explicit choice >
rescheduled booking's own `location_id` > staff home > service location
> sole active location > NULL unscoped (tail = PR #48 stamp order, so
scheduled and stamped location agree; admission inserts the effective
location directly, stamp trigger remains fallback). Staff/service with
an active same-company `location_id` schedule only there; NULL =
floating/everywhere (legacy rows keep working); conflicting assignments
offer/admit nothing; foreign/inactive/conflicting explicit location
refuses with the generic availability message. Per-location business
hours (`location_business_hours`, location+weekday unique, `is_closed`
supported, composite FK, RLS/grants mirroring `company_business_hours`):
a location row REPLACES the company template for that location/weekday,
deleting it restores fallback, no row anywhere = historical
unconstrained; events still skip business hours.
`staff_availability.location_id` nullable (NULL = everywhere): scoped
rows replace unscoped rows for that weekday at that location; unscoped
bookings see only unscoped rows. Date overrides, time off, busy blocks,
holidays, overlap/capacity and caps stay person/service/company-level —
a person booked at A blocks an overlapping booking at B. Timezone stays
company-level (`locations.timezone` is a label; local date/weekday/hours
use `companies.timezone`), making single-location equivalence
unconditional. Multi-location floating staff + unassigned service with
no explicit choice stays UNSCOPED for public booking (operator booking
still requires a choice); waitlist refill admits unscoped the same way
(entries carry no location — threading the released booking's location
is a noted follow-up, §14). Reschedule keeps the booking at its
location (even if later deactivated; reassigning staff/service away can
therefore block reschedule — no location-change reschedule exists).
Trailing optional `_location_id` on evaluator, slot generator,
offered-set helper (7-arg), admission core, public wrapper and series
RPC; the public slot generator delegates to the exclusion-aware
generator (excluding variant stays internal, no grants). Proof:
LS-1..LS-11 disposable suite + `tests/unit/location-scoped-scheduling.test.ts`.

| Function | Input | Output | Tenant + permission | Notes |
|---|---|---|---|---|
| `listStaffAvailabilityForOwner` / `upsertStaffAvailabilityForOwner` / `deleteStaffAvailabilityForOwner` (`staff-availability.functions.ts`) | `{staffId}` / `availInput {id?, staffId, weekday 0–6, start_time, end_time, locationId?: uuid\|null}` / `{id, staffId}` | `staff_availability` rows | `companyForStaff` owner gate; supplied `locationId` must be a location of this workspace, overlap checked same-scope | Scoped-row semantics above |
| `listMyAvailability` / `upsertMyAvailability` / `deleteMyAvailability` (`staff-portal.functions.ts`) | none / `availInput {id?, weekday, start_time, end_time}` / `{id}` | Own **unscoped** (`location_id IS NULL`) `staff_availability` rows only | Own staff row; unlinked → `"Not linked to any staff profile."` | Location-scoped rows are owner-managed (§11 owner family); the self family cannot read, update, or delete them (enforced in the functions and in the `availability self manage` RLS policy, `20261215170000`) |
| `listStaffOverrides` / `upsertStaffOverride` / `deleteStaffOverride` (`staff-overrides.functions.ts`) | `{staffId}` / override payload / `{id}` | `staff_hour_overrides` rows (date-specific closed/open overrides) | `companyForStaff` owner gate; open override requires valid times (`validateOverrideTimes`) — never silently treated as closed | — |
| `listStaffTimeOff` / `upsertStaffTimeOff` / `deleteStaffTimeOff` (`staff-time-off.functions.ts`) | `{staffId}` / `timeOffInput {id?, staffId, starts_at, ends_at, reason?}` / `{id, staffId}` | `staff_time_off` rows | `companyForStaff` owner gate; API-layer role boundaries `20261204100000` (owner manage + self manage) | — |
| `listMyTimeOff` / `upsertMyTimeOff` / `deleteMyTimeOff` | none / `myTimeOffInput {id?, starts_at, ends_at, reason?}` / `{id}` | Own time-off rows | Own staff row | — |
| `listBusinessHours` / `upsertBusinessHours` / `deleteBusinessHours` (`business-hours.functions.ts`) | none / `businessHoursInput {id?, weekday 0–6, start_time, end_time}` / `{id: uuid}` | `company_business_hours` rows (table created `20261125040000`, present in production) | Owner-only local `myCompanyId` | Nov 30 staging-provisioning question is moot — staging is gone, table is in the chain and in production |
| `listCompanyHolidays` / `createCompanyHoliday` / `deleteCompanyHoliday` (`company-holidays.functions.ts`) | none / holiday payload / `{id: uuid}` | `company_holidays` rows | Owner-only local `myCompanyId` | Holidays close public booking (`"That date is closed."`) |
| `listLocations` (GET, `locations.functions.ts`) | `{companyId?: uuid}` — accepted for compatibility, **never trusted for scoping** | All location rows, `sort_order` | `resolveCallerCompanyId` server-side | — |
| `upsertLocation` (POST) | `{id?, companyId? (ignored), name (1–120), address?, phone?, timezone?, isActive?}` | Upserted location; supplied `id` selects update only when the row exists for this company | `resolveOwnedCompanyId` — writes owner-only | — |
| `deleteLocation` (POST) | `{id}` | Deleted | Owner-only, company-scoped. Deleting a location nulls `manager_location_id` (FK `ON DELETE SET NULL`) — a location manager whose location disappears loses location scope until re-scoped (`20261212160000` hardening) | e2e `locations-containment.spec.ts` |
| `listLocationAssignments` (GET) | `{id: uuid}` (location) | Staff + services with their location attribution | `resolveOwnedCompanyId` — owner-only | — |
| `listLocationBusinessHours` / `upsertLocationBusinessHours` / `deleteLocationBusinessHours` (`business-hours.functions.ts`) | `{locationId: uuid}` / `{locationId, weekday 0–6, start_time?, end_time?, is_closed?}` / `{locationId, weekday}` | `location_business_hours` rows for the location | Owner-only; location must belong to the owned workspace (`assertOwnedLocation`) | Closed-day support; delete restores company-template fallback |

## 12. Notifications — router contract + channel status

**Router** (`src/lib/notification-router.ts`,
`NOTIFICATION_ROUTER_CONTRACT_VERSION 1.0.0`; adapters in
`notification-adapters.server.ts`). Every outbound notification goes
through one adapter interface: `NotificationAdapter {id, channel,
isConfigured(ctx), send(message, ctx)}`, raw fetch, no vendor SDK.
Registration: `registerNotificationAdapter(adapter)`; resolution = first
registered adapter for the channel that `isConfigured(ctx)` — registration
order is precedence order; duplicate ids throw. Built-ins, in order:
`email → smtp` (nodemailer, SMTP-only; Resend removed), `sms → twilio`,
`whatsapp → meta_whatsapp` (Meta Cloud API, **template-only** — no
template = terminal `unsupported`, never free-form), `telegram →
telegram` and `discord → discord` (official bot APIs, business/owner
alerts only, never customer reminder rows, no `reminders` row written —
the returned `DeliveryReport` is the audit record). UltraMsg is
deliberately absent and can never be selected.

**Off by default (owner decision 2026-12-12):** credential presence alone
never enables a send. Each channel needs its explicit platform enable key
(`platform_settings`, env fallback) set to `true/1/yes/on`:
`NOTIFY_EMAIL_PROVIDER_ENABLED`, `NOTIFY_SMS_PROVIDER_ENABLED`,
`NOTIFY_WHATSAPP_PROVIDER_ENABLED`, `NOTIFY_TELEGRAM_PROVIDER_ENABLED`,
`NOTIFY_DISCORD_PROVIDER_ENABLED` — in addition to the per-company
`companies.notify_*_enabled` preference; both layers must allow.
`dispatchNotification` checks, in order: (1) enable switch → terminal
`suppressed` / `provider_disabled:<channel>`; (2) adapter configured →
terminal `suppressed` / `provider_not_configured:<channel>`; (3) adapter
send → `sent`, or throw mapped to retryable `failed`. Disabled/unconfigured
makes **zero network calls**; only `failed` drives dispatch retry/backoff.
Suppressed attempts are recorded as `suppressed` reminder rows — visible,
terminal, never retried, never presented as sent.

**Secrets:** per-company WhatsApp/Telegram/Discord tokens live in
`company_notification_provider_secrets` — RLS enabled, no
anon/authenticated policies, privileges revoked, **service-role only**
(migration `20261212090000`, **not yet applied to production**; the status
endpoint treats a missing table as not-configured, never an error).
Twilio credentials remain in `company_secrets` (member-readable under RLS,
which is why new provider tokens were not put there). Token values exist
only in server memory (`NotificationContext`); status responses carry
presence booleans only — never a value, mask, length, or partial key.

| Function | Input | Output | Tenant + permission | Proof / notes |
|---|---|---|---|---|
| `getCommunicationChannelStatus` (GET, `communication-channels.functions.ts`, contract 1.1.0) | `{companyId: uuid}` | `{sms{configured, provider: "twilio"\|"none"}, whatsapp{configured, legacyUltraMsgPresent}, email{configured} (platform SMTP presence), telegram{configured}, discord{configured}, voice{configured: false} (literal — no voice channel exists), reminderAttempts{pending,sent,failed,suppressed,cancelled}, fetchedAt}` | `assertCommunicationsManager`: super_admin, company owner, or member with `communications.manage` permission; 42501 → authority error. Presence read server-side after the check, reduced to booleans | `tests/unit/notification-router.test.ts`, `notifications-dispatch.test.ts`, `notifications-smtp-transport.test.ts`. Reminder counts read ≤1000 rows. **No `delivered` state exists** — `sent` means recorded handoff to the provider path, never proven carrier delivery |
| `listMyTemplates` (GET) / `listMyNotificationLog` (GET) (`notifications.functions.ts`) | none | `[]` — deliberately inert legacy endpoints | Auth + active session | Phase 7 retirement boundary: no caller may infer attempted/sent/delivered from these |
| `upsertMyTemplate` (POST) | any object | Throws `"Notification templates are unavailable while outbound delivery is disabled."` | Auth + active session | Template configuration is not a live contract |
| `getMyCompanySecrets` (GET) / `updateMyCompanySecrets` (POST) (`companies.functions.ts`) | none | **410** `"Legacy communication credential retrieval/configuration is disabled."` | Auth + active session | Credential read/write through server functions is retired; placement is operator-side |

Production truth: SMTP values are not placed (gate 7), no SMS provider is
configured, every channel enable switch is off — in production today,
dispatch records `suppressed` and sends nothing. One live send per channel
remains owed after credential placement + enabling (§14).

## 13. Company, calendar sync, permissions, quota, tenant

| Function | Input | Output | Tenant + permission | Notes |
|---|---|---|---|---|
| `getCompanyBySlug` (GET, public, `companies.functions.ts`) | `{slug}` | Public company profile + services/staff/gallery projections (signed media URLs, 7-day) | Public client; published surface only | No secrets, no member data |
| `checkSlugAvailable` (GET, public) | `{slug}` | Availability boolean (exact count) | Public | — |
| `getMyCompany` (GET) | none | Caller's company (owned or membership-resolved) | Auth + active session | — |
| `repairMyCompanyAccess` (POST) | none | Repaired access or `"No company found for this account."` | Auth + active session | — |
| `getOnboardingReadiness` (GET) | none | Setup readiness (published, services, staff, availability presence) | Caller-company scoped | Guided-setup contract for a new business |
| `createMyCompany` (POST) | `{slug, name (1–120), tagline?, timezone, …}` | Created company + owner role/membership grants | Auth + active session | Friendly error mapping on slug conflict |
| `updateMyCompany` (POST) | `{name, tagline?, description?, accent_color? (hex), …}` | Updated company | Owner-resolved | — |
| `startGoogleCalendarConnect` / `disconnectGoogleCalendar` / `listStaffCalendarConnections` / `syncGoogleCalendarNow` / `syncMicrosoftCalendarNow` (`calendar.functions.ts`) | staff-scoped payloads | OAuth connect start / disconnect / connection list (`staff_id, google_email, calendar_id, last_sync_at, sync_status, last_sync_error, last_sync_event_count`) / sync outcome | Owner-company gate (`ownerCompanyId`); `"Staff not found."` / `"Not connected"` are explicit states | Sync writes booking events to the external calendar; it is not an availability authority |
| `listExternalFeeds` / `addExternalFeed` / `removeExternalFeed` / `syncExternalFeed` | `feedInput {staffId, label, kind: "ical"\|"caldav", url, username?, password?, writable, caldav_home?}` | Feed rows (credentials never projected back) / sync outcome | Owner-company gate | On main (`20261215141000` + `calendar-feed-connection.server.ts`, unapplied to production): new feeds seal url/home/username/password into a `v1:` AES-256-GCM envelope (`connection_ciphertext`, AAD bound to company+feed id, key from `CALENDAR_FEED_ENCRYPTION_KEY` 32-byte base64, https-only URLs without embedded credentials/fragment) written via service-role; trigger `enforce_calendar_feed_envelope` rejects any insert/update leaving plaintext columns non-null or ciphertext absent/not `v1:`; API grants narrowed to a safe column projection for `authenticated` (label/writable/sync_status update only), connection columns revoked from PUBLIC/anon/authenticated; list/status projections drop url/error; `addExternalFeed` returns `{ok:true}`; legacy rows are retained for operator-controlled reconnection and fail sync with a reconnect message, never silently read. Requires `CALENDAR_FEED_ENCRYPTION_KEY` placed before use — unplaced key fails closed; production still has the pre-F4.2 plaintext-column schema until apply, and legacy production rows need operator-controlled reconnection after apply (§14) |
| `getIntegrationStatus` / `triggerIntegrationSync` (`integrations.functions.ts`) | company-scoped payloads | Integration status / queued sync | Owner-company gate | Feed projection drops url/last_sync_error; external-feed sync update no longer writes `last_sync_error` from the caller client (F4.2, on main) |
| `listPermissions` / `getMyPermissions` (`permissions.functions.ts`) | none | Permission catalogue / caller's effective permissions (role + custom-role grants) | Auth + active session; `getMyPermissions` fails explicit (`"Unable to resolve workspace permissions"`) | `has_permission` has no location/team scope dimension — manager scope is enforced in manager RPCs, not here. Custom-role discovery uses the nested embed `custom_roles(custom_role_permissions(permission_key))` so delegated grants actually surface in `getMyPermissions` (action discovery only; DB RPCs authorize writes — §4). The file retains both this and the `requireAal2` gate below |
| `listRolePermissions` / `setRolePermission` | role payloads | Role-permission matrix / updated | Super_admin (`has_role`) **+ `requireAal2`** (PR #60) for platform role permissions; custom-role path owner-gated + plan-gated (`custom_roles_enabled`, Team/Enterprise) | Function-level AAL2 verified correct in closeout acceptance; UI route `/admin/permissions` reachable on main since PR #68 (layout-escape route escaping the legacy `admin.tsx` `/root` redirect for this child only; page gate super_admin + admin email whitelist + AAL2; e2e 4/4 desktop+mobile; §14.3). AAL1 super-admin is directed to step-up via `checkIsAdmin.mfaRequired`. Production beta still redirects until deploy |
| `listCustomRoles` / `createCustomRole` / `setCustomRolePermission` / `deleteCustomRole` / `assignCustomRole` | custom-role payloads | Custom roles + grants | `requireCompanyOwner` / `requireCustomRoleOwner` + plan gate | — |
| `getCompanyQuotaUsage` (GET, `quota.functions.ts`) | `{companyId: uuid}` | `{usage{}, limits{}, plan_name}` (monthly counters where scoped) | `requireCompanyAccess` (manager excluded) | Read model only — admission enforces quota in SQL |
| `assertQuota` (POST) | `{companyId: uuid, key}` | `{ok}` | `requireCompanyAccess` | Advisory pre-check; unknown key → `{ok: true}` |
| `resolveTenantByRequestHost` (GET, public, `tenant.functions.ts`) | none (request host) | `{slug, source: "domain"\|"subdomain"}` \| `{slug: null, source: "wildcard-unknown"}` \| `null` (platform host) | Public; slug only | — |

## 14. Unsupported / missing commands — named honestly

Absent on main at `3bd66820` unless marked production-only. The former
PR #55 candidate items (Manager lifecycle, Staff narrowing, F4.1/F4.2,
rate-limit revocation) are **merged** and contracted in
§4/§5/§13/§15/§16; they are absent only from production until apply +
deploy. Phase 01 acceptance PASS on main (intro) does not close any
item below; items 2-5 are the closeout findings since closed on main,
kept numbered so earlier references stay valid.

1. **Production apply + deploy (NO-GO).** 19 migrations on main
   unapplied (§16); production beta has none of the
   Manager/operator/location/assignment/invitation/recovery/
   provider-secret/F4.1/F4.2 contracts. Verified read-only 2026-12-16
   (no longer owed as discovery): no production migration ledger
   exists, F4.1 anon write-grant drift is live on the five catalog
   tables, calendar feeds 0 rows, MFA 0 legacy rows / 0 native
   factors. Remaining owner inputs before any window: ledger-baseline
   decision (baseline the 180 beta migrations, then apply the 19
   through it — recommended — or filename-diff + object verification
   only), SMTP sender/credentials (Auth + app) + proven sends,
   SMS/channel credentials + explicit per-channel enabling + one live
   send per enabled channel (channels ship OFF, §12),
   `CALENDAR_FEED_ENCRYPTION_KEY` provisioning (before first feed use;
   zero existing feeds), Google broker + refresh-reuse disposition,
   rollback trigger. Release-window steps (checklist
   `docs/phase01-production-deploy-checklist.md`): pin target SHA +
   gate green on that exact tree, encrypted backup + checksum +
   isolated restore verification, ledger baseline if chosen, GoTrue
   production config + legacy MFA drop (zero rows), apply the 19 in
   filename order (plus PR #63's `20261216100000` as a 20th only if
   #63 has merged before the window, §14.16), post-apply grant checks
   (F4.1 five tables SELECT-only for anon; provider-secrets
   service-role only; `revoke_user_auth_sessions` service-role only;
   PostgREST pre-request hook verification), deploy behind healthz,
   Owner/Manager/Staff/customer real-session smoke, channel proof.
   No deploy or production migration application is authorized by
   this matrix.
2. **PR #64 — RESOLVED on main (merged `8b0e6b3f`).** SQL
   contract-test signature/fixture repair for the location-aware
   signatures, plus the semver GHSA-rfgr-cjwv-66j6 audit fix
   (lockfile-only 6.3.2/7.8.6; the advisory was red on main itself,
   gate not weakened). The admission-hardening /
   reschedule-offered-context / reschedule-self-exclusion suites pass
   against main's signatures; no contract above changed.
3. **`/admin/permissions` — RESOLVED on main (PR #68 merged
   `3bd66820`).** The page moved to the TanStack layout-escape route
   `admin_.permissions.tsx` (URL unchanged), escaping the legacy
   `admin.tsx` `/root` redirect for this child only; page gate aligned
   with the `/root` console (super_admin + admin email whitelist +
   AAL2, AAL1 directed to step-up, non-admin denied in place);
   `listRolePermissions`/`setRolePermission` unchanged; e2e 4/4 on a
   disposable stack. Production beta still has the unreachable route
   until deploy.
4. **`test:qa:sweep` — RESOLVED on main (PR #67 merged `c3ca7f92`).**
   Feed fixtures now seed through the F4.2 envelope (plaintext columns
   NULL, `v1:` sentinel ciphertext); fresh disposable-stack run
   **21/21 secure, 0 findings**, probes executed. No probe assertion
   was weakened.
5. **Invitation replay — RESOLVED on main (PR #66 merged
   `e21b25fd`).** Retained harness
   (`bun run test:qa:invitation-replay`) proves **13/13**: single
   accept with singular side effects, same-user and different-user
   replay denied with no duplicate membership/role/audit rows,
   expired/revoked denied, concurrent double-accept yields exactly
   one success (atomic single-use).
6. **Location residuals.** The public booking page now has a location
   picker (§3) and location-hours settings UI exists on the §11 server
   functions. Still absent: waitlist entries carry no location — refill
   admits unscoped/derived, released-booking location is not threaded;
   no location-change reschedule exists (reschedule keeps the booking
   at its location, §11).
7. **Invitation delivery.** Manager and staff invitations return the
   raw token once to the owner; email delivery is not wired.
8. **Auth residuals.** Production GoTrue env apply (repo values only,
   §auth conventions); email confirmation stays off until SMTP gate 7
   proven; legacy MFA table drop (census done: 0 rows); DB-layer AAL2
   for direct PostgREST super-admin policies (PR #63, §14.16); Google
   broker auditability
   (OD-AUTH-4, durable fix = native GoTrue Google OAuth or removal —
   owner decision); refresh-token reuse detection (OD-AUTH-3, provider
   limitation, bounded by rotation + revocation).
9. **Customer-session RPCs unwired.** `confirm/cancel/reschedule_booking_for_session_customer`
   + `reschedule_offered_slots_for_session_customer` exist in SQL, no TS
   caller (§8). Duplicate-session-RPC cleanup remains a recorded item.
10. **Payments.** Stripe parked: checkout fails closed, no
    PaymentIntent/refund creation, cancellation fee computed but collected
    nowhere, deposits/card-on-file deferred. No payment-readiness claim is
    supported by this matrix.
11. **Outbound delivery in production.** Router + adapters are on main;
    production has no SMTP values, no SMS provider, all enable switches
    off (§12). Link-based confirmation only; no inbound SMS; WhatsApp/
    Telegram/Discord sends unproven live; one live send per channel owed
    after credential placement + enabling.
12. **Manager writes beyond booking.** No manager availability/services/
    team write commands; manager writes are booking admission +
    lifecycle only.
13. **API v1 / developer platform.** Retired — every route returns 410
    (§17). MCP server + SDK exist in-tree but are not a supported frontend
    contract (dormant-or-wire is an owner pick).
14. **Staff availability auto-provisioning.** None (§10–§11): a new staff
    member has no availability until rows are created explicitly.
15. **Revenue reporting.** Deferred until a genuine payment settlement
    source exists (§2); booking-count reporting only.
16. **PR #63 (Codex) — named remaining dependency, not on main.**
    DB-layer AAL2 for direct PostgREST super-admin access:
    `20261216100000_postgrest_super_admin_assurance.sql` extends
    `enforce_active_session()` (the `pgrst.db_pre_request` hook) to
    deny AAL1 super-admin Data API requests (42501) except the exact
    `/rpc/current_session_active` and `/rpc/has_role` boolean paths.
    Until it merges and applies, the residual in §14.8 stands:
    function-level `requireAal2` is enforced, direct PostgREST under
    RLS super-admin policies is not AAL2-gated. If #63 merges before
    the production window its migration joins the apply set as the
    20th, after `20261215170000`; post-apply verification is in the
    deploy checklist. This refresh does not implement, sync, or merge
    PR #63.

## 15. Core RPC inventory (Postgres, `public`)

"Last defined" = the migration whose definition is live on a fresh chain
at main `3bd66820`; grants are the chain's final state. Applied = in the
production database today (beta `3dc3dd64` + Dec 3/4 tail); unapplied =
main-only until the §16 apply (no production ledger exists; §14.1). Proof for
the set: independent Phase 01 acceptance PASS on `70f48382`, final main `3bd66820` (three
fresh-stack Phase 01 runs 10/0/0 with 10/10 DB readbacks, Q1 30/30,
Q2 16/0, role/isolation/responsive 30/30, manual Recovery PASS —
intro), unit suite (`bun run test` = `tests/unit`, 4110 passed /
9 skipped), security SQL under `tests/security/` (17/17 focused
contracts on main since PR #64 merged, §14.2), Release Validation run
49634232061 success on the acceptance head. `test:qa:sweep` probes
execute and pass 21/21 since PR #67 (§14.4); invitation replay 13/13
since PR #66 (§14.5).
| RPC | Args → returns | EXECUTE | Last defined | Applied |
|---|---|---|---|---|
| `can_view_booking_queue` | `(_company_id)` → boolean | authenticated, service_role | `20260827093000` | yes |
| `has_role` | `(_user_id, _role)` → boolean | anon, authenticated, service_role (deliberate final state, OD3) | `20260728092023` | yes |
| `has_permission` | `(_user_id, _permission, _company_id?)` → boolean | anon, authenticated, service_role (deliberate, OD3) | `20261208110000` (manager-aware) | **no** — production has the pre-manager definition |
| `is_company_member` | `(_company, _user)` → boolean | anon, authenticated (deliberate, OD3) | `20261208110000` (manager-aware) | **no** — pre-manager definition in production |
| `transition_booking_for_operator` | `(_booking_id, _expected_version, _next_status, _operation_id)` → row | authenticated, service_role | `20261214120000` (Manager scope + Staff narrowing) | **no** — production has the `20261128130000` definition |
| `cancel_booking_for_authorized_operator` | `(_booking_id, _expected_version, _operation_id, _reason)` → row | authenticated, service_role | `20261214120000` | **no** — pre-Manager definition in production |
| `reschedule_booking_for_operator` | `(_booking_id, _expected_version, _scheduled_at, _operation_id)` → row | authenticated, service_role | `20261214120000` | **no** — pre-Manager definition in production |
| `get_reschedule_offered_slots_for_operator` | `(_booking_id, _local_date)` → jsonb `{supported, slots?\|reason?}` | authenticated, service_role | `20261214120000` (Manager scope OR delegated/assignee path) | **no** — production has the `20261128110000` definition |
| `booking_by_management_token` | `(_token)` → jsonb | anon, authenticated | `20261125050000` | yes |
| `confirm_booking_by_management_token` | `(_token, _expected_version?)` → jsonb | anon, authenticated | `20261128130000` | yes |
| `cancel_booking_by_management_token` | `(_token, _reason?)` → jsonb | anon, authenticated | `20261125052000` | yes |
| `reschedule_booking_by_management_token` | `(_token, _scheduled_at, _expected_version?)` → jsonb | anon, authenticated | `20261128130000` | yes |
| `reschedule_offered_slots_by_management_token` | `(_token, _local_date)` → `TABLE(start_at)` | anon, authenticated, service_role | `20261128120000` | yes |
| `cancel_booking_by_customer` | `(_booking_id, _customer_email, _reason?)` → jsonb | anon, authenticated | `20261125052000` | yes |
| `create_public_booking_serialized` / `create_public_booking_series` | admission args (+ `_repeat_count, _repeat_interval_days`, trailing `_location_id`) → jsonb receipt | anon, authenticated, service_role (revoked from PUBLIC) | `20261215120000` | **no** — pre-location form in production |
| `find_booking_by_idempotency_key` | `(_company_id, _idempotency_key)` → jsonb fingerprint fields incl. `location_id` | anon, authenticated, service_role | `20261215120000` | **no** — pre-location return in production |
| `availability_slots_authoritative` | `(_company_id, _service_id, _staff_id, _local_date, _party_size=1, _location_id=NULL)` → `TABLE(start_at, end_at, …)` | anon, authenticated, service_role | `20261215120000` | **no** — pre-location form in production (see location-form row below) |
| `booking_round_robin_staff` / `booking_team_has_clash` / `booking_overlap_party` / `count_service_bookings` | admission helpers → uuid/boolean/integer | anon, authenticated (count: authenticated) | `20260627033500` / `20261125050000` | yes |
| `check_rate_limit` | `(_bucket, _key, _limit, _window_seconds)` → boolean | **service_role only** | `20261128150000` | yes |
| `is_email_blocklisted` | `(_email, _tenant_id)` → boolean | **service_role only** (anon grant rejected — enumeration oracle) | `20260818000001` | yes |
| `offer_waitlist_slot` | offer args → jsonb | **service_role only** | `20261125051000` | yes |
| `release_unconfirmed_booking` | `(_booking_id, _reason)` → jsonb | **service_role only** | `20261125052000` | yes |
| `mark_booking_no_show_system` | `(_booking_id)` → jsonb | **service_role only** | `20261125052000` | yes |
| `current_session_active` / `enforce_active_session` | `()` → boolean / void (PostgREST pre-request hook) | authenticated+service_role / anon+authenticated+service_role | `20261204160000` | yes (hook wired in production) |
| `booking_operations_followup_summary` | `(_company_id, _limit)` → `TABLE(kind,total,urgent,overdue,…)` | authenticated only | `20261204180000` | yes |
| `list_customer_account_bookings` / `get_customer_account_reschedule_slots` / `change_customer_account_booking` | slug-scoped customer-account contract → jsonb/rows | authenticated | `20261203090000` | yes |
| `confirm/cancel/reschedule_booking_for_session_customer`, `reschedule_offered_slots_for_session_customer` | `(_booking_id, _expected_version, …)` → jsonb/rows | authenticated, service_role | `20261204170000` / `20261203210000` | yes — but no TS caller (§14.9) |
| `list_my_account_auth_sessions` / `revoke_account_auth_sessions` / `accept_account_invitation` | account-security contract | authenticated / service_role / authenticated | `20261204160000` (accept last defined `20261212160000`) | yes / yes / **no** (manager-aware accept is main-only) |
| `revoke_user_auth_sessions` | `(_admin, _target)` → integer | **service_role only** | `20261207140000` | **no** |
| `admit_booking_for_operator` | 15 args (§6, trailing `_expected_staff_ids`) + location/assignment-aware admission → jsonb receipt | authenticated only | `20261215170000` | **no** |
| `get_my_manager_scope` / `get_manager_overview` / `issue_manager_invitation` | §5 | authenticated only | `20261208110000` | **no** |
| `search_manager_booking_schedule` (+ legacy `list_manager_booking_schedule`, no caller) | §5 (rows carry `operation_version`) | authenticated only | `20261214120000` | **no** |
| `get_manager_directory` | `(_company_id)` → jsonb | authenticated only | `20261208130000` | **no** |
| `get_manager_customer_bookings` / `get_manager_availability_inputs` | §5 | authenticated only | `20261208140000` | **no** |
| `get_manager_booking_options` | `(_company_id)` → jsonb (assignmentMode/locationId/restrictedLocationId, active-only) | authenticated only | `20261215170000` | **no** |
| `availability_slots_authoritative` (location form) | `(_company_id,_service_id,_staff_id,_local_date,_party_size=1,_location_id=NULL)` → `TABLE(start_at,end_at,…)` | anon, authenticated, service_role | `20261215120000` | **no** — production has the pre-location 5-arg form |
| `is_booking_slot_available_authoritative` / `is_offered_slot_authoritative` | evaluator/offered-set, trailing `_location_id` (6-arg offered form kept as delegating wrapper) | anon, authenticated, service_role (PUBLIC revoked) | `20261215120000` | **no** |
| `resolve_scheduling_location` / `availability_slots_authoritative_excluding` | internal location resolution / assignment-aware exclusion generator (round-robin any-available, collective team, excluded-booking assigned set) | **no client grants** (WS12) | `20261215120000` / `20261215170000` | **no** |
| `create_public_booking_serialized` / `create_public_booking_series` / `admit_booking_for_operator` / `find_booking_by_idempotency_key` (location forms) | trailing `_location_id`; admission inserts effective location; fingerprint returns `location_id` | anon+authenticated+service_role / authenticated only / anon+authenticated+service_role | `20261215120000` | **no** |
| `issue_team_invitation` | `(_email,_hash)` → boolean | authenticated only | `20261215130000` | **no** |
| `offer_released_slot_to_waitlist_for_operator` | `(_booking_id,_waitlist_entry_id,_operation_id)` → jsonb outcome | authenticated only (PUBLIC/anon revoked) | `20261215160000` | **no** |
| `offer_waitlist_entry_to_next_slot_for_operator` | `(_waitlist_entry_id,_operation_id)` → jsonb outcome | authenticated only | `20261215160000` | **no** |
| `transition_recovery_task_for_operator` | `(_task_id,_action,_operation_id)` → jsonb outcome | authenticated only | `20261215160000` | **no** |
| `list_released_slots_for_recovery` | `()` → released-slot board rows (owner derived) | authenticated only (PUBLIC/anon revoked) | `20261215160000` | **no** |
| `manual_waitlist_offer_core` / `recovery_actor_is_owner` / `recovery_operation_replay` | internal recovery helpers | **no client grants** | `20261215160000` | **no** |
| `operator_booking_scope` / `lock_manager_booking_scope` | internal authorization helpers (Manager scope + Staff assignment/delegated-grant authority, §4) | **no client grants** (revoked incl. service_role) | `20261214120000` | **no** — main-only until apply |
| `rate_limits` table grants + `pgrst.db_pre_request` | `REVOKE ALL ON rate_limits FROM PUBLIC, anon, authenticated`; installs `public.enforce_active_session` as the authenticator pre-request hook in-DB + `NOTIFY pgrst` | service-role internal surface | `20261214121000` | **no** (production hook was wired operationally for the beta; this migration makes it chain-reproducible) |
| Anon catalog grants (F4.1) | Revokes anon INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN (table + column grants) on `companies, locations, services, staff_members, staff_time_off`; SELECT grants and RLS untouched | anon = read-only catalog boundary | `20261215140000` | **no**; production anon write-grant drift confirmed live 2026-12-16, remains until apply; post-apply ACL re-query is the acceptance check (§14.1) |
| Calendar feed envelope (F4.2) | `connection_ciphertext` column, plaintext url nullable, column-grant narrowing, `enforce_calendar_feed_envelope` trigger (`calendar_feed_connection_requires_envelope`) | authenticated safe projection only; connection columns service-role only | `20261215141000` | **no** — key provisioning owed before first use; production feeds verified 0 rows 2026-12-16, no legacy reconnection owed (§14.1) |
| Booking-assignment admission | `staff_members.is_active` (default true); assignment-aware offered set + serialized admission core + operator admission + manager options; location-hours owner-only write policies; self-availability unscoped-only policy; `check_location_staff_availability` trigger | per-RPC grants above; trigger internal | `20261215170000` | **no** |

## 16. Migrations — applied vs unapplied (plainly, ordered)

Chain: **199 migrations on main** `3bd66820` (194 at `cb040baf` +
the 4 former PR #55 migrations + `20261215170000`; PRs #64/#66/#67/#68
added none); fresh disposable replay applied **199/199**, ledger
count = repo count. The beta tree holds 180 migrations; the 19 below
are the exact filename diff, recomputed at final main. Applied to
production: everything through `20261204190000`, including the December
tail applied for the beta (`20261203090000`, `20261203210000`,
`20261204090000` waitlist column discipline, `20261204100000`
staff-time-off boundaries, `20261204110000` followup-task boundaries,
`20261204120000` link suppressions, `20261204125000`/`20261204130000`
sweep boundaries, `20261204140000` session revocation, `20261204150000`
invite-token fix, `20261204160000` account security, `20261204170000`
session-booking ownership locks, `20261204180000` followup summary,
`20261204190000` actor-kind union). Read-only production verification
2026-12-16 confirmed there is **no QUE migration ledger in
production** to diff against — the filename diff against the beta
tree is the apply set, and the ledger-baseline decision (§14.1)
governs how it is recorded at apply.

**Not applied to production — 19 migrations on main, filename order
(no duplicates, no ordering hazard found):**

| Order | Migration | State | Content |
|---|---|---|---|
| 1 | `20261207140000_admin_revoke_user_sessions` | main, unapplied | per-user admin session revoke |
| 2 | `20261208100000_operator_booking_admission` | main, unapplied | operator admission |
| 3 | `20261208110000_scoped_manager_membership` | main, unapplied | scoped Manager (+ manager-aware `has_permission`/`is_company_member`) |
| 4 | `20261208120000_manager_booking_schedule` | main, unapplied | manager schedule |
| 5 | `20261208130000_manager_directory` | main, unapplied | manager directory |
| 6 | `20261208140000_manager_customers_availability` | main, unapplied | manager customers/availability |
| 7 | `20261208150000_manager_operator_admission` | main, unapplied | manager operator admission |
| 8 | `20261212090000_notification_provider_secrets` | main, unapplied | provider secrets table (service-role only) |
| 9 | `20261212153000_manager_booking_filters` | main, unapplied | manager booking filters |
| 10 | `20261212160000_pr48_manager_scope_hardening` | main, unapplied | manager scope hardening |
| 11 | `20261212161000_pr48_operator_booking_decisions` | main, unapplied | operator decisions A/A/A |
| 12 | `20261214120000_manager_booking_lifecycle` | main, unapplied | Manager lifecycle + Staff assignment/delegated grants (§4) |
| 13 | `20261214121000_core_data_api_security` | main, unapplied | `rate_limits` revocation + pre-request hook install |
| 14 | `20261215120000_location_scoped_scheduling` | main, unapplied | location evaluator/admission (§11) |
| 15 | `20261215130000_team_staff_invitation_issuance` | main, unapplied | `issue_team_invitation` (§10) |
| 16 | `20261215140000_core_public_catalog_grants` | main, unapplied | F4.1 anon catalog write-grant revocation |
| 17 | `20261215141000_calendar_feed_connection_envelopes` | main, unapplied | F4.2 encrypted calendar credentials |
| 18 | `20261215160000_manual_recovery_offer` | main, unapplied | manual recovery commands (§7) |
| 19 | `20261215170000_booking_assignment_admission` | main, unapplied | assignment admission, `staff_members.is_active`, active-only options (§3/§5/§6/§15) |

Code on main that calls these RPCs/tables fails closed or reports
unavailable against the production database until the owner-approved
apply + deploy — frontend must not assume them live. PRs
#64/#66/#67/#68 carry no migration. PR #63's
`20261216100000_postgrest_super_admin_assurance` is **not** in this
chain (unmerged, Codex-owned, §14.16); if it merges before the
production window it applies 20th, after `20261215170000`, and the
checklist's PostgREST hook verification (hook setting + gateway AAL1
denial / AAL2 pass) becomes part of post-apply acceptance.

## 17. API endpoints (`src/routes/api/**`) — Core-relevant subset

37 route files. Core-relevant: `public/healthz` (health),
`public/cron/confirm-release` (POST, `NOTIFICATIONS_CRON_SECRET` bearer,
timing-safe compare, 503 unconfigured / 401 wrong secret — the §7 sweep
driver), `public/cron/workflows` (same secret pattern),
`public/webhook/stripe` (exists; Stripe parked, checkout fails closed),
`public/metrics` (token-gated). `public/cron/reminders` is retired — the
confirm-release sweep dispatches due reminders; do not resurrect it.
**`api/v1/*` (10 files) is retired in code:** every handler returns
`retiredDeveloperPlatformResponse()` — HTTP 410, code
`DEVELOPER_PLATFORM_RETIRED`, `x-que-capability-state: retired`
(`src/lib/developer-platform-retirement.ts`). Do not build frontend
against v1. All other `public/*` routes (embed, CMS sitemap/RSS/robots,
newsletter, marketing lead, OAuth callbacks, SCIM, og, domain-verify
crons) are non-Core.

## 18. Corrections to the Nov 30 matrix (verified, not smoothed over)

1. **Live-catalog table retired.** Staging (Kong 8011) was torn down
   2026-12-05; "both catalogs agree" is no longer a checkable or useful
   claim. Replaced by §16 applied/unapplied state.
2. **`listMyBookings` contract changed.** Was `{limit}` ordered
   `scheduled_at DESC`, "no pagination beyond limit". Now keyset-paginated
   ASC with day/status/service/professional/location filters and
   `BookingQueuePage` envelope (§1) — the old shape silently dropped
   soonest bookings past 100 rows.
3. **`myCompanyId` convention corrected.** Nov 30 called it owner-gated
   uniformly. In `bookings.functions.ts` it is `resolveCallerCompanyId`
   (owner OR non-manager member); owner-only only in
   services/staff/business-hours/company-holidays (§13 conventions).
4. **D7 scope corrected.** Nov 30 convention text keyed masking to
   primary `staff_id`; the contract is primary OR `assigned_staff_ids`,
   with an explicit fail-closed `none` scope.
5. **Counts corrected.** 96 `*.functions.ts` files → 103 files / 429
   server functions; Core scope now enumerated (34 files / 134 functions,
   every one rowed — Nov 30 rowed a subset even of its own files).
   API routes 41 → 37 files.
6. **API v1 upgraded from unverified to code-verified retired** (410 in
   every handler, §17). Nov 30 residual unknown #2 is closed.
7. **Customer read path changed.** Verified-email fallback reads are
   gone: `listMyCustomerBookings` is account-FK only with suppression
   filtering; unbind writes a tombstone; bind needs explicit `relink` to
   undo an unlink (§8).
8. **Session enforcement added.** `requireActiveSession` + PostgREST
   pre-request hook postdate Nov 30; revoked-session JWT replay now 403s
   (§13 conventions). Nov 30 rows' bare "(GET, auth)" understates the
   chain.
9. **Blocklist path fixed (PR #56).** Nov 30 predates the defect/fix:
   `checkBlocklist` now runs `is_email_blocklisted` on the service-role
   client; the anon-client path fail-closed every email booking on a
   fresh chain. Grant unchanged (service-role only) by design.
10. **Notifications contract replaced.** Legacy templates/log/secrets
    endpoints are inert or 410; the live contract is the §12 router
    (channels OFF by default, suppressed recording, presence-only status,
    no `delivered` state). Any Nov 30-era implication of working
    template/log surfaces is withdrawn.
11. **Waitlist hardened at the API layer.** Six-field projection stands;
    `20261204090000` additionally revokes member-JWT column access to
    `notify_token`/email/phone. `listWaitlist`'s validator is an identity
    cast — RLS is the boundary, now stated in the row.
12. **Reporting extended, honesty bound kept.** `getOwnerBookingReport`
    is new; revenue remains unreported (no settlement source), never
    zero-filled.
13. **Staff availability provisioning: Nov 30 claim re-verified, still
    true.** No automatic provisioning on staff creation.
14. **Stale code comment named.** `resolveBookingOperationsCompanyId`'s
    comment claims no manager role exists; one does — behavior (owner-only
    operations/recovery) is verified and deliberate, comment is stale.
15. **One session-guard gap named.** `changeCustomerBooking` is the only
    Core authenticated function without `requireActiveSession` (§8).
    Whether deliberate is not recorded in code; flagged for the auth
    remainder work (§14.3), not silently normalized here.
16. **Manager/operator/router surfaces are new sections** (§5, §6, §12),
    not extensions of Nov 30 rows; production does not have them yet
    (§16) — the Nov 30 matrix's implicit "on main = live" reading no
    longer holds anywhere in this document.

17. **In-flight items landed (PRs #59/#60/#61).** §14.1–14.3 at
    `f43869c6` (manual recovery, location scheduling, auth remainder)
    are merged on main `cb040baf`; the matrix now contracts them in
    §7/§11/auth conventions. Production still lacks them (§16).
18. **`changeCustomerBooking` session gap closed** (PR #60) —
    supersedes §18.15's exception; no Core authenticated function is
    without `requireActiveSession` now.
19. **AAL2 is real on super-admin surfaces** (PR #60) — §14.3's "no
    surface requires it" is withdrawn; legacy authenticator retired in
    code, tables retained. GoTrue protections are repo-stated, not
    production-applied.
20. **Counts updated.** 103→105 files, Core 34→36 files / 134→143
    functions on main; chain 191→194 migrations (198 candidate).
21. **PR #55 candidate documented, not merged** *(superseded by 22)*.
    Manager lifecycle, Staff narrowing, F4.1/F4.2, rate-limit revocation
    were candidate contracts at `deac3a96` (gate 15/15) at the
    2026-12-15 refresh, explicitly not main/production then.
22. **PR #55 merged; candidate state retired (2026-12-16).** Manager
    lifecycle (`mutateManagerBooking`,
    `getManagerRescheduleOfferedSlots`), Staff narrowing, F4.1, F4.2 and
    the `rate_limits`/pre-request migration are on main `70f48382`
    (PR #62 merged after); every candidate marker in §4/§5/§13/§15/§16
    is withdrawn. They remain absent from production (§16).
23. **Assignment admission landed (`20261215170000`).** `staffId` is
    nullable (round-robin any-available) and `expectedStaffIds` guards
    collective admission in public + operator booking;
    `getScopedRoundRobinSlots` is a new Core function (146 total);
    `staff_members.is_active` gates options/admission; self-availability
    is unscoped-only. The §3/§14 "no public location picker" claim is
    withdrawn — the picker exists; location-hours settings UI exists.
24. **Counts updated.** Chain 194 → 199 migrations (19 ahead of
    production beta; no production ledger, §14.1); Core 143 → 146 functions.
    §18.20's candidate count (198) is historical.
25. **Acceptance + findings recorded, not smoothed** *(findings since
    closed, see 26)*. Independent acceptance PASS on `70f48382`
    (intro); at that point `test:qa:sweep` stale harness counted
    failed, `/admin/permissions` confirmed unreachable, invitation
    replay not run, PR #64 open/unmerged (§14).
26. **Final closeout state (2026-12-16, main `3bd66820`).** PR #66
    invitation replay 13/13, PR #64 SQL signatures + semver audit fix,
    PR #67 qa:sweep 21/21, PR #68 `/admin/permissions` reachable —
    §14.2-14.5 closures. Production unchanged (beta `3dc3dd64`,
    NO-GO); read-only verification: no production ledger, 19
    unapplied by filename diff, F4.1 drift live, 0 calendar feeds,
    0 MFA rows. PR #63 (Codex, DB-layer AAL2,
    `20261216100000`) is the one named remaining dependency, not on
    main (§14.16).

## 19. Residual unknowns (named, not smoothed over)

1. **Return-shape exhaustiveness** for `getTodaySchedule`,
   `getOwnerDecisionDeck`, `getStaffFlowView`, `getStaffTodaySchedule`,
   `getBookingHistory`, workspace-pulse and persona reads: documented at
   the level verified (inputs, gates, tables, projections named).
   Fields not named in §1–§2 are uncontracted; pin them with a zod
   response schema (the §5 manager pattern) before depending on them.
2. **Production state verified read-only 2026-12-16; deploy-time
   state still governs.** No QUE migration ledger exists in
   production; F4.1 drift, 0 calendar feeds, and 0 MFA rows were
   confirmed live (intro, §14.1, §16). Re-pin the target SHA and
   re-diff migrations at deploy time; if main or production has moved,
   this snapshot does not govern.
3. **Live provider sends unproven** for every notification channel
   (§12, §14.11); router behavior is unit/disposable-proven only, and
   channels ship OFF until credentials + explicit enabling + one live
   send per channel.
4. **Calendar-feed encryption key placement** (F4.2, on main) is an
   operator step before first feed use; no key value is recorded
   here. Production feeds verified 0 rows, so no legacy reconnection
   is owed; until apply, production remains on the pre-F4.2 schema.
5. **Open dispositions:** PR #63 merge + gate (Codex, §14.16);
   production owner inputs + release approval (§14.1); PR #46
   Core-MVP-scope docs merge (owner review — refreshed against this
   main, deliberately not merged by the closeout). The §14.2-14.5
   closeout findings are closed on main.


## 20. Platform Control Plane (2026-12-19, branch `muse/platform-control-plane`)

- **Surface:** `/root?tab=` 15 modules (Overview, Tenants, Users &
  Teams, Plans & Entitlements, Subscriptions & Billing, Promotions &
  Coupons, Finance & Reconciliation, Testimonials, Activity & Audit,
  Security & Access, Support & Customers, Observability & Incidents,
  Infrastructure & Health, Backups & DR, Platform Settings); nav
  registry `src/components/admin/root-nav.ts`, legacy aliases
  matrix→plans, commission/payouts→finance, audit→activity.
- **Boundary (every function):** `requireSupabaseAuth` +
  `requireActiveSession` + `requireAal2` middleware, then
  `assertSuperAdmin` (DB `super_admin` role AND code allowlist,
  `src/lib/control-plane/super-admin.server.ts`). `checkIsAdmin` is
  the only AAL1-reachable probe (step-up direction). AAL2 ingress
  pins: 128 (`tests/unit/auth-ingress-completion.test.ts`).
- **Server modules:** `control-overview/tenants/users/plans/
  subscriptions/promotions/finance/activity/security/support/
  operations.functions.ts`; shared contracts in
  `src/lib/control-plane/{pagination,wave3-shared,wave4-shared}.ts`.
  Lists are server-paginated (`pageInputSchema`, pageSize ≤ 100).
  Id inputs use `idSchema` (Postgres uuid shape; zod `.uuid()`
  rejects stored seeded ids). Business errors throw `Error`, never
  `Response` — `useServerFn` resolves a thrown Response as success
  (Wave 5 defect; source-pinned in foundations test). Auth boundary
  still throws Response 403.
- **Mutations:** reason-required, audited fail-closed
  (`recordAdminAudit`); atomic RPCs for tenant suspension/plan,
  subscription status, entitlement override/onboarding, promotion
  redemption (idempotency-key replay, per-tenant + global limits),
  ledger recording (immutable; corrections are reversals;
  reconciliation state is the only mutable field). Plan pricing
  changes create `plan_versions`; existing subscriptions keep
  `price_cents_snapshot` (grandfathering).
- **Migrations:** `20261219010000`–`20261219080000` authored, NOT
  applied to production (repo chain 214; production `12078d38`).
  Apply order, ledger set-equality rule, verification queries and
  rollback note: `docs/handoffs/control-plane-recon.md` final-state
  section. Panels degrade to honest `unavailable` pre-migration.
- **Unavailable by design:** provider revenue/MRR/invoices/disputes
  (Stripe parked), host metrics/API latency in-console, admin email
  change, super-admin assignment UI, impersonation. Merchant
  conversation operators: AAL2 super admin OR owner/member of the
  session's company (`authorizeConversationOperator`).
- **Verification:** Wave 5 disposable walk + screenshots in
  `docs/evidence/control-plane-wave5/`; unit 4241 passed, lint
  0 errors, tsc 0 added in changed files, hardening 65/65.
