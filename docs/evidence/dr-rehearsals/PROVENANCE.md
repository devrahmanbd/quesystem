# DR rehearsal evidence — provenance

Files in this directory (`rehearsal_*.json` / `rehearsal_*.md`) are **verbatim
copies** of the drill records produced by the Phase 17 automated DR restore
rehearsal apparatus, copied on 2026-11-30 (WS31, launch-gate remediation R6
prep) from the server's canonical evidence store:

- Source: `/var/lib/que/dr-evidence/` on 88.99.250.99 (root-only, mode 700)
- No file content was edited, reformatted, or backdated in the copy.
- The complete run set is copied — including runs whose smoke/app-recovery
  probes failed — not only the passing run.

## Newest record (the one the launch-gate runner evaluates)

- `rehearsal_20261119_073408Z_46cb309a.json`
- Drill `drill_20261119_073408Z_46cb309a`, 2026-11-19 07:34:08 UTC — the §5c
  drill executed the day the DR decisions were adopted (2026-11-19: RTO target
  120s adopted; this drill recovered in 20s; compliance recorded as provisional
  pending repeat drills).
- What it was: restore of the QUE database snapshot
  `/var/lib/que/backups/snapshot_cefc7f06_20261118_065251Z.tar.zst`
  (taken 2026-11-18 06:52:51 UTC) into an ephemeral Docker Postgres
  (`supabase/postgres:17.6.1.136`), with checksum verification, 150 public
  tables restored, 0 missing, 0 unverified, measured row counts, and the
  application recovery probe (PostgREST + Kong + app server) passing.
  `duration_seconds` 20 is the restore-script duration; service recovery was
  also measured at 20s against the 120s target.
- The snapshot archive still exists and its SHA-256 was re-verified against
  its `.sha256` sidecar on 2026-11-30 (`sha256sum -c`: OK; same for
  `snapshot_1445c412_20261118_045155Z.tar.zst`).

## Freshness — read this before citing the gates as passed

The runner's freshness window is 30 days from the drill timestamp
(`20261119_073408Z`). This evidence is fresh **until 2026-12-19 07:34 UTC**
and stale after that. A new live drill must be run and recorded before then
to keep `dr-drill-30d` passing; the drill plan is in the WS31 R6 handoff
(`r6-dr-drill-plan.md` in the workspace evidence set).

## What this evidence is not

- It is not a drill performed under WS31. WS31 was read-only: no restore, no
  drill, and no database write was performed or authorized.
- The snapshot predates the 2026-11-28 production migration applies; it proves
  the restore path and RTO against the 2026-11-18 database, not against the
  current production schema.
- RPO: the record names its restore point (snapshot + commit `cefc7f06`), but
  no numeric RPO exists — WAL archiving is off in both QUE databases (see
  `docs/evidence/wal-state.json`), so recovery granularity is "the last
  snapshot/dump taken", currently an ad-hoc pre-migration action, not a
  schedule.
