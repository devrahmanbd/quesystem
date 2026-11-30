# QUE Compliance Evidence Pack

Generated 2026-11-30 (WS31 Part C) for the `compliance-evidence-pack` launch
gate in `tests/scripts/run-launch-gate.ts`. The gate requires this file at
`docs/evidence/compliance-evidence-pack.md`, containing all fifteen section
headings defined in the runner's `EVIDENCE_PACK_SECTIONS` list, and naming a
40-hex commit SHA. Every statement below traces to a named source, cited
inline. Where no evidence exists, this pack says so rather than asserting.

## Commit

- Audited tree: `main` @ `189e474cb9181a74402a902d437b8785217946ef`
  (verified by `git ls-remote origin refs/heads/main` on 2026-11-30; this is
  the WS22 landing tip — source: `docs/handoffs/muse.md`, WS22 section,
  2026-11-28).
- This pack and the companion security-claims audit are delivered on branch
  `muse/ws31-compliance-evidence`; no production code is changed by them.

## Environment

- Server `88.99.250.99`, production checkout `/opt/quesystem2`; production
  database is QUE's Supabase at quebase.qubickle.com (Kong 8013); staging app
  `/opt/quesystem2-staging` with staging Supabase (Kong 8011)
  (source: `~/MEMORY.md`, staging-stack and hostname-mapping records,
  2026-11-16/17).
- Release-gate probing ran against a merged preview on port 3220 with the
  staging database; production was at `5a208a54` and untouched during that
  round (source: `~/workspace/que-core-first/release-gate-evidence.md`,
  header, 2026-11-25).

## Install

- Dependency installation for verification batteries is
  `bun install --frozen-lockfile` in the checkout (source:
  `docs/handoffs/muse.md`, WS22 landing battery note, 2026-11-28).
- The same step was the recorded remedy for the failed first WS21 production
  deploy attempt: stale `node_modules` in `/opt/quesystem2` made the build
  fail, the automatic rollback fired correctly, and a retry after
  `bun install --frozen-lockfile` deployed clean (source:
  `~/MEMORY.md`, WS21 payments merge record, 2026-11-28).

## Unit tests

- Consolidated battery on the final WS20+WS25+WS21+WS22 tree:
  **3876 passed / 0 failed / 9 skipped**, fully clean (source:
  `docs/handoffs/muse.md`, WS22 consolidated verification, 2026-11-28).
- Earlier WS23 battery on `2d9418f4`: 3786 passed / 5 failed / 9 skipped,
  where all 5 failures were host-load timeouts with zero assertion failures
  and a standalone re-run of the three affected files passed 25/25
  (source: `~/workspace/que-core-first/ws23-observe-report.md`, WS23-7,
  2026-11-28).

## TypeScript

- tsc baseline gate on the final tree: `baseline=176 current=176 added=0
  removed=0`, PASS, exit 0 (source: `docs/handoffs/muse.md`, WS22 landing
  battery, 2026-11-28). 176 diagnostics / 44 files is the standing baseline,
  not zero diagnostics (source: `ws23-observe-report.md`, WS23-7).

## Lint

- No lint run is recorded in the WS22 or WS23 verification records, and none
  is claimed here. This section exists because the gate requires it; the
  honest state is: lint evidence not produced by the WS programme as of
  2026-11-30 (sources checked: `docs/handoffs/muse.md` WS22/WS23 sections;
  `ws23-observe-report.md` WS23-7 test report, which lists unit tests, tsc
  and build only).

## Production build

- `build:node` exit 0 on the final consolidated tree (source:
  `docs/handoffs/muse.md`, WS22 landing battery, 2026-11-28) and on
  `2d9418f4` with verify-nitro-ssr passed (source: `ws23-observe-report.md`,
  WS23-7).
- Production deploy evidence: WS21 deployed to production parked (payments
  disabled); the first attempt failed at the build step and the automatic
  rollback restored the prior build with healthz never dropping (source:
  `~/MEMORY.md`, WS21 record, 2026-11-28).

## Formal specification

- TLA+ specification of booking admission in the repository:
  `specs/booking-admission/BookingAdmission.tla` (with
  `BookingAdmissionNaive.tla` as the counterexample companion) — file
  existence verified on `main` @ `189e474c`, 2026-11-30.
- Phase A discovery audit recorded the booking engine proofs including
  "TLA+ passed" (source: `~/MEMORY.md`, core-first Phase A record,
  2026-11-20).

## Property-based tests

- Property test files in the canonical unit suite: 
  `tests/unit/window-properties.test.ts`,
  `tests/unit/fingerprint-properties.test.ts`,
  `tests/unit/reward-properties.test.ts`,
  `tests/unit/rlhf-pairing-properties.test.ts`, with
  `tests/unit/property-harness.ts` (existence verified on `main` @
  `189e474c`, 2026-11-30; all run inside the 3876/0/9 consolidated suite
  above).
- WS25 rate-limit window fix carried a synthetic differential: old math
  misaligned 500/1000 windows, new math 0/1000 (source: `~/MEMORY.md`,
  WS25 record, 2026-11-28).

## Database tests

- Disposable-database proof chain: 152 migrations applied, security proofs
  14/14, including `tests/security/check-rate-limit-window.local.sql`
  (WIN-1..WIN-5) for the WS25 window fix; staging and production post-apply
  function md5 identical (source: `~/MEMORY.md`, WS25 record, 2026-11-28).
- Phase A: 20-way concurrent booking admission produced exactly 1 booking;
  idempotency replay returned the same id; tenant isolation held for all 6
  roles (source: `~/MEMORY.md`, core-first Phase A record, 2026-11-20).
- Release-gate round: new DB objects proven at disposable-DB level only,
  with live proof explicitly separated from disposable proof per gate
  (source: `release-gate-evidence.md`, migration-apply boundary section,
  2026-11-25).

## Browser tests

- Tenant isolation was proven at the browser layer on 2026-11-27 (source:
  `~/dreams/alignment/derived/ALIGNMENT_SYNTHESIS.md`, current-state
  summary).
- Honest negative: in the WS22 launch-gate run, the Playwright suites
  `e2e-public-pages`, `e2e-dashboard-personas` and `e2e-cross-tenant`
  FAILED against the runner's preview target, and the visual gates
  (390/430/768/1024/1440) failed on overflow assertions (source:
  `docs/handoffs/muse.md`, WS22 consolidated verification, 2026-11-28).
  These failures are launch-evidence failures on that target, recorded
  here, not hidden.

## Launch gate

- First verdict under the 37-gate catalogue (WS22 port), reproduced
  identically in two runs on the landed tree: **FAIL — 17 passed / 11
  failed / 9 blocked / 0 integrity errors** (source:
  `docs/handoffs/muse.md`, WS22 consolidated verification, 2026-11-28).
- Failed: `security-headers`; `secrets-hygiene` and
  `no-secret-scan-findings` (198 gitleaks findings, counted, not triaged
  at that date); the three e2e suites and five visual gates above.
- Blocked at that date: `authorization-gates`, `auth-security`,
  `compliance-legal`, `e2e-webhook-ssrf`, `dr-drill-30d`, `dr-rpo`,
  `dr-wal-gap`, `compliance-evidence-pack`, `security-page-claims`. This
  pack and the companion audit address the last two; the DR gates remain
  blocked (see Known limitations).
- This verdict is a launch-evidence verdict under the stricter catalogue,
  distinct from the Core 9-gate release verdict (source: WS22 record).

## Staging verification

- Core release gate (2026-11-25, staging): Gate 6 PASS; Gates 1, 2, 4, 5
  CONDITIONAL PASS (new-DB-object proof disposable-only at that date);
  Gate 3 FAIL at that date (two live defects, since addressed by the WS
  rounds that followed); Gate 7 BLOCKED (email provider key outstanding);
  Gate 8 decision settled, install pending at that date; Gate 9 rollback
  evidence recorded (source: `release-gate-evidence.md`, verdict summary,
  2026-11-25). The Core backend subsequently went live in production on
  2026-11-28 with the confirm-release timer firing and health checks
  passing (source: `ALIGNMENT_SYNTHESIS.md`, current-state summary).
- Observability (WS23, 2026-11-28): error capture App → GlitchTip
  CAPTURING on staging (end-to-end trigger proof, correlation-id match)
  and, after WS24, CAPTURING in production; journal → Loki CAPTURING;
  Prometheus metrics CAPTURING in both environments (16 `que_*` series
  production) (sources: `ws23-observe-report.md` WS23-1/WS23-3;
  `docs/handoffs/muse.md` WS24 record, 2026-11-28).

## Known limitations

- Email (Core gate 7): plain-SMTP by owner decision; delivery waits on
  owner-placed SMTP values (source: `ALIGNMENT_SYNTHESIS.md`).
- Payments: Stripe merged but PARKED — checkout fails closed with
  `PAYMENTS_DEFERRED_MESSAGE`; migration `20261125061000` unapplied
  everywhere pending an explicit owner un-park decision (source:
  `~/MEMORY.md`, WS21 record, 2026-11-28).
- Secret scan: 198 gitleaks findings from the WS22 run were untriaged at
  that date; triage is WS27 under the 2026-11-30 remediation programme
  (classification only, no rotation/revocation) (sources: WS22 record;
  `~/MEMORY.md`, remediation programme record, 2026-11-30).
- DR evidence: `docs/evidence/dr-rehearsals/` is empty and no drill/WAL
  evidence artifacts exist, so `dr-drill-30d`, `dr-rpo` and `dr-wal-gap`
  remain blocked; one §5c drill passed on 2026-11-19 (20s recovery, RTO
  120s adopted, compliance provisional until repeat drills) (sources:
  directory listing on `main` @ `189e474c`, 2026-11-30; WS22 blocked
  list; `~/MEMORY.md`, five-decisions record, 2026-11-19).
- Observability: `prune_observability` has never recorded a run in either
  environment (QueObservabilityPruneStale alert pending) (source:
  `ws23-observe-report.md`, WS23-2 finding). A schedule fix is in WS31
  scope under the remediation programme.
- Rate limits: since the WS25 counting fix, every bucket binds at its
  true nominal value; workflows tuned against the old diluted counting
  can hit real denials (source: `~/MEMORY.md`, WS25 record).
- Security page: the companion audit (`security-claims-audit.md`) finds
  claims on the public security surface that are contradicted or
  unverified; the `security-page-claims` gate therefore FAILS until the
  copy owner (Codex's surface) corrects the copy or the evidence exists.

## Artifacts

- This pack: `docs/evidence/compliance-evidence-pack.md`.
- Security-claims audit: `docs/evidence/security-claims-audit.md`
  (companion deliverable, same branch).
- Claim ledgers: `docs/claim-ledger.md`,
  `docs/content/00-content-truth-ledger.md`,
  `docs/content/evidence-and-claim-ledger.md`.
- WS22/WS23 records: `docs/handoffs/muse.md` (WS22, WS24 sections);
  `~/workspace/que-core-first/ws23-observe-report.md`;
  `~/workspace/que-core-first/release-gate-evidence.md`.
- Gate runner: `tests/scripts/run-launch-gate.ts` (criteria for both
  gates are implemented in `checkComplianceEvidencePack` and
  `checkSecurityPageClaims`).
