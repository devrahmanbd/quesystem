# Phase 01 disposable acceptance runner — tester runbook

One command proves the Phase 01 dashboard's critical browser workflows
against a **disposable, loopback-only** Supabase + app stack built from
this checkout, with database-backed outcomes and zero silent skips:

```bash
bun run test:e2e:phase01
```

Staging was removed 2026-12-05. The runner no longer reads
`/etc/que-staging.env`, the staging Kong, or the `que-staging` project,
and it never falls back to staging or production configuration. It
stands up the repository's disposable environment itself (the same
shape as the release gate's `.github/actions/disposable-que`):

1. `supabase start` (CLI pinned to the gate's version, downloaded to
   the stack directory when not on PATH) applying the repository
   migration chain to a throwaway local stack;
2. `tests/scripts/seed-ci.ts` fixture verification;
3. `bun run build:node` with browser Supabase values pointing at the
   loopback proxy origin;
4. the Node app server behind `scripts/ci/que-loopback-proxy.mjs`, so
   the browser reaches app and Supabase on one loopback origin.

The command then provisions a fresh, uniquely tagged fixture run,
executes the six Phase 01 E2E specs serially, verifies the persisted
database state, stops the stack it started, and exits non-zero if
**any** required test is skipped, failed, or not executed. The specs
keep their ad hoc `test.skip` guards for manual runs; this command
rejects skips in its required set by parsing the Playwright results —
assertions are never edited to make the run pass.

## What it runs

| Spec                                           | Actor scenario verified                                                                                                                                                                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/e2e/operator-booking-lifecycle.spec.ts` | Owner confirms a pending booking, marks it completed, marks a confirmed booking no-show; history ledger and Calendar agenda reflect each transition.                                                                                   |
| `tests/e2e/staff-self-service.spec.ts`         | Staff reach their scheduling controls, read their queue in company time (desktop + mobile), see terminal statuses for the owner's bookings with no action buttons, manage their own time off, and confirm an assigned pending booking. |
| `tests/e2e/customer-booking-lifecycle.spec.ts` | A customer with a management-token link confirms, reschedules to a genuinely offered day, and cancels a booking; invalid tokens and cross-tenant token use are refused; status after reload is authoritative.                          |
| `tests/e2e/recovery-waitlist.spec.ts`          | Owner sees the recorded recovery task and the waitlist offer projection (six safe fields, expiry shown, no delivery claims, no token/contact fields); staff are denied those surfaces.                                                 |
| `tests/e2e/team-access.spec.ts`                | Owner creates a staff profile, links a disposable verified account, the account gains portal access, unlink removes it, and the profile is removed.                                                                                    |
| `tests/e2e/owner-availability.spec.ts`         | Owner adds, edits, and removes time off for a disposable staff profile in the company time zone, persisted across reloads.                                                                                                             |

Specs run in the dedicated `phase01` Playwright project (the five
standalone-env specs plus staff-self-service's opt-in titles), so the
complete required set executes while the gated `chromium` project
keeps its designed-skip scoping unchanged.

After the browser pass, the runner verifies the database directly:
lifecycle end statuses, `operation_version` advancing exactly once per
transition, `booking_lifecycle_events` sequences with the correct actor
kinds (`operator` / `customer_token`), token isolation against a
same-tenant control booking, the rescheduled booking occupying an offered
slot on the chosen day, the persisted assignment model
(`staff_id` + `assigned_staff_ids`), tenant scoping of recovery/waitlist
rows, team link/unlink end state, time-off end state, and the foreign
tenant (beam-co) unchanged against its pre-run snapshot.

## Environment

No credentials are passed on the command line or written anywhere
except the stack's own 0600 env file under
`tests/.artifacts/phase01-stack/` (gitignored, removed on stop).

| Variable                         | Required                       | Meaning                                                                                                                                                                                                |
| -------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `QUE_QA_PORT`                    | no (default `3222`)            | Loopback proxy port (app + Supabase origin). Must be free, or held by a kept QA stack.                                                                                                                 |
| `QUE_QA_APP_PORT`                | no (default `QUE_QA_PORT + 1`) | Node app server port behind the proxy.                                                                                                                                                                 |
| `QUE_QA_SUPABASE_PORT`           | no (default `55421`)           | Disposable Supabase API (Kong) port. DB port is +1 (`QUE_QA_DB_PORT` overrides).                                                                                                                       |
| `QUE_QA_ENV_FILE`                | no                             | Env file of an already-running disposable stack (e.g. from `--keep-stack` or `scripts/ci/start-disposable-supabase.sh`). When set, the runner validates and uses that stack and never starts/stops it. |
| `QUE_QA_SUPABASE_URL`            | no                             | Marks an externally supplied disposable stack (with `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `BASE_URL` in the environment — the CI shape).                                            |
| `QUE_SUPABASE_CLI`               | no                             | Path to a Supabase CLI binary. Default: `supabase` on PATH, else the pinned release downloaded into the stack directory.                                                                               |
| `QUE_QA_STACK_DIR`               | no                             | Stack working directory (config, logs, env file, CLI cache).                                                                                                                                           |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | no                             | Chromium override. By default the runner resolves the revision pinned by `playwright-core/browsers.json` from the local Playwright cache.                                                              |

Prerequisites: Docker, Bun, Node, and the Playwright Chromium build
(`bunx playwright install chromium`).

## Fail-closed environment identity

Nothing is written until identity is proven, in this order:

1. `SUPABASE_URL` and the app base URL are loopback
   (`127.0.0.1` / `localhost` / `::1`); the production (8013) and
   retired staging (8011) Kong ports are refused by construction.
2. The service-role key carries the `service_role` role; the project
   id does not name the production or staging project; the key is not
   the production key (env-file mixup guard, when readable).
3. A live probe finds the migration-seeded tenants (`acme-studio`,
   `beam-co`) in the disposable database.
4. The app answers `/api/public/healthz` with `status=ok, db=ok`.

There is no fallback from disposable configuration to staging or
production configuration anywhere in the tooling.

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
- Cleanup: a stack the runner started is stopped after the run
  (app, proxy, `supabase stop --no-backup`), discarding fixture
  history with it; the sanitized result/report are the retained
  record. With `--keep-stack` the stack stays up for follow-up runs
  (phase01 again, Q1, Q2, `--verify-only`) until
  `bun scripts/qa/phase01/run.ts --stop-stack`.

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
- Fixture tenants live only inside the disposable stack; stopping
  the stack discards them. Because every run owns its tenant, runs
  sharing a kept stack never pollute each other's quota path or
  assertions.

## Modes

```bash
# Full acceptance run (fresh generated run ID, stack started + stopped)
bun run test:e2e:phase01

# Full run with an explicit run ID, publishing sanitized evidence
bun run test:e2e:phase01 --run-id accept1 --publish-evidence

# Keep the disposable stack up for Q1/Q2/verify follow-ups
bun run test:e2e:phase01 --keep-stack
bun run test:qa:q1
bun run test:qa:q2
bun scripts/qa/phase01/run.ts --stop-stack

# Plan only — validates stack identity, writes no fixtures
bun scripts/qa/phase01/run.ts --dry-run

# Check an existing run's fixtures (needs its kept/external stack)
bun scripts/qa/phase01/run.ts --verify-only --run-id accept1

# Provision fixtures only (keeps the stack; spec env values stay
# in-process — the CLI prints the manifest path and env var names)
bun scripts/qa/phase01/provision.ts --run-id accept1
```

## Results

Per run, under `tests/.artifacts/phase01/<runId>/`:

- `manifest.json` — fixture IDs and markers (no secrets).
- `result.json` — sanitized machine-readable verdict: commit SHA,
  disposable identity label, per-spec pass/fail/skip counts, database
  readback results, artifact paths.
- `report.md` — the human-readable equivalent.
- `results-<spec>.json` — raw Playwright JSON per spec (kept out of git;
  may contain failure traces).
- `browser-evidence/` — screenshots the specs themselves capture
  (staff self-service, desktop + mobile, masked by the spec).
- Stack logs (`supabase-start.log`, `seed-ci.log`, `build.log`,
  `que-node.log`, `que-proxy.log`) under
  `tests/.artifacts/phase01-stack/`.

With `--publish-evidence`, `result.json`, `report.md`, and the spec
screenshots are also copied to `docs/evidence/qa-phase01/<runId>/` for
review with the branch.

## Phase Q1 — customer account actions (backend qualification)

```bash
bun run test:qa:q1 [--run-id <id>] [--publish-evidence] [--keep-stack]
```

API-level qualification (no browser) of the customer action surfaces
against real disposable Auth + PostgREST, with database readback per
property: (a) ownership via the linked customer identity, (b) tenant
scope, (c) unlink + history privacy, (d) confirm/reschedule/cancel
policy + version checks, (e) `customer_session` audit events,
(f) slot release + the confirm-release sweep's waitlist offer,
(g) PT409 rejection of stale/concurrent actions. The session mutation
RPCs come from migration
`20261203210000_customer_session_booking_actions.sql`, part of the
disposable migration chain. Results land under
`tests/.artifacts/qa-q1/<runId>/`; `--publish-evidence` copies them to
`docs/evidence/qa-phase01/q1-<runId>/`. The harness's sweep step calls
the disposable app's `/api/public/cron/confirm-release`, so Q1 ensures
the full stack (app included) — reusing a kept Phase 01 stack when one
is running, otherwise starting and stopping its own.

## Phase Q2 — locations + permission sweep (backend qualification)

```bash
bun run test:qa:q2 [--run-id <id>] [--publish-evidence] [--keep-stack]
```

Qualifies Location management at its enforcement layer (the server
functions write through the caller's client, so RLS is the boundary):
owner CRUD, member read, staff/customer/cross-tenant write denials,
plus a sweep of the scheduling tables for member-broad policies.
Findings are recorded as owner decisions in the report — the harness
changes no policy. Results under `tests/.artifacts/qa-q2/<runId>/`;
evidence under `docs/evidence/qa-phase01/q2-<runId>/`. Q2 is API-only
and ensures the disposable Supabase stack without building the app.

## Invitation replay harness

```bash
bun run test:qa:invitation-replay
```

Retained proof that invitation acceptance is atomic single-use,
end to end against real GoTrue/Postgres on the disposable stack
(`needApp=false`, started and stopped by the harness): owner issues a
staff invitation (hash-only, ~72h), wrong-token and wrong-email
acceptance are denied without consuming it, the invited staff member
accepts once with singular `company_members` / `user_roles` /
`staff.invitation_accepted` audit readbacks, replay of the same token
by the same and by a different user is denied with no duplicate side
effects, expired and revoked invitations are denied, and two
concurrent accepts of one invitation yield exactly one success.
Sanitized verdicts only; raw tokens never leave the process.

## Security harnesses

`test:qa:security`, `test:qa:unlink`, `test:qa:sweep`, and
`test:qa:concurrency` run against a kept disposable stack: start one
with `bun run test:e2e:phase01 --keep-stack` (or provision only), then
point `QUE_QA_ENV_FILE` at `tests/.artifacts/phase01-stack/stack.env`
— it is picked up automatically when the stack is kept in the default
location. Their identity checks are the same fail-closed loopback
checks; there is no staging target anymore.

## Troubleshooting

- **"Port … is held by pid …"** — another process owns a QA port. The
  runner refuses to disturb it; pick another `QUE_QA_PORT` /
  `QUE_QA_SUPABASE_PORT`.
- **"Run … was already consumed"** — lifecycle specs are one-shot per
  fixture set by design. Re-run the command (it generates a fresh run ID)
  instead of reusing the old one.
- **Chromium not found** — the runner resolves the exact revision from
  `playwright-core/browsers.json`; install the matching browser build
  (`bunx playwright install chromium`) or set
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
- **Supabase CLI download** — when `supabase` is not on PATH the runner
  downloads the pinned release into the stack directory and verifies
  its checksum when the release publishes one. Set `QUE_SUPABASE_CLI`
  to use a local binary instead.
