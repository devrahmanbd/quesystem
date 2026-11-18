# 17.3 §5 — Adversarial review of 17.2: findings (DRAFT, working notes)

Review status: `time-machine-restore.sh` and `dr-restore-rehearsal.sh`
read in full and checked against the brief's named risks. Still to read:
`time-machine-snapshot.sh`, `src/lib/time-machine.functions.ts`
(evidence parsing + panel data), `src/components/admin/backups-panel.tsx`,
and the 3 DR test files. Fixes are NOT yet applied; each finding carries
a proposed fix to be decided and implemented after the review completes.

Severity: HIGH = can report success for a failed restore, or can destroy
data. MEDIUM = can misdescribe evidence or claim verification that did
not happen. LOW = diagnosis/robustness/hygiene.

## time-machine-restore.sh

- **R-1 (HIGH) — Destructive restore with no target confirmation.**
  `pg_restore --clean --if-exists` runs against whatever `DATABASE_URL`
  names, with no confirmation, no allowlist, and no localhost guard. An
  operator with a production URL in the environment destroys production
  data. Brief: "Restore must be safe by default (isolated disposable
  DB)." Proposed fix: require an explicit confirmation naming the
  target database (e.g. `RESTORE_CONFIRM_TARGET` must equal the
  database name parsed from the URL), and refuse non-local targets
  unless an explicit override is set. The drill script is unaffected:
  it passes its own ephemeral URL and can set the confirmation var.
- **R-2 (MEDIUM) — "Checksum verified!" printed when no checksum tool
  exists.** If neither `sha256sum` nor `shasum` is on PATH, the
  if/elif verifies nothing and the script still prints "Checksum
  verified!". Brief: a missing checksum must prevent an integrity
  claim. Proposed fix: add an `else` branch that errors out when no
  checksum tool is available. (Same bug in the drill script, D-6.)
- **R-3 (MEDIUM) — Verification-query failure reported as zero tables.**
  `TABLE_COUNT="$(psql ... 2>/dev/null || echo "0")"` makes a failed
  query indistinguishable from a genuine zero-table restore. Brief
  names this risk explicitly. Proposed fix: capture psql's exit
  status; on failure report the count as unknown, not 0.
- **R-4 (LOW) — Missing checksum sidecar only warns, then restores.**
  No integrity claim is made in this path (honest), but combined with
  auto-select-latest a concurrently-written partial archive (sidecar
  not yet written) would be restored. Proposed fix: abort when the
  sidecar is missing, at least on the auto-select path; keep an
  explicit override for hand-made archives.
- **R-5 (LOW) — No required-table check; a 0-table restore exits 0.**
  The script reports the count honestly, but exit 0 with 0 tables is
  a hollow success. Proposed fix: fail when the measured table count
  is 0. (The drill script's verdict fix, D-1, covers the evidence
  path; this covers direct operator use.)
- **R-6 (LOW) — Default health probe targets :3000.** The default
  `HEALTHZ_URL` is `http://127.0.0.1:3000/...`, where nothing
  listens (the known smoke-test wart). Every run without an explicit
  URL reports a failed probe. The probe result never rewrites the
  restore outcome (correct), but the default is noise. Proposed fix:
  default to no probe (`not_probed`) unless `HEALTHZ_URL` is set.
- **R-7 (LOW) — Extraction has no ownership/traversal hardening.**
  The zstd path uses plain `tar -xf -` (no `--no-same-owner`); neither
  path validates member names. Archives are QUE-produced, so this is
  theoretical. Proposed fix: add `--no-same-owner` to both paths.
- **Checked, no finding:** PITR targets refused; checksum mismatch
  aborts before any DB is touched; missing archive/URL/tools abort;
  archive without a dump aborts; restore exit code is the script's
  exit code; health probe reported separately and never rewrites the
  outcome; work-dir trap cleans up.

## dr-restore-rehearsal.sh

- **D-1 (HIGH) — SUCCESS ignores restore exit, missing tables, and
  checksum.** The verdict is SUCCESS iff table count > 0 AND the
  companies + bookings counts are numeric. `RESTORE_EXIT`,
  `tables_missing`, `CHECKSUM_VERIFIED`, and the FK count play no
  part. A restore that failed to create 6 of 8 tables, or ran against
  an unverified archive, reports SUCCESS. Brief: "SUCCESS requiring
  expected tables + valid measured row counts." Proposed fix: SUCCESS
  iff `RESTORE_EXIT == 0` AND table count > 0 AND `tables_missing`
  empty AND all 8 row counts numeric AND `CHECKSUM_VERIFIED ==
  "true"`. The recorded 17.2 SUCCESS drill satisfies the stricter
  criteria (restore_exit 0, no missing tables, all counts numeric,
  checksum true), so the fix does not rewrite history.
- **D-2 (MEDIUM) — Table-count query failure reported as 0.**
  Same conflation as R-3. Proposed fix: on query failure record
  `table_count: null` in the evidence (parser must accept null as
  "verification failed") and force FAILURE.
- **D-3 (MEDIUM) — FK-count query failure reported as 0.**
  `FK_SET_NULL_COUNT="$(psql ... || echo "0")"`. Proposed fix: null
  on failure, same as D-2.
- **D-4 (MEDIUM) — Row-count "missing" conflates absent tables with
  failed queries.** Any empty count result (absent table, permission
  error, dropped connection) lands in `tables_missing` with a null
  count. The verdict direction is safe (FAILURE), but the diagnosis
  is wrong. Proposed fix: check table existence separately from the
  count query, or record a distinct verification-error state when
  ALL counts fail (connection-level failure).
- **D-5 (MEDIUM) — The smoke probe cannot validate the restored DB.**
  It HTTP-probes `CANARY_HOST` (default :3000), while nothing serves
  HTTP from the ephemeral drill database. It can never pass
  meaningfully and its failure is noise. Brief: an HTTP 200 from an
  unrelated service proves nothing; a DB restoration is not an
  app-serves-from-it proof. Proposed fix: remove the HTTP probe from
  the drill; the verification queries ARE the database probe. Record
  `smoke_probe: "not_applicable"` with the reason (parser vocabulary
  must allow it — check the parser before deciding), or drop the
  field (schema change; parser + tests must follow).
- **D-6 (MEDIUM) — Checksum "verified" when no checksum tool exists.**
  Same bug as R-2: `CHECKSUM_VERIFIED="true"` is set unconditionally
  after the if/elif. Proposed fix: `else` branch errors out.
- **D-7 (LOW) — Early aborts write no evidence.** Docker/snapshot/
  checksum/container/readiness failures exit 1 with stderr only; no
  FAILURE evidence file is written. The §6 tampered-checksum control
  must therefore capture exit code + stderr, not just evidence files.
  Proposed fix (optional): write a FAILURE evidence file on the
  checksum path at minimum.
- **D-8 (LOW) — `commit_sha` parsed from the archive filename.**
  `basename | cut -d '_' -f 2` yields garbage for non-conforming
  names, recorded as fact in the evidence. Proposed fix: validate
  the name against the strict snapshot pattern first; record
  "unknown" when it does not match.
- **D-9 (LOW) — Fixed ephemeral port 55432.** Concurrent drills
  collide (fail-closed, but no retry). Proposed fix: let docker
  assign the port and read it back.
- **D-10 (LOW) — Drill password in argv.** The drill URL (with the
  per-run password) is passed to `psql` on the command line, visible
  in process listings; `docker run -e POSTGRES_PASSWORD` exposes it
  to `docker inspect`. The container is ephemeral and destroyed by
  the trap, so exposure is brief. Proposed fix: use `PGPASSWORD` +
  host/port/db arguments for psql.
- **D-11 (LOW) — `EVIDENCE_DIR` fallback footgun.**
  `EVIDENCE_DIR="${EVIDENCE_TARGET_DIR:-${EVIDENCE_DIR:-...}}"` lets
  an unrelated `EVIDENCE_DIR` in the operator's environment redirect
  evidence silently. Proposed fix: honor only `EVIDENCE_TARGET_DIR`
  plus the default.
- **D-12 (LOW) — Written evidence JSON is never self-validated.**
  A pathological snapshot path (quote/backslash) would break the
  JSON while the drill exits 0. Proposed fix: validate the written
  file (python3/jq) before exiting; fail if invalid.
- **Checked, no finding:** docker + psql preconditions fail closed;
  per-run container password never printed; TCP readiness through
  the published port (not the socket trap); container cleanup via
  EXIT trap; RTO computed from measured duration and reported
  separately from the verdict (correct per the brief); restore
  exit, table/row measurements, and smoke probe are separate
  evidence fields; no hardcoded counts; no simulation mode.

## time-machine-snapshot.sh

- **S-1 (MEDIUM) — Non-atomic archive publication.** The archive is
  written directly to its final name in `BACKUP_DIR`; a crash or
  failure mid-compression leaves a partial archive that the restore
  auto-select glob matches, with no sidecar yet (the sidecar is step
  6). Combined with R-4 (warn-and-proceed on a missing sidecar), a
  partial archive can be restored. Proposed fix: build the archive
  under a dot-prefixed staging name (invisible to the `snapshot_*`
  glob), `mv` it atomically to the final name, then write the
  sidecar. R-4's abort-on-missing-sidecar fix covers the residual
  window between the move and the sidecar write.
- **S-2 (LOW) — DATABASE_URL passed to pg_dump on argv.** The URL
  (possibly password-bearing) is visible in process listings during
  the dump. Same family as D-10. Proposed fix: prefer `PGPASSWORD`
  + discrete connection arguments, or strip the password from the
  URL before invoking pg_dump.
- **S-3 (LOW) — COMMIT_SHA argument unvalidated.** `$1` is
  interpolated into the archive filename; a value containing `/` or
  spaces escapes or breaks the target path. Proposed fix: validate
  against `^[0-9a-zA-Z._-]+$` and refuse otherwise. Underscores
  are allowed deliberately: the drill's fallback name
  `drill_head` and the deploy-canary test's `test_sim_sha_12345`
  both contain them, and underscores are path-safe. An
  underscore-bearing name is unparseable by the panel's strict
  filename parser, which degrades honestly to commit "unknown".
- **S-4 (LOW) — Relative BACKUP_TARGET_DIR breaks sidecar checks.**
  The sidecar records the target path as given; a relative backup
  dir makes the recorded path cwd-dependent, so `sha256sum -c`
  fails from any other directory. Proposed fix: canonicalize
  `BACKUP_DIR` to an absolute path after `mkdir -p`.
- **Checked, no finding:** DATABASE_URL + pg_dump + checksum-tool
  preconditions fail closed (this script HAS the checksum-tool
  check the other two lack — the fix pattern already exists
  in-repo); both dump formats failing writes no archive; empty
  dump aborts; failure diagnostics are credential-sanitized
  (the 1445c412 redirect-order fix is present); manifest contains
  no secrets (safe for the restore script to print); offsite
  replication failure aborts after the local snapshot exists
  (fail-closed; the sidecar copies second, so a partial offsite
  file has no sidecar and R-4 refuses it).

## src/lib/time-machine.functions.ts

- **F-1 (MEDIUM) — Drill-evidence parser accepts incomplete evidence
  and any status string.** `parseDrillEvidenceFile` extracts its 5
  fields leniently (each wrong-typed field becomes `undefined`) and
  accepts ANY string as `status`. A file containing only
  `{"status": "SUCCESS"}` parses as valid evidence and yields
  HEALTHY_OPTIMAL. Brief: "evidence parsing validating complete
  schema + status vocabulary." Proposed fix: strict parsing —
  require `drill_id` (string), `timestamp` (string, drill format),
  `duration_seconds` (finite number >= 0), `rto_compliant`
  (boolean), and `status` exactly `SUCCESS` or `FAILURE`; return
  null otherwise. The honesty test currently PINS the lenient
  behavior (T-1) and must be updated with the fix.
- **F-2 (MEDIUM) — No staleness bound on drill evidence.**
  `deriveVaultHealthStatus` treats any recorded SUCCESS as healthy,
  however old. A drill from months ago keeps the vault
  HEALTHY_OPTIMAL forever; the dr-drill-30d gate concept has no
  panel equivalent. Proposed fix: require the drill timestamp to
  be within 30 days; older evidence yields DEGRADED (displayed as
  stale, not hidden). Pure helper `isDrillEvidenceFresh` + tests.
  Freshness uses the CONTENT timestamp (the filename is only an
  ordering hint and could lie).
- **F-3 (MEDIUM) — Absolute host paths exposed to the client.**
  `SnapshotMeta.filepath` returns the full host path
  (`/tmp/que_backups/...`) to the browser. The panel never renders
  it (verified: backups-panel.tsx uses filename/commit/size/
  checksum/timestamp only). Proposed fix: drop `filepath` from the
  type and the server function after a repo-wide grep confirms no
  other consumer.
- **F-4 (MEDIUM) — Evidence directory is deployment-fragile and
  disagrees with the drill script.** `EVIDENCE_DIR` is fixed to
  `docs/evidence/dr-rehearsals` inside the git checkout, where
  drill evidence is untracked by design — a fresh deploy or `git
  clean` deletes it. The drill script honors `EVIDENCE_TARGET_DIR`,
  but the app ignores that variable, so an operator who drills to
  a persistent path produces evidence the app never sees.
  Proposed fix: honor `EVIDENCE_TARGET_DIR` in the app (same
  variable, same default), and document that the default location
  does not survive redeploys. (A persistent host path is an
  operator decision, not a 17.3 code change.) Fix together with
  D-11 (drop the drill script's `EVIDENCE_DIR` fallback).
- **F-5 (LOW) — Snapshot list includes non-files.** `statSync`
  succeeds on a directory named `snapshot_*`, which would list as
  a snapshot. Proposed fix: skip entries where `stat.isFile()` is
  false.
- **F-6 (LOW) — Null count becomes 0.** `exactCount` returns
  `count ?? 0`; a successful query that returns no count is
  reported as a genuine zero. Nearly impossible (errors throw),
  but the honest form is to throw on a null count too.
- **Checked, no finding:** `exactCount` throws on query error (no
  manufactured numbers); `countsAvailable: true` is accurate by
  construction (the function never reaches the return with failed
  counts); `parseSnapshotFilename` is strict (regex + enumerated
  extensions); newest-first sort uses mtime; evidence scan takes
  the first parseable file in newest-name order (sound once the
  parser is strict); retired execution functions keep the auth
  gate and return the 410; super-admin assertion via `has_role`
  RPC.

## src/components/admin/backups-panel.tsx

- **P-1 (MEDIUM) — Checksum presence presented as integrity.** The
  column header reads "Integrity (SHA-256)" with a green check
  whenever a sidecar EXISTS. The server never hashes the archive;
  a corrupted archive with an intact sidecar shows a green
  integrity check. Proposed fix: reword to presence language
  ("Checksum sidecar: present <hash>… / absent") with a neutral
  indicator. Real integrity evidence is the drill's checksum
  verification, recorded in the drill JSON.
- **P-2 (MEDIUM) — No staleness display for the last drill.** The
  drill card shows status + duration + raw timestamp with no age
  or stale marker; an old SUCCESS looks identical to a fresh one.
  Proposed fix (with F-2): the server returns staleness, the card
  shows the age and a "Stale (older than 30 days)" marker, and
  the health derivation degrades stale evidence.
- **P-3 (MEDIUM) — Query errors render as zeros / "no snapshots".**
  Both `useQuery` calls ignore the error state: on a metrics
  error, `metrics` is undefined and every count renders via
  `?? 0`; on a snapshots error, the empty state renders "No
  snapshots found". The server throws honestly; the client turns
  failure into empty evidence. Brief: query failures must be
  distinguishable from genuine zero. Proposed fix: render an
  explicit error state for each query ("Vault metrics
  unavailable", "Snapshots unavailable") instead of zeros/empty.
- **P-4 (LOW) — RTO compliance returned but not displayed.** The
  drill card shows duration but not `rtoCompliant`. Proposed fix:
  display it (data already returned) as part of the P-2 card work.
- **Open check:** `vaultHealthStatus` is computed server-side but
  this panel never renders it. Grep for consumers during the fix
  phase; if nothing displays it, either display it (with the F-2
  staleness rule) or stop computing it — a health signal nobody
  sees is dead weight.
- **Checked, no finding:** no-WAL boundary note is honest; the
  "presence is not a restore guarantee" copy is honest; no
  execution buttons; BackupHealthWidget is neutral; `filepath`
  is never rendered (see F-3).

## Test files (what the fixes must update)

- **T-1 — Honesty test pins the lenient parser.** "drops mistyped
  fields instead of trusting them" expects a document with
  mistyped fields + `status: "SUCCESS"` to parse with status
  SUCCESS. The F-1 fix changes the expectation to null (reject
  the whole document). The test's intent (don't trust mistyped
  fields) is preserved by the stricter behavior.
- **T-2 — Rehearsal test pins the smoke_probe vocabulary.**
  `["passed", "failed", "not_run"]`. The D-5 fix changes the
  vocabulary (or drops the field) and must update this assertion.
- **T-3 — Shell-contract tests assume no restore confirmation.**
  The restore contract test runs the restore script without any
  confirmation variable; the R-1 fix requires the test to set it,
  plus a new test asserting refusal without confirmation. New
  tests needed: R-2 (no checksum tool → error, no "Checksum
  verified!"), R-3 (failing psql → unknown count, not 0),
  S-1 (partial archive invisible to auto-select).
- **T-4 — The skipped drill e2e is a §6 control, not dead code.**
  "exits 1 and writes FAILURE evidence when the snapshot restores
  nothing measurable" is skipped for missing docker. §6 executes
  this scenario for real on the server; its assertions (FAILURE
  status, smoke_probe vocabulary) must be updated for D-1/D-5
  before unskipping.
- **Checked, no finding:** checksum-tamper test exists and covers
  the tampered-sidecar abort; PITR-refusal, no-DATABASE_URL, and
  no-archive fail-closed tests exist; WAL/tier tests pin target
  DEFINITIONS (untouched by 17.2 by decision — the false
  presentation was fixed, the targets remain definitions, and §4
  must not claim them as achieved).

## Notes for the remaining review

- The `psql -f` restore path exits 0 despite per-statement errors
  unless `ON_ERROR_STOP` is set (psql exit 3 requires it). That is
  why the 17.2 SUCCESS drill shows `restore_exit: 0` alongside auth
  COPY failures in the log. The drill's verification step — not the
  restore exit code — is the real gate, which is exactly why D-1's
  verdict fix matters. Do NOT "fix" this by adding `ON_ERROR_STOP`
  to dump restores: it would abort the restore at the first
  (possibly benign, e.g. auth-schema divergence) error and leave a
  partial database.
- RTO: duration covers the whole drill (container launch + restore +
  verification). Keep it that way; the target is 300s and the
  recorded drill took 13s.

## Review complete

All six 17.2 artifacts reviewed: 3 shell scripts,
time-machine.functions.ts, backups-panel.tsx, 3 test files.
Findings: 2 HIGH (R-1, D-1), 15 MEDIUM (R-2, R-3, S-1, F-1, F-2,
F-3, F-4, D-2, D-3, D-4, D-5, D-6, P-1, P-2, P-3), LOWs as listed. Fixes to be implemented + tested after §3 lands,
as a dedicated §5 commit (scripts + functions + panel + tests),
with the §6 matrix executing the negative controls.
