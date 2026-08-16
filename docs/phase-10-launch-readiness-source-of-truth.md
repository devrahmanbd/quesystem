# Phase 10 — Launch Gate and Operational Readiness

**Contract:** `RELEASE_READINESS_CONTRACT_VERSION 10.0.0`  
**Authoritative implementation:** `src/lib/release-readiness.ts`  
**Runner:** `tests/scripts/assemble-release.ts`  
**Register:** `tests/.artifacts/release-readiness.json`  
**TODO attribution:** `R10`

## Purpose

Phase 10 is the final release-readiness constitution for QUE. It assembles the prior phase contracts into a closed registry, evaluates six release doors, refuses polluted evidence, verifies TODO completeness, and computes a deterministic seal. It is deliberately fail-closed: missing evidence is `closed_absent`, malformed or privacy-polluted evidence is `closed_broken`, and a release is `sealed` only when every door is open.

## Contract registry

The constitution registers exactly **23 versioned contracts**, covering phases `1.3`, `2.1`–`2.4`, `3.1`–`3.4`, `4.1`–`4.3`, `5.1`–`5.3`, `6.1`–`6.2`, `7.1`–`7.2`, `8`, and `9.1`–`9.3`. Each entry has a closed contract identifier, a semantic version in `major.minor.patch` form, and the TODO section that delivered it. Invented IDs, malformed versions, duplicates, missing registered entries, and registry-size drift are rejected.

## Release doors

| Door | Required artifact | Release meaning |
|---|---|---|
| `evidenceManifest` — Evidence manifest | `tests/.artifacts/evidence-manifest.json` | Routes, personas, viewports, and approval status are represented. |
| `captureMatrix` — Capture matrix | `tests/.artifacts/capture-matrix.json` | The 13-surface, three-viewport visual capture evidence exists with provenance. |
| `verificationRegister` — Verification register | `tests/.artifacts/verification-register.json` | Visual review evidence is redacted, signed, and diff-normalized. |
| `releaseSequence` — Release sequence | `tests/.artifacts/release-sequence.json` | The eleven validation gates have an honest verdict and typed stage evidence. |
| `seedRevision` — Seed revision | `tests/.artifacts/seed.json` | The synthetic tenant shape and seed revision are recorded. |
| `todoCompleteness` — TODO completeness | `TODO.md` | Every delivered phase has R-attribution and the Definition of Done remains present. |

Each door is represented by a typed state: `open`, `closed_present`, `closed_broken`, or `closed_absent`. An artifact that is absent cannot silently satisfy an `open` declaration. A door with a forbidden customer-data or credential shape is downgraded to `closed_broken`.

## Privacy and evidence governance

Release evidence must not contain customer identity or credentials. The forbidden structured keys are `email`, `name`, `phone`, `address`, `customerIdentity`, `authToken`, `supabaseKey`, and `serviceRoleKey`. Shape-based scanning catches realistic email addresses and structurally marked phone numbers without rejecting ordinary documentation prose, version strings, or DOI values. Structured payloads are scanned recursively so nested customer data cannot bypass the gate.

## Honest seal computation

`assembleReleaseState` validates the commit reference, validates the complete constitution, resolves every declared door against the closed door registry, checks artifacts, and computes opened and closed counts. The verdict is:

- `sealed` only when all six doors are open, with a non-null `sealedAt` and deterministic `que-seal-xxxxxxxx` hash;
- `partial` whenever any door remains closed, with `sealedAt: null` and an explicit count of remaining closed doors.

The seal hash is deterministic over the readiness contract version, ordered contract versions, door IDs and states, and the commit reference. Changing a door state or commit changes the hash.

## TODO completeness

The completeness probe requires R-attribution for all 23 delivered phase headings and requires the `## Definition of Done` section. It accepts both the delivery-table form `**R<phase> —` and checklist form `(R<phase> — ...)` / `(R<phase> - ...)`. Any uncovered phase or missing Definition of Done fails the gate.

## Operational runner and known limitation

`tests/scripts/assemble-release.ts` probes the six doors, reads the release artifacts, validates TODO completeness, writes `tests/.artifacts/release-readiness.json`, and exits non-zero unless the release is fully sealed. A partial verdict is an explicit operational result, not a disguised success; the runner must be rerun after seeded visual evidence, verification evidence, and a release-sequence record exist.

The release-readiness contract does not claim that absent live-evidence artifacts are present. It records that limitation truthfully through `closed_absent` doors and a `partial` verdict until the seeded non-production evidence is generated.

## Acceptance evidence

The Phase 10 audit verifies registry closure, door paths and state semantics, privacy refusal, deterministic sealing, TODO completeness, runner wiring, R10 attribution, and the artifact-path convention. This document is synchronized with those assertions so the release contract and its explanation cannot drift silently.
