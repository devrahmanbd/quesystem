# CI test coverage inventory

What runs in the release gate (`.github/workflows/release-gate.yml`),
what does not, and why. `scripts/ci/check-e2e-coverage.mjs` enforces
the e2e part of this inventory in CI: every `tests/e2e/*.spec.ts`
must be in the gated `chromium` project, the Phase 01 acceptance
project, or listed below with a reason. Adding a spec without wiring
it or documenting it fails static-quality. No silent skips.

## Wired (2026-12-19 audit fix round)

| Suite | Where it runs |
|---|---|
| Unit tests (`tests/unit`, package `test` script) | static-quality (5 hardening suites in dedicated jobs) |
| All SQL security proofs (`tests/security/*.local.sql`, 45 files) | `availability_authority_sql` job via `scripts/run-core-merge-disposable.sh` — disposable DB, full migration chain, exit non-zero on any failure |
| 6 race/concurrency harnesses (`tests/security/*.local.py`) | same job, same disposable DB |
| `postgrest-super-admin-assurance.local.mjs`, `core-recovery-browser.local.mjs` (sweep + manual) | `e2e-gated` job against the disposable QUE stack |
| Gated Playwright suite (`--project=chromium`) | `e2e-gated` job |
| Phase 01 acceptance (6 specs: operator-booking-lifecycle, staff-self-service, customer-booking-lifecycle, recovery-waitlist, team-access, owner-availability) | `phase01-acceptance` job (`bun run test:e2e:phase01`); runner rejects any skip |

SQL proofs wired in this round that previously had no runner:
booking-assignment-admission, calendar-feed-connection,
core-public-catalog-grants, customer-account-booking,
manager-booking-lifecycle, operator-booking-admission,
postgrest-super-admin-assurance, pr48-operator-decisions,
scoped-manager-membership, staff-booking-authorization,
account-security-transactions (with its fixtures include).
`account-security-fixtures.local.sql` is a fixture include, not a
standalone proof; it runs inside account-security-transactions and
the account-security concurrency harness.

## Documented, not wired — SQL proofs with dedicated runners

- `tests/security/db-security-hardening.local.sql` — runs via
  `scripts/run-db-security-hardening-disposable.sh` (own disposable
  container/database), not the core-merge disposable gate.
- `tests/security/eligible-waitlist-matches.local.sql` — runs via
  `scripts/run-eligible-waitlist-disposable.sh` (own disposable
  container/database), not the core-merge disposable gate.

Both were proven in their audit/dashboard rounds; wiring them into
the release gate job is follow-up, documented here so the inventory
check stays honest rather than silently skipping them.

## Documented, not wired — e2e specs

### Visual-fixture project (10) — cannot run against a served build

booking-cancellation-fixture, content-workspace-fixture,
dashboard-populated-visual, governed-booking-embed-fixture,
governed-communication-intents-fixture, governed-developer-keys-fixture,
governed-dr-health-fixture, governed-page-publishing-fixture,
recovery-workspace-fixture, workspace-sidebar-fixture.

These exercise the DEV-only local visual fixture
(`src/lib/local-visual-dashboard-fixture.ts`), which compiles to
inert in every served build, and the Vite dev server that could host
it is blocked by the known dev-mode import-protection defect
(public-tenant.server.ts client-bundle poisoning, 2026-11-18; see
playwright.config.ts header). Wiring them into CI today would
produce skips or false failures, not coverage. Unblocker: fix the
dev-mode defect, then add a dev-server CI job for
`--project=visual-fixture`.

### Standalone-env remainder (4) — need provisioned run tenants

- booking-queue-pagination — needs `QUE_E2E_QUEUE_VERIFY=1` with a
  provisioned run tenant holding a full booking queue. The Phase 01
  runner provisions a tenant but not a queue of that shape.
- customer-account-actions — needs a disposable linked pending
  booking with offered times plus `CUSTOMER_ACTIONS_TEST_*` env.
- onboarding-resume — needs a fresh disposable account and unique
  workspace slug per run (`QUE_E2E_*` env); no provisioner exists.
- service-catalogue — needs `QUE_E2E_MUTABLE_SERVICE_CATALOGUE=1`
  against a catalogue it may mutate; the gated suite shares the
  seeded tenants, so mutating them mid-suite would corrupt other
  specs. Needs its own tenant or its own job.

Unblocker for all four: extend the Phase 01-style provisioner
(scripts/qa/phase01) to create these fixtures on an isolated tenant
and pass the env through; then move them to a gated project.

### Editor-fixtures project (5) — need content-editor fixture accounts

content-cross-tenant-denial, content-editor-denial,
content-pages-journey, content-posts-journey,
seo-post-publishing-journey.

Every test signs in through `FIXTURE_EDITOR_*` / `FIXTURE_OWNER_*`
accounts that CI does not configure; the disposable seed
(tests/scripts/seed-ci.ts) creates owner/staff/customer personas but
no content-editor membership. The SQL-level equivalents run in the
disposable gate (phase-b content proofs via their manual runners —
see below). Unblocker: seed an editor persona in seed-ci.ts, export
the FIXTURE_* env in the e2e-gated job, move the project into the
gate. Note content-cross-tenant-denial is the browser-level
cross-tenant proof; until then the SQL proof is the gate.

### Opt-in titles inside gated files

contact-submission (staging REST read-back), staff-self-service
(env-gated staff fixtures — the Phase 01 job runs this file's
required titles), tenant-themes / visual (unseeded tenant baselines),
cross-tenant-booking (tenant-A-books-on-B). Scoped by title in
playwright.config.ts; the gated report gate requires skipped===0
inside the gated scope, so these are excluded explicitly, not
silently.

## Documented, not wired — other suites

- `tests/integration/*` — no runner; api-v1 specs mostly skip without
  a full-access key, redis spec has a manual script
  (scripts/run-redis-rate-limit-it.sh). Wire when API v1 is a shipped
  surface.
- `tests/load/*.k6.js` — no k6 in CI; headers claiming CI/staging
  runs are stale. Load testing is a deliberate, separate exercise.
- `tests/perf/measured-gates.spec.ts` — measures the Cloudflare-preset
  build; CI builds the Node preset. Manual after a Cloudflare build.
- Manual disposable runners `scripts/run-p1..p10-*-local.sh` and
  `run-*-disposable.sh` — these re-run individual proofs against a
  developer's local Supabase container; the same proofs run in the
  disposable CI gate above, so they are local conveniences, not the
  gate. (The governed-*/phase-b/phase-c/admin-logout/
  booking-cancellation/booking-operations/d1/fault-precedence/
  location-scoped/manual-recovery/payments-owner-guards proofs were
  manual-only until 2026-12-19 and are now in the gate.)
- `tests/scripts/*` evidence/seed helpers — seed-ci.ts runs in the
  disposable provisioning; the rest are manual evidence tooling.

## Known-failing SQL proofs (baseline, 2026-12-19)

16 of the 45 proofs fail against the current migration chain. They
run on every gate run; the gate passes only while the failing set
exactly equals `KNOWN_FAILING_PROOFS` in
`scripts/run-core-merge-disposable.sh` (a fix or a new failure both
fail the gate until the baseline is deliberately updated). These are
one-off evidence proofs written against older schema/grant states —
wiring them exposed the rot. Several errors look like real findings
and must be verified against production grants before trusting
either the proof or the schema:

- phase-b-content-rls — `ANON LEAK: form submissions readable`
- phase-c-posts-taxonomies — `TAMPER LEAK: post revision updated`
- phase-c-redirects-menus-settings — `nav_menu_items readable without role context`
- core-public-catalog-grants — authenticated SELECT missing on companies
- pr48-operator-decisions — permission denied for table bookings (authenticated)
- payments-owner-guards — H-2: subscriptions member read dropped
- booking-operations-rls — delegated owner cannot see expected tenant A summary
- actor-deletion-set-null — FK violation on company_member_role_history
- admin-logout — more than one row returned by subquery
- scoped-manager-membership — staff placement columns are owner-controlled
- governed-booking-embed-authority — column reference "id" is ambiguous
- governed-page-publishing-authority — save_page_draft_for_editor not unique
- phase-c-search-integrity — column reference "publication_id" is ambiguous
- governed-developer-keys-authority, governed-dr-health-authority,
  phase-b-content-roles — super_admin whitelist rejects fixture emails

Owner action: DB-security review of the three leak-shaped failures
against production, then fix proofs or schema and shrink the
baseline. Until then this list is the honest state — not coverage.
