# QUE — Compliance Evidence Pack (17.3)

Repo: `devrahmanbd/quesystem`. Branch:
`phase/17-3-reproducible-release-evidence`. This pack is the §8
evidence index for the 17.3 reproducible-verification work. It
records what was executed, what passed, what failed, and what is
blocked. The overall launch-gate verdict is FAIL, honestly: 11
gates fail on real findings and 6 are blocked on named blockers.
Nothing in this pack claims production verification. All staging
evidence is staging evidence.

## Commit

Evidence commit: `e7b3487f17104ee5cd5de00459beb15000b014e9`
(branch `phase/17-3-reproducible-release-evidence`). Every
numbered result below was gathered against this commit's tree,
except where a section names a different commit. This pack file
is committed as a docs-only addition on top of the evidence
commit; the §9 deployment deploys the pack commit and re-verifies
the staging surface against it (see Staging verification).

Evidence gathered 2026-11-18 (UTC). Per-evidence log timestamps
are in the Artifacts section.

## Environment

- OS: Ubuntu 24.04.5 LTS, Linux 6.8.0-139-generic x86_64.
- Node v22.23.3; Bun 1.4.3.
- Host psql/pg_dump 16.15 (pg_dump 16 cannot dump pg17 servers;
  pg17 dumps/restores run through container shims).
- Docker 29.9.2; Postgres 17.6.1.136 (`supabase/postgres` image)
  for the staging stack and all disposable databases.
- Java: Temurin JRE 21.0.13; TLC 2.19 (`tla2tools.jar` v1.7.4).
- gitleaks 8.30.1 (installed server-side, checksum-verified, no
  allowlist file).
- Playwright 1.63.0 with the Playwright-managed chromium-1243.
- Staging: `staging.qubickle.com` (app :3110) +
  `staging-supabase.qubickle.com` (Kong 8011), synthetic seeds
  only (2 companies, 6 users, 1 booking).

## Install

`bun install --frozen-lockfile` against `bun.lock`: exit 0, in a
fresh `git archive` tree (§2) and as a checkout refresh (§4,
framer-motion@13.5.0 installed; the checkout is CI-equivalent).
The pnpm lockfile (Sep 10) is stale: a frozen pnpm install fails
against current `package.json`. pnpm is Docker-only; its refresh
is TODO 0.12, not done here.

## Unit tests

`bun run test` (`vitest run tests/unit`): **2,793 passed /
9 skipped / 0 failed**; 204 files passed / 4 skipped of 208.
Log: `/tmp/verify-173-s4.log`. A bare `vitest run` is not the
canonical suite: it sweeps vendored trees and e2e specs (22,347
tests, hundreds of pre-existing environment failures) and was
not used as evidence.

## TypeScript

`bash scripts/check-tsc-baseline.sh`: exit 0 — baseline 296
error sites = current 296; 0 added / 0 removed. The check runs
the real compiler and preserves full diagnostics
(`tests/.artifacts/tsc-diagnostics.log`). The baseline is a
pragmatic gate, not a clean bill: 296 pre-existing error sites
remain, so SYSTEM.md §8 ("Zero TypeScript Errors") is NOT met.
Log: `/tmp/tsc-173-s4.log`.

## Lint

`bunx eslint .`: **exit 2 — ESLint crashes before linting
anything** (`Cannot find package 'prettier-plugin-svelte'`,
reached via the vendored `skills/ruflo` SvelteKit tree's
Prettier config). No lint result exists for this commit. The
failure is fail-closed and visible in CI; the fix (scope eslint
away from `skills/`, install the plugin, or remove the vendored
tree) is an owner decision. Log: `/tmp/eslint-173-s8.log`.

## Production build

Scratch-tree Vite production build at the evidence commit,
using the staging build recipe (`PROD_HOST_FILES=0 npx vite
build`, staging `VITE_*` values, the checkout's fresh
`node_modules` symlinked in): **exit 0** — client built in
13.12s, SSR built in 2.62s; `.output/server` + `.output/public`
produced. The build never ran in the repo tree (the production
service serves the tree's `.output/`). Log:
`/tmp/build-173-s8.log`.

Note: the multi-step `bun run build:production` script (which
runs `patch_chunks.py`) was not executed as evidence; the proof
above is the Vite production build with the staging recipe.

## Formal specification

`bash specs/booking-admission/check.sh` with the toolchain
(JAVA + TLA2TOOLS_JAR): **exit 0**. The BookingAdmission model
is clean (deadlock-free, NoDoubleBooking holds; 578 states
generated / 530 distinct in the trial run) and the naive no-lock
model violates NoDoubleBooking — the negative control holds.
Without the toolchain: exit 2 (skip signal; a required formal
gate records skipped and blocks the verdict). Logs:
`/tmp/matrix-173-formal.log`, `/tmp/matrix-173-formal-notool.log`.
The spec proves the protocol design; the SQL bodies (TODO 1.1)
and live probes (TODO 1.2) prove the deployed code.

## Property-based tests

Seeded, deterministic, zero-dependency harness
(`tests/unit/property-harness.ts`; no shrinking; no fast-check
added). 12 properties, **0 counterexamples**:

| Property | Cases | Seed |
|---|---|---|
| reward-bounded | 500 | 42 |
| thumbs-precedence | 300 | 7 |
| rating-monotone | 300 | 11 |
| rating-clamp | 200 | 13 |
| rating-symmetry | 300 | 17 |
| pairing-filter-limit | 300 | 23 |
| pairing-real-prompt | 300 | 29 |
| pairing-channel | 300 | 31 |
| pairing-deterministic | 200 | 37 |
| verdict-equivalence | 300 | 101 |
| duplicate-always-fails | 200 | 103 |
| order-independence | 200 | 107 |

Command: `bunx vitest run` over the three property files:
42/42 passed. Log: `/tmp/pbt-173.log`.

## Database tests

P1–P4 SQL authority specs (`tests/security/*.local.sql`,
transactional, rollback-only):

- Restored-copy runs (disposable container, staging snapshot
  restored): P1 exit 0; P3 exit 0; P2 exit 3; P4 exit 3.
- Live-staging runs (spec files executed directly against the
  staging DB; verified rollback-only, companies count 2 before
  and after): P2 exit 0; P4 exit 0.

P2/P4 fail on restored copies and pass on live staging for one
reason: the direct-update assertion expects
`insufficient_privilege`, which requires the `authenticated`
role to lack the UPDATE grant on bookings. The live staging DB
has exactly that (`authenticated=arDxtm`, no `w`). No migration
revokes UPDATE on bookings — the revoke is manual, unrecorded
DB state. A fresh image's default privileges grant ALL on every
table created during restore, and GRANT is additive, so restored
copies end with `authenticated=arwdDxtm`. RLS still denies the
row everywhere (UPDATE 0 in the ground-truth probe), so tenant
isolation holds; what fails is the spec's expected error shape
on any fresh or restored database. Recording the revoke in a
migration is follow-up work. Logs: `/tmp/matrix-pg-run.log`,
`/tmp/matrix-pg2-run.log`, `/tmp/p2-live-staging.log`,
`/tmp/p4-live-staging.log`.

Cross-tenant probes (§6 control 16, staging, synthetic tenants):
company_secrets (2 rows exist) — cross-tenant and anon reads
return 0 rows; bookings — owner-a sees 1 own row, 0 other-tenant
rows; owner-b sees 0 rows. Published company rows are readable
by design (policy "companies public read"). `staff_members` is
world-readable by policy ("staff public read", qual true) —
observed, not relitigated here.

Prior evidence, not re-run in 17.3: TODO 1.2 live probes
(20-way concurrent admission on one slot → exactly 1 booking;
fall-back DST 2027-11-07 → 15 slots / 15 distinct instants).

## Browser tests

Executed against staging (which serves the 2d717e58 build, not
the candidate commit — see Staging verification). Gate run #2
plus diag-3 characterization:

- release-smoke: 4 passed / 6 failed. Warm-up, sitemap, staff
  and customer traversals pass. Failures: React error #419 on
  `/`; console errors on `/dashboard/calendar-integrations`
  (a 404 resource); super-admin traversal console errors;
  role-boundaries redirect target drift (`/admin` → `/root`,
  spec expects another target); uncaught page errors on
  `/admin`; HTTP 500 on `/u/acme-studio/book`.
- personas: 32 passed / 16 failed. All sign-ins and "sees"
  tests pass. 13 "blocked surface" failures: blocked surfaces
  render an empty shell ("Skip to content" only) — no protected
  content is exposed, but there is no redirect or denial
  message either. Plus the `/` pageerror and 2 tracker POST
  contract mismatches.
- cross-tenant: the env-driven REST describe passes against
  staging; embed tests assert the deliberate 410 retirement;
  the bot/crawler canonical test times out (#419-related).
- visual (production-launch-qa, 5 widths): failures at all 5
  widths; at 390px, 9 failed / 13 passed with real horizontal
  overflow on 8 flagship pages (149–410px).
- security-headers: PASS (CSP + framing on flagship routes,
  HSTS over HTTPS).

Logs: `/tmp/gate-173-s4b.log`, `/tmp/diag3-release-smoke.log`,
`/tmp/diag3-personas.log`.

## Launch gate

Runner: `tests/scripts/run-launch-gate.ts`, contract version
32.0.0, evaluator `tests/scripts/launch-gate-evaluator.ts`.
Gate run #3 (2026-11-18, vs the staging deployment of the
candidate commit 1b3bca14, artifact commit exact): **overall
FAIL — 21 passed / 12 failed / 0 skipped / 4 blocked / 0
integrity errors, passRate 0.568.** Run #2 (20/11/0/6, vs the
2d717e58 staging build, artifact commit dad054a0) is the prior
record; the §9 run differs in exactly two gates:
compliance-evidence-pack now passes (this pack exists and
validates) and dr-wal-gap now fails on the measured WAL gap
instead of staying blocked. Per-gate status (run #3):

| Gate | Status |
|---|---|
| mcp-server | passed |
| hardening-gate-suite (composed) | passed |
| tenant-isolation | passed |
| api-protection | passed |
| reliability-resilience | passed |
| observability-tracing | passed |
| performance | passed |
| accessibility | passed |
| content-quality | passed |
| security-operations | passed |
| disaster-recovery | passed |
| failure-matrices | passed |
| erasure-tier1-pii | passed |
| observability-baseline | passed |
| typescript-clean | passed |
| smoke-test | passed |
| security-headers | passed |
| dr-drill-30d | passed |
| dr-rpo | passed |
| formal-spec | passed |
| secrets-hygiene | failed (192 gitleaks findings, all in git history) |
| no-secret-scan-findings | failed (192 gitleaks findings, all in git history) |
| security-page-claims | failed (11 of 16 audited claims unmatched) |
| e2e-public-pages | failed (see Browser tests) |
| e2e-dashboard-personas | failed (see Browser tests) |
| e2e-cross-tenant | failed (see Browser tests) |
| visual-390 | failed (real overflow) |
| visual-430 | failed |
| visual-768 | failed |
| visual-1024 | failed |
| visual-1440 | failed |
| authorization-gates | blocked (no RBAC/authorization suite exists) |
| auth-security | blocked (no sessions/reset/lockout suite; auth-depth covers TOTP only) |
| compliance-legal | blocked (no compliance/legal-surface suite exists) |
| e2e-webhook-ssrf | blocked (no spec; webhook delivery does not call the outbound-URL validator and delivery functions are stubs) |
| dr-wal-gap | failed (WAL archiving not configured: archive_mode off; no WAL gap can be measured, PITR unavailable) |
| compliance-evidence-pack | passed (this pack: all 15 sections + 40-hex SHA) |

No required gate was reclassified to optional. Zero skipped is
the §4 result: every gate executes or names its blocker.

## Staging verification

**Deployment of the candidate commit: DONE (§9).** Deployed
commit: `1b3bca1484fe33076cd8cee9a3e0fd277c653eee` (the pack
commit; code-identical to the evidence commit plus this pack).
The staging worktree (`/opt/quesystem2-staging`) was checked out
at the candidate commit, built with the staging recipe
(`pnpm install --no-frozen-lockfile`, `PROD_HOST_FILES=0 npx
vite build`, exit 0, client 12.82s + SSR 2.85s), and
`que-staging.service` was restarted. Verified after restart:
healthz 200, `/root` 200, production healthz 200 throughout
(untouched), the §5 panel honesty markers present in both the
SSR and public bundles ("No WAL archiving is configured",
"Checksum sidecar", "Vault health", "Snapshots unavailable",
"RTO"), the staging Supabase URL baked in, and zero bare
production-Supabase URLs in the served bundle. The worktree's
untracked drill-evidence files were preserved across the
checkout.

Recovery console + actual data: the deployed `/root` backups
panel serves the §5-honest copy and reads the worktree's
`docs/evidence/dr-rehearsals/` directory, which holds the
recorded drill evidence (3 JSON + 3 markdown files from the
17.2/§5 drills, plus the §9 drill below). Snapshot metadata
and checksum reporting come from the real snapshot pairs in
`/tmp/que_backups/` (sidecars record absolute paths + SHA-256).

Isolated disposable-DB restore (§9 drill, deployed scripts):
`dr-restore-rehearsal.sh` restored the newest snapshot into an
ephemeral container — **SUCCESS, 13s** (RTO target 300s):
150 tables, 0 missing, 0 unverified, checksum verified, 8/8
`ON DELETE SET NULL` FKs. Evidence:
`rehearsal_20261118_084614Z.json` in the staging worktree's
evidence directory (uncommitted by design).

WAL state: recorded from the staging DB
(`docs/evidence/wal-state.json`): `archive_mode: off`,
`archive_command: (disabled)`, `wal_level: logical`,
recorded 2026-11-18T08:45:54Z. The dr-wal-gap gate now executes
and fails on this measured state (see Launch gate).

Tenant + super-admin authorization: re-verified by gate run #3
against the deployed commit (e2e-public-pages,
e2e-dashboard-personas, e2e-cross-tenant, security-headers) —
the same finding shapes as run #2 (blocked surfaces render
empty shells with no protected content exposed; the
`/admin` → `/root` redirect drift persists). No production
verification is claimed from staging.

## Known limitations

1. The launch-gate verdict is FAIL (11 failed, 6 blocked).
   QUE must not be described as release-ready on this evidence.
2. 296 pre-existing TypeScript error sites; SYSTEM.md §8's
   "zero errors" bar is not met. The baseline-diff gate only
   blocks regressions.
3. No lint evidence: ESLint crashes before linting.
4. 192 gitleaks findings, all in git history (committed backup
   SQL, .env, committed storageState token JSONs, fixtures).
   History rewrite is forbidden by repo AGENTS.md (Lovable
   sync); rotation is deferred to production by owner decision.
   The two secret gates stay red until the owner resolves this.
   No allowlist was added.
5. The live /security page contradicts current evidence in 7
   audited claims and 4 more are unverified. Fixing the page
   copy is a content/owner decision.
6. Real product defects found by the converted gates: React
   hydration error #419 on `/` and `/admin`; empty blocked
   shells; `/admin` → `/root` redirect drift; a 404 resource on
   `/dashboard/calendar-integrations`; HTTP 500 on
   `/u/acme-studio/book`; tracker contract mismatches; real
   horizontal overflow at all 5 widths. Fixing them is product
   work beyond 17.3; the gates stay red on them, correctly.
7. Webhook delivery has no SSRF protection (validator is
   calendar-only; delivery functions are stubs). Implementing
   real delivery + validation is product work beyond 17.3.
8. Three hardening areas have no test coverage anywhere:
   RBAC/authorization, sessions/reset/lockout, compliance/legal
   surfaces. Their gates stay blocked with named blockers.
9. No WAL archiving is configured on either Postgres stack:
   point-in-time recovery and any numeric RPO are impossible.
   The DR gates report this explicitly and never claim it.
10. The P2/P4 UPDATE revoke is manual staging state, in no
    migration, and is lost by dump/restore. Fresh databases
    lack it; the specs fail there on the error shape while
    RLS still denies the row.
11. The §4 browser evidence ran against the 2d717e58 staging
    build; gate run #3 re-executed the browser gates against
    the deployed candidate commit (1b3bca14) and the finding
    shapes are unchanged.
12. No CI workflow run exists for this branch yet. The repaired
    workflows were validated locally (8/8 parse as YAML; 66/66
    embedded run blocks pass `bash -n`). The §10 PR triggers
    CI; its run is referenced from the PR, not this pack.
13. Bombadil remains BLOCKED against QUE (v0.7.10 cannot drive
    QUE pages). No Bombadil coverage is claimed.
14. Live AI inference is unproven: no real provider key exists
    anywhere. Routing-to-provider (provider 401 on a dummy key)
    is the proof ceiling.
15. Restore fidelity: the QUE public schema + data restore
    fully, but the Supabase-managed auth schema partially
    diverges on restore (fresh image's GoTrue tables lack
    columns the staging dump carries).
16. SYSTEM.md §4.5/§12.1 WAL/PITR claims are false and §6.1's
    staging-down line is stale. Recorded as 17.3 findings; no
    rewrite in 17.3 scope.
17. `deploy.yml` is topology-stale (Docker blue-green; live
    reality is systemd) and its behavior is unverified. 17.3
    did not modify deploy logic; the owner must decide
    disable-vs-rewrite.
18. Production runs a single QUE instance; a restart is
    downtime. No second instance exists.
19. The seed script's PERSONA_PASSWORD differs from the e2e
    specs' PASSWORD, and the seed script never updates existing
    users' passwords. Unifying them is follow-up work.
20. The evidence in this pack was gathered by the implementing
    agent. Repo AGENTS.md requires human owners to authorize
    releases; this pack is evidence for that decision, not the
    decision.

## Artifacts

Server log locations (host 88.99.250.99, `/tmp/`):

- Gate runs: `/tmp/gate-173-s4.log` (run #1),
  `/tmp/gate-173-s4b.log` (run #2), `/tmp/gate-173-s9.log`
  (run #3, vs the deployed candidate commit).
- §9 deployment + drill: `/tmp/stage9-deploy-run.log`,
  `/tmp/stage9-build.log`, `/tmp/stage9-drill.log`,
  `/tmp/stage9-drill-run.log`.
- Suite + tsc: `/tmp/verify-173-s4.log`, `/tmp/tsc-173-s4.log`.
- Lint: `/tmp/eslint-173-s8.log` (fresh crash), `/tmp/eslint-173.log` (§2).
- Build: `/tmp/build-173-s8.log` (scratch tree).
- Formal: `/tmp/matrix-173-formal.log`, `/tmp/matrix-173-formal-notool.log`.
- Evaluator matrix: `/tmp/matrix-173-evaluator.log`.
- DR matrix: `/tmp/matrix-dr-run.log`, per-control logs +
  evidence under `/tmp/que_matrix/`.
- PG specs: `/tmp/matrix-pg-run.log`, `/tmp/matrix-pg2-run.log`,
  `/tmp/p2-live-staging.log`, `/tmp/p4-live-staging.log`.
- PBT: `/tmp/pbt-173.log`. Mutation: `/tmp/mutant-{control,m1,m2,m3}.log`.
- Browser diags: `/tmp/diag3-release-smoke.log`, `/tmp/diag3-personas.log`.
- Drill re-proof: `/tmp/drill-s5-run.log` (+ snapshot/tamper logs).
- Observability: `/tmp/obs-validate-173.log`.

Repo artifacts:

- `tests/.artifacts/launch-gate-verdict.json` (contract 32.0.0,
  run #2 verdict), `tests/.artifacts/observability-stack.json`
  (verdict "sealed"), `tests/.artifacts/gitleaks-report.json`
  and `gitleaks-report-secrets-hygiene.json` (192 redacted
  findings each), `tests/.artifacts/tsc-diagnostics.log`.
- `docs/evidence/security-claims-audit.md` (16-claim audit).
- `docs/evidence/dr-rehearsals/` (staging worktree, uncommitted
  by design: the 17.2 + §5 drill evidence files).
- `docs/evidence/17.3/` — the §4 dispositions, §5 findings,
  §6 evidence matrix, and §7 evidence note committed with
  this pack.
- `tests/baselines/tsc-error-sites.txt` (296 sites) +
  `scripts/check-tsc-baseline.sh`.

CI workflow runs: none for this branch as of this pack (see
limitation 12). The §10 PR description carries the CI run
reference once CI executes.

No credentials, database URLs, real customer data, or private
logs are committed in this pack or its accompanying files.
Synthetic fixtures only.
