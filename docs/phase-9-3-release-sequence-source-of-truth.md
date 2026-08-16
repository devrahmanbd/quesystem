# Phase 9.3 — Release Validation Sequence Source of Truth

**Contract:** `RELEASE_SEQUENCE_CONTRACT_VERSION 9.3.0` in `src/lib/release-sequence.ts`  
**Runner:** `tests/scripts/run-release-sequence.ts`  
**Audit:** `tests/unit/release-sequence.test.ts`  
**TODO attribution:** R9.3 — Validation sequence

## Purpose

Phase 9.3 turns the release checklist into a closed, ordered, executable gate. A release is trustworthy only when every required stage is either executed or explicitly classified as not run under policy. The runner must never convert an unavailable environment, a skipped stage, or a known defect into an implicit pass.

## Closed ordered sequence

The sequence is exactly the following eleven stages, in TODO order:

| Index | Stage | Failure mode | Command |
|---:|---|---|---|
| 0 | `typecheck` | `halt` | `npx tsc --noEmit` |
| 1 | `unitTests` | `halt` | `npx vitest run tests/unit` |
| 2 | `routeAuthorizationTests` | `warn` | Company-access, persona-context, and public-lead authorization audits |
| 3 | `productionBuild` | `halt` | `npm run build` |
| 4 | `productionStyleStart` | `warn` | Production-style Node start probe and shutdown |
| 5 | `visualQA` | `warn` | Capture-matrix runner |
| 6 | `keyboardQA` | `warn` | Keyboard Playwright audit |
| 7 | `reducedMotionHighContrastQA` | `warn` | Motion and contrast Playwright audit |
| 8 | `performanceChecks` | `warn` | Measured-performance checks |
| 9 | `diffCheck` | `halt` | `git diff --check` |
| 10 | `releaseEvidence` | `halt` | Emit `tests/.artifacts/release-sequence.json` |

Invented stages, reordered stages, missing stages, and invented failure modes fail contract validation. The closed failure modes are `halt`, `warn`, and `skip`; a halt stage cannot be placed in `skippedStages`, and a warn-stage opt-out must be explicit.

## Honest verdict semantics

The allowed stage results are `pass`, `fail`, `warn`, `skipped`, and `not_run`. A halt-stage failure produces an overall `fail`. A failure in a warn stage is recorded but does not fail the overall release. Any `not_run` stage produces `partial`, including a halt stage; `partial` is never a silent pass. An explicitly skipped warn stage is an intentional opt-out and can remain compatible with an overall pass.

The runner executes stages in order, applies halt semantics, records typed error reasons, emits structured JSON diagnostics, and exits zero only when the aggregate outcome is `pass`. Environment-dependent QA stages may degrade to typed `not_run` under the declared policy, but they are still represented in the evidence artifact.

## Evidence integrity and privacy

The release artifact is `tests/.artifacts/release-sequence.json`. Its closed required keys are `version`, `sequenceHash`, `commit`, `overallOutcome`, `stagesCompleted`, `stageResults`, `startedAt`, `finishedAt`, `totalDurationMs`, `contractVersions`, `evidenceReferences`, and `environmentNotes`.

The artifact must not contain customer data or credentials. The forbidden-key policy rejects `email`, `name`, `phone`, `address`, `customerIdentity`, `authToken`, `supabaseKey`, and `serviceRoleKey`, case-insensitively. Evidence is build-complete through `buildReleaseEvidence`, validated before it is written, and includes stage duration, reason, and classified error fields.

The sequence hash is a stable SHA-256 over the declared sequence inputs, contract versions, and commit. It must remain deterministic for identical inputs and change when the commit or contract versions change.

## Known defect honesty

The pre-existing Vite `jsxDEV` Node-SSR transform defect, identified as `vite-jsxdev-node-ssr`, is recorded under `KNOWN_UPSTREAM_DEFECTS` for `productionStyleStart`. The release system documents that defect rather than pretending that a failed production-style start succeeded or hiding the defect in an untyped warning.

## Acceptance evidence

The Phase 9.3 audit proves closed-set rejection, exact ordering, correct index positions, halt-stage protection, warn-stage overrides, honest aggregate mathematics, deterministic and change-sensitive hashing, complete evidence construction, forbidden-key refusal, known-defect recording, contract registry coverage, and TODO attribution to R9.3.

The complete release gate is:

> TypeScript → unit tests → route/authorization tests → production build → production-style start → visual QA → keyboard QA → reduced-motion/high-contrast QA → performance checks → `git diff --check` → release evidence.

This document is release evidence, not a substitute for running the stages. The runner and its artifact remain the operational source of execution truth.
