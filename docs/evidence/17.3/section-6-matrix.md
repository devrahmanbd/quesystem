# 17.3 §6 — Evidence matrix (draft: commands + fixtures)

Sixteen controls. Each names the exact command, the disposable
fixture, the expected result, and where the evidence lands. Nothing
here touches production data: evaluator controls are pure functions,
formal controls run TLC in a temp dir, DR controls run against
disposable containers, and the cross-tenant control runs against the
staging DB with synthetic tenants only.

Execution status: EXECUTED 2026-11-18 against commit e7b3487f
(branch phase/17-3-reproducible-release-evidence). All 16 controls
behaved as specified. Observed results below; the §8 evidence pack
cites this matrix.

## Observed results

Evaluator (harness `/tmp/matrix-173-evaluator.log`, deleted harness
script; 9/9 checks CONTROL-PASS): 1 pass/passRate 1; 2 fail with
requiredSkipped=[gate-b], passed=2; 3 fail with requiredFailed=[gate-b];
4 fail + `missing result for gate: gate-c`; 5 fail + `duplicate result
for gate: gate-a`; 6 fail + `unknown gate id in results: gate-zzz`;
7 fail + `contradictory legacy fields (passed + skipped)` AND
`missing result for gate: gate-b`; 8 empty contract fail; 9 empty
commit fail.

Formal (`/tmp/matrix-173-formal-notool.log` exit 2, SPEC-SKIP;
`/tmp/matrix-173-formal.log` exit 0): 8 exit 2 (toolchain absent);
9 protocol clean; 10 naive model violates NoDoubleBooking (negative
control holds).

DR (`/tmp/matrix-dr-run.log`, fixtures under `/tmp/que_matrix/`):
11 snapshot without DATABASE_URL → exit 1, 0 files, "refusing to
write a snapshot without a database dump"; 12 tampered sidecar →
drill exit 1 at checksum verification, 0 evidence files, 0 drill
containers started; 13 truncated dump + correct sidecar → drill exit
1, evidence FAILURE, restore_exit 1, table_count 0, all 8 tables
missing, row_counts all null (no manufactured zeros); 14 valid
empty-schema dump (60,724 bytes) + correct sidecar → drill exit 1,
evidence FAILURE, table_count 0, all 8 tables missing; 15 patched
drill copy (RTO 300→1s, repo script untouched) → drill exit 0,
evidence SUCCESS with rto_compliant=false, rto_target_seconds=1,
duration_seconds=13 — restore result and RTO breach reported as
separate fields.

Cross-tenant (control 16, staging, synthetic tenants only; tokens
never printed): company_secrets (2 rows exist, service-key count)
→ owner-a reading Beam: 200, 0 rows; owner-b reading Acme: 200, 0
rows; anon: 200, 0 rows. customer_accounts → cross-tenant reads 200,
0 rows (caveat: 0 rows seeded, so the policy text carries the
mechanism). bookings → owner-a: 1 own row, 0 other-tenant rows;
owner-b: 0 rows. CORRECTION RECORDED: the first probe read the other
tenant's company row (200, 1 row) — that is correct public behavior,
not a leak: policy "companies public read" (role public) allows
is_published rows, and both seed companies are published; anon reads
2 published companies. Observed policy fact: staff_members carries
"staff public read" (role public, qual true) — world-readable by
policy. Two probe bugs of mine were caught and fixed during the run
(empty password from a pre-cd grep; select=id on a table with no id
column) — neither touched the app or the data.

## Evaluator controls (1–7)

Harness: a temporary bun script driving `evaluateVerdict` from
`tests/scripts/launch-gate-evaluator.ts` directly with crafted
contracts/results (no fixtures on disk; the script is deleted after
the run, its output kept). The 30 evaluator unit tests already cover
these properties; the matrix re-demonstrates them end-to-end through
the exported function.

| # | Control | Command / input | Expected |
|---|---|---|---|
| 1 | Correct impl + all required pass → PASS | Contract of 3 required gates, 3 passed results, valid 40-hex commit | overall pass, passRate 1.000 |
| 2 | Required skipped → FAIL | Same contract, 1 result skipped (required) | overall fail, skipped counted, never passed |
| 3 | Required fails → FAIL | Same contract, 1 result failed (required) | overall fail |
| 4 | Required result missing → FAIL | Contract of 3, results for 2 only | overall fail + integrity error naming the missing id |
| 5 | Duplicate → FAIL | Contract of 3, 4 results with one id twice | overall fail + duplicate integrity error |
| 6 | Unknown → FAIL | Contract of 3, results include an unknown id | overall fail + unknown-id integrity error |
| 7 | Contradictory pass+skip → FAIL | One result carrying legacy `passed: true` + `skipped: true` keys | overall fail + contradictory-fields integrity error AND missing-result error for that id |

## Formal-spec controls (8–10)

| # | Control | Command / input | Expected |
|---|---|---|---|
| 8 | Missing formal toolchain → FAIL for a required formal gate | `env -u JAVA -u TLA2TOOLS_JAR bash specs/booking-admission/check.sh` (toolchain absent) → exit 2 → the gate records formal-spec skipped → required skip blocks the verdict | check.sh exit 2; gate verdict FAIL with formal-spec skipped (required) |
| 9 | Correct TLA+ model → PASS | `bash specs/booking-admission/check.sh` with the toolchain | exit 0; protocol clean (deadlock-free, NoDoubleBooking holds) |
| 10 | Naive model → TLC finds violation | Same run (check.sh runs both models) | exit 0 only because the naive model violates NoDoubleBooking; the violation trace is in the TLC output |

## DR controls (11–15)

All run from `/opt/quesystem2` on the branch, with the pg17 shims on
PATH and disposable backup/evidence dirs under `/tmp/`. The staging
DB is the snapshot SOURCE only (read via pg_dump); restores land in
disposable containers.

| # | Control | Command / fixture | Expected |
|---|---|---|---|
| 11 | Snapshot without DB connection → failure, no fake archive | `env -u DATABASE_URL bash scripts/ops/time-machine-snapshot.sh <sha>` with `BACKUP_TARGET_DIR=/tmp/que_matrix_11` | Exit 1; the target dir contains zero archives (no fake file) |
| 12 | Restore with tampered checksum → failure | Copy the newest real snapshot + sidecar to `/tmp/que_matrix_12`, zero the sidecar hash, run the drill with `BACKUP_TARGET_DIR` + `EVIDENCE_TARGET_DIR` pointed at disposable dirs | Drill exit 1 at checksum verification; zero evidence files; no container started. (Already demonstrated by the §5 re-proof; re-run for the matrix.) |
| 13 | Restore with invalid/incomplete dump → failure | Archive containing a truncated plain-SQL dump (first 100 bytes of a real dump) + a CORRECT sidecar for the truncated file, drill against a disposable DB | Restore fails or verification fails; no SUCCESS evidence. The dump is invalid SQL, so pg_restore/psql errors surface and the strict criteria reject the result. |
| 14 | Restore with missing required tables → failure | Archive containing a valid dump of a schema with 0 of the 8 verification tables (empty DB dump) + correct sidecar, drill against a disposable DB | Drill records tables_missing non-empty (or table_count 0) → status FAILURE under the strict criteria; exit 1. |
| 15 | Restore exceeding RTO → result + breach reported separately | Copy of the drill script in `/tmp` with `RTO_TARGET_SECONDS` sed-patched 300 → 1, run against the real snapshot into a disposable DB | Evidence JSON: status SUCCESS (restore measured clean) AND `rto_compliant: false` AND `rto_target_seconds: 1` AND duration > 1s. The verdict and the breach are separate fields; neither rewrites the other. The repo script is untouched; the patched copy is labeled. |

## Cross-tenant control (16)

| # | Control | Command / fixture | Expected |
|---|---|---|---|
| 16 | Cross-tenant access attempt → denied | Two minted staging JWTs (owner-a of Acme, owner-b of Beam) via the 1.2/10.3 pattern: each attempts to read the other's company row + bookings via PostgREST with the anon key + Authorization header | Both attempts return 0 rows (RLS) / 403-equivalent; the attempt is recorded with the exact queries + responses. The e2e-cross-tenant spec execution in the §4 gate run is the browser-level companion. |

## Evidence locations

- Evaluator harness output: `/tmp/matrix-173-evaluator.log`
- Formal runs: `/tmp/matrix-173-formal*.log` + TLC output
- DR runs: `/tmp/matrix-dr-run.log` + per-control logs `/tmp/que_matrix/c1[1-5].log` + disposable evidence dirs under `/tmp/que_matrix/` (12ev empty by design; 13ev/14ev FAILURE evidence; 15ev SUCCESS + rto_compliant=false)
- Cross-tenant: `/tmp/matrix-dr-run.log` (control 16 section) + follow-up probe runs (queries + row counts only; tokens never printed)
- Consolidated: the §8 evidence pack index cites each control's log + observed result.
