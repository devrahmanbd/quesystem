# Phase 01 staging acceptance runner — tester runbook

One command proves the Phase 01 dashboard's critical browser workflows
against the **staging** stack, with database-backed outcomes and zero
silent skips:

```bash
bun run test:e2e:phase01
```

The command provisions a fresh, uniquely tagged fixture run, executes the
six existing Phase 01 E2E specs serially, verifies the persisted database
state, and exits non-zero if **any** required test is skipped, failed, or
not executed. The specs keep their ad hoc `test.skip` guards for manual
runs; this command rejects skips in its required set by parsing the
Playwright results — assertions are never edited to make the run pass.

## What it runs

| Spec | Actor scenario verified |
|---|---|
| `tests/e2e/operator-booking-lifecycle.spec.ts` | Owner confirms a pending booking, marks it completed, marks a confirmed booking no-show; history ledger and Calendar agenda reflect each transition. |
| `tests/e2e/staff-self-service.spec.ts` | Staff reach their scheduling controls, read their queue in company time (desktop + mobile), see terminal statuses for the owner's bookings with no action buttons, manage their own time off, and confirm an assigned pending booking. |
| `tests/e2e/customer-booking-lifecycle.spec.ts` | A customer with a management-token link confirms, reschedules to a genuinely offered day, and cancels a booking; invalid tokens and cross-tenant token use are refused; status after reload is authoritative. |
| `tests/e2e/recovery-waitlist-staging.spec.ts` | Owner sees the recorded recovery task and the waitlist offer projection (six safe fields, expiry shown, no delivery claims, no token/contact fields); staff are denied those surfaces. |
| `tests/e2e/team-access-staging.spec.ts` | Owner creates a staff profile, links a disposable verified account, the account gains portal access, unlink removes it, and the profile is removed. |
| `tests/e2e/owner-availability.spec.ts` | Owner adds, edits, and removes time off for a disposable staff profile in the company time zone, persisted across reloads. |

After the browser pass, the runner verifies the database directly:
lifecycle end statuses, `operation_version` advancing exactly once per
transition, `booking_lifecycle_events` sequences with the correct actor
kinds (`operator` / `customer_token`), token isolation against a
same-tenant control booking, the rescheduled booking occupying an offered
slot on the chosen day, the persisted assignment model
(`staff_id` + `assigned_staff_ids`), tenant scoping of recovery/waitlist
rows, team link/unlink end state, time-off end state, and the foreign
tenant (beam-co) unchanged against its pre-run snapshot.

## Required environment

The runner reads the staging stack's protected EnvironmentFile — no
credentials are passed on the command line or written anywhere.

| Variable | Required | Meaning |
|---|---|---|
| `QUE_STAGING_ENV_FILE` | no (default `/etc/que-staging.env`) | Path to the staging EnvironmentFile. It must carry `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID`. |
| `QUE_QA_PORT` | no (default `3222`) | Port for the branch preview the runner manages. Must be free, or held by this worktree's own earlier preview. |
| `QUE_QA_BASE_URL` | no (default `http://127.0.0.1:<QUE_QA_PORT>`) | Base URL of the QA preview. |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | no | Chromium override. By default the runner resolves the revision pinned by `playwright-core/browsers.json` from the local Playwright cache. |

## Fail-closed environment identity

Nothing is written until identity is proven, in this order:

1. The env file exists and carries the required keys.
2. `SUPABASE_URL` resolves to the staging target only: server-local Kong
   `127.0.0.1:8011` or `staging-supabase.qubickle.com`. Production hosts
   and the production stack's port are refused by construction.
3. The service-role key carries the `service_role` role; the project id
   is the staging project name `que-staging`; the staging key must not be
   the production key (env-file mixup guard).
4. A live probe finds the seeded staging tenants (`acme-studio`,
   `beam-co`) and a company population production does not have.

There is no fallback from staging configuration to production
configuration anywhere in the tooling.

## Fixture lifecycle

- Every run has a unique run ID; every created record is tagged with it
  (booking/customer names, waitlist marker, task title, staff profile,
  disposable account email, booking `notes`).
- Only valid starting states are seeded. All tested mutations are
  executed by the application; the provisioner never writes lifecycle
  events or audit history.
- The customer reschedule day is chosen by calling the product's own
  `reschedule_offered_slots_by_management_token` RPC — never by assuming
  availability.
- Staff assignment exercises the complete model: primary `staff_id` plus
  `assigned_staff_ids` containing both staff members.
- The manifest (`tests/.artifacts/phase01/<runId>/manifest.json`) carries
  IDs and markers only. The management token and the disposable account
  password exist only in the runner process memory and the Playwright
  child's environment — never in files or logs.
- Provisioning is idempotent per run ID. Re-provisioning an unconsumed
  run returns the same fixtures (the disposable account is recreated so
  its password is current). A run whose bookings already transitioned is
  reported as consumed — use a fresh run ID for a new acceptance pass.
- Cleanup: governed and append-only records are never deleted and RLS,
  triggers, and constraints are never bypassed. Fixture history is
  retained on staging, isolated by its run tag (the same retention model
  as the earlier PMC fixture rounds). The disposable auth account of a
  re-provisioned run is the one exception: it is deleted and recreated by
  the GoTrue admin API, the authorized path for an account this tooling
  owns.

## Fixture tenants (isolated per run)

Every run provisions its own fixture tenant — runs never seed into a
shared tenant. (History: the provisioner and harnesses used to seed
into the seeded acme-studio tenant, Free plan at 50 bookings/month,
until accumulated fixture history tripped the plan cap and produced
P0001 plan-limit failures unrelated to the behavior under test.)

- `scripts/qa/phase01/tenant.ts` (`ensureIsolatedTenant`) is the one
  scaffolding: idempotent per slug, it creates or reuses the tenant's
  auth users (owner/staff/staff B/customer), profiles, user_roles,
  company_members, an active subscription, a service, staff members
  A/B, staff A availability (Mon-Fri 09:00-17:00), and a linked
  customer account.
- The subscription uses the existing **Premium** plan (5,000
  bookings/month) so fixture volume never approaches a plan limit.
  This is fixture setup only — quota enforcement code is untouched.
- Slug scheme: `qa01-<runId>` for the acceptance provisioner;
  `qa01-q1-<runId>`, `qa01-q2-<runId>`, `qa01-sec-<runId>`,
  `qa01-unlink-<runId>` for the Q1/Q2/security harnesses;
  `ws2-<runId>` for the concurrency harness (already isolated).
- The acceptance provisioner additionally seeds **150 bulk future
  bookings** into the run tenant (realistic queue volume above the
  booking queue's 100-record page size), so the standard run also
  exercises the paginated owner booking queue end to end.
- The specs reach the run tenant through `TENANT_A`:
  `tests/e2e/fixtures/tenants.ts` honors the `QUE_E2E_TENANT_A_*`
  overrides the provisioner emits in the spec env; without them (ad
  hoc spec runs) the seeded acme-studio personas remain the default.
- The seeded beam-co tenant keeps one role: the foreign tenant for
  cross-tenant negative tests and the unchanged-snapshot check.
- `sweep-probes` deliberately stays on the seeded tenant: its
  company_secrets / company_ai_settings / subscription probes are
  singleton-reuse probes against rows that may already exist, and it
  creates no bookings, so the accumulation failure mode does not
  apply to it.
- Fixture tenants are retained on staging (append-only history is
  never deleted), each bounded and tagged by its run ID; because
  every run owns its tenant, retention no longer pollutes any other
  run's quota path or assertions.

## Modes

```bash
# Full acceptance run (fresh generated run ID)
bun run test:e2e:phase01

# Full run with an explicit run ID, publishing sanitized evidence
bun run test:e2e:phase01 --run-id accept1 --publish-evidence

# Plan only — validates identity, writes nothing
bun scripts/qa/phase01/run.ts --dry-run

# Check an existing run's fixtures without creating anything
bun scripts/qa/phase01/run.ts --verify-only --run-id accept1

# Provision fixtures only (spec env values stay in-process; the CLI
# prints the manifest path and the env var names it would provide)
bun scripts/qa/phase01/provision.ts --run-id accept1
```

## Results

Per run, under `tests/.artifacts/phase01/<runId>/`:

- `manifest.json` — fixture IDs and markers (no secrets).
- `result.json` — sanitized machine-readable verdict: commit SHA,
  staging identity label, per-spec pass/fail/skip counts, database
  readback results, artifact paths.
- `report.md` — the human-readable equivalent.
- `results-<spec>.json` — raw Playwright JSON per spec (kept out of git;
  may contain failure traces).
- `browser-evidence/` — screenshots the specs themselves capture
  (staff self-service, desktop + mobile, masked by the spec).
- `build.log`, `preview.log` — branch build and preview server logs.

With `--publish-evidence`, `result.json`, `report.md`, and the spec
screenshots are also copied to `docs/evidence/qa-phase01/<runId>/` for
review with the branch.

## Phase Q1 — customer account actions (backend qualification)

```bash
bun run test:qa:q1 [--run-id <id>] [--publish-evidence]
```

API-level qualification (no browser) of the customer action surfaces
against real staging Auth + PostgREST, with database readback per
property: (a) ownership via the linked customer identity, (b) tenant
scope, (c) unlink + history privacy, (d) confirm/reschedule/cancel
policy + version checks, (e) `customer_session` audit events,
(f) slot release + the confirm-release sweep's waitlist offer,
(g) PT409 rejection of stale/concurrent actions. The session mutation
RPCs come from migration
`20261203210000_customer_session_booking_actions.sql` (staging-applied;
production-pending). Results land under `tests/.artifacts/qa-q1/<runId>/`;
`--publish-evidence` copies them to `docs/evidence/qa-phase01/q1-<runId>/`.
The harness's sweep step calls this branch preview's
`/api/public/cron/confirm-release`, so the QA preview must be running
(the acceptance runner leaves it up; `QUE_QA_PORT` applies as above).

## Phase Q2 — locations + permission sweep (backend qualification)

```bash
bun run test:qa:q2 [--run-id <id>] [--publish-evidence]
```

Qualifies Location management at its enforcement layer (the server
functions write through the caller's client, so RLS is the boundary):
owner CRUD, member read, staff/customer/cross-tenant write denials,
plus a sweep of the scheduling tables for member-broad policies.
Findings are recorded as owner decisions in the report — the harness
changes no policy. Results under `tests/.artifacts/qa-q2/<runId>/`;
evidence under `docs/evidence/qa-phase01/q2-<runId>/`.

## Troubleshooting

- **"Port … is held by pid … not this worktree's preview"** — another
  process owns the QA port. The runner refuses to disturb it; pick
  another `QUE_QA_PORT`.
- **"Run … was already consumed"** — lifecycle specs are one-shot per
  fixture set by design. Re-run the command (it generates a fresh run ID)
  instead of reusing the old one.
- **Sign-in stalls under host load** — the shared staging host has known
  high-load windows in which browser sign-in intermittently stalls
  client-side while every server path stays fast (documented in
  `docs/handoffs/muse-frontend.md`). The runner uses zero retries on
  purpose: a stall fails the run honestly rather than masking it. Re-run
  in a healthier window.
- **Chromium not found** — the runner resolves the exact revision from
  `playwright-core/browsers.json`; install the matching browser build or
  set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
