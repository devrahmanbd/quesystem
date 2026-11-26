# Testing — QUE

How QUE's test layers run, what each one proves, and the recorded baselines a
changed number must be visible against. Written in Phase 8 (FS-4/FS-8) from
the Phase 6 Observe report (`~/workspace/que-core-first/consolidation/phase-06-observe.md`).

**CI status (OD2, undecided):** there are no GitHub Actions runs for the
current main line, for reasons not determinable from the tree. Until the
owner decides otherwise, **every command below is a locally-run command** —
no artifact in this repository should be read as implying CI coverage that
does not exist.

## The layers

| Command | What runs | What it proves | What it does not prove |
|---|---|---|---|
| `bun run test` | `vitest run tests/unit` — the canonical suite | Pure logic, contract pins, mock-backed handler logic (see composition below) | Anything requiring a real database or HTTP: no unit test opens either |
| `bun run test:db:core` | `scripts/run-core-merge-disposable.sh` — boots a throwaway Postgres, applies the full migration chain, runs the Core proof SQL | The shipped migration chain produces a database where RLS, admission, lifecycle, waitlist, and SET NULL behavior execute as designed | Anything about staging/production databases (see the fingerprint probe), or the TS layer above the SQL |
| `bun run test:spec` | TLA+ booking-admission model check + naive negative control | The modeled admission *protocol* satisfies its invariants, and the checker discriminates | That the shipped SQL implements the model — the model describes a superseded migration shape; the drift is a ledger entry (`docs/regressions.md`) |
| `bun run test:release:contracts` | 4 contract test files (60 tests) | The public-surface contract layer: route inventory, SEO/consent/lead vocabularies, phase-12 fail-closed posture, one behavioral input-boundary test | Anything authenticated, any booking-core behavior |
| `bun run test:release:gate` | `test:release:contracts` + `build:production` + `git diff --check` | That the contract files pass, the production build compiles, and the diff has no whitespace errors | **It is not a release gate**, despite the name: no typecheck, no full unit suite, no e2e, no launch-gate evaluation. The launch-gate runner (`tests/scripts/run-launch-gate.ts`) is wired to nothing. Recorded in `docs/regressions.md` (2026-11-25); renaming the script is the owner's call |
| `bun run test:hardening` | `tests/hardening-gate.test.ts` (65 tests) — outside the canonical suite scope by design | Whether those tests still pass when the named command is run | That anyone runs it (see CI status) |
| `bun run check:scope` | The scope guard against the branch's declared `change-scope.json` | A diff touches only the paths its declared scope permits | That in-scope changes are correct |
| `bash scripts/observe-snapshot.sh` | Read-only observability snapshot (server, repo root): Prometheus scrape health + series census, GlitchTip issue counts, `platform_errors` volume + hydration-classification gauge, Loki log flow, QUE alert-rule census | That each observability channel carries the stated data on the run date | That anything alerts on QUE (the snapshot reports the alert gap; it does not close it), production observability (staging wiring only), or any future state — it is a dated snapshot, not monitoring |
| `bun run test:e2e:verify` | Scripted Playwright verification (staging build, preview, security subset + booking specs) with mandatory skip accounting | On the run date, against staging data, the named browser flows execute (not skip) and pass | The remaining e2e specs, production behavior, responsive behavior |

## Recorded baselines

A run whose numbers differ from these has produced a *finding*, not a new
baseline — record the difference; do not silently update this file.

### Canonical unit suite (main @ `d5e3cc71`, Phase 5)

- **3,600 passed / 0 failed / 9 skipped** (files: 251 passed / 4 skipped / 255).
- The 9 skips are 4 two-line `describe.skip` placeholder files (5 tests) plus
  4 individually skipped tests; none is a disguised failure.
- Suite composition (Phase 6 classifier v3, printed by
  `node scripts/report-suite-composition.mjs`): **probe-led 118 · behavioral
  110 · mock-backed 18 · other 9** of 255 files. "Suite green" claims should
  carry this split: roughly 46% of files lead with source-text pins, which
  certify wording/wiring, not behavior.

### Disposable-DB core run (`test:db:core`)

Baseline recorded at the Core merge and reproduced in the recheck round
(Phase 6, Mechanism 7):

- **154 migration files → 143 applied, 11 failed.** All 11 failures are
  pre-existing 2026-06–09 environment migrations; **zero Core migrations fail**.
- **Proofs: 5/5 `LOCAL_SQL_OK`** (availability-authority, admission-hardening,
  waitlist-recovery, booking-lifecycle-authority, actor-deletion-set-null).
- Catalog proof: `evaluator_defs=1`, `set_null_fks=11`.
- Runtime is minutes (container boot + full chain). It is not an edit-loop
  command.

### Typecheck

- `bunx tsc --noEmit` exits 2 with **176 `: error TS` lines across 44 files**
  on main @ `d5e3cc71` — a pre-existing red baseline (Phase 5, class 1).
  There is no `typecheck` script and no scripted baseline guard on main
  (the site-baseline gate exists only on the held 17-3 branch, OD1). New
  files must add zero diagnostics; count by error *sites* when comparing.

### Staging schema fingerprint

`scripts/probe-schema-fingerprint.sh` (FS-5) compares the staging database's
catalog against `scripts/schema-fingerprints/core-chain.txt`, read-only.
Expected state until the owner's migration-apply decision is executed:
**all 11 Core migrations NOT-APPLIED** (the dated probe output is the
record; see the Phase 8 evidence).

### Observability snapshot

`scripts/observe-snapshot.sh` (PVL Learn, 2026-11-26) prints a dated
markdown snapshot of QUE's observability channels to stdout. Run it from
the repo root **on the server** and redirect to a file:
`bash scripts/observe-snapshot.sh > snapshot.md`. It is read-only
(Prometheus/Loki GETs; `docker exec` psql SELECTs against the staging and
GlitchTip databases) and contains no secrets. Each check reports a status
(OK / DEGRADED / DOWN / ABSENT) and the script exits 0 whenever the
snapshot itself ran — it reports state; it does not gate. Snapshots are
kept as dated records with the PVL evidence, not in the repo.

First run, 2026-11-26 (staging): metrics **OBSERVED** (`up{job="que-staging"}` = 1,
27 app series families, `que_companies_total` = 4); GlitchTip **OBSERVED**
(project `que`: 2 issues, 2 unresolved, latest event 2026-11-26 15:28 UTC);
`platform_errors` **OBSERVED but DEGRADED** (319 rows, 167 in 7 days, 0
`source='server'`, and 0 classified rows — the `context.kind` hydration
gauge reads nothing until a build containing the classification code
serves staging traffic); logs **OBSERVED** (`{service_name="que-staging"}`
flowing, Alloy dropped = 0; `que-app` silent, as expected from the
near-silent production app); alerts **ABSENT** (0 of 56 loaded rules
reference QUE — a known gap the snapshot reports, not a snapshot failure).
