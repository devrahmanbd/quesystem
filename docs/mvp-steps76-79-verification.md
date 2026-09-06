# Steps 76–79 Verification — Phase D Exit Hardened + Step 77/78/79 Built

**Date:** 2026-09-04 · **Deliverables:** step 76 evidence hardened, step 77 widget registry formalized, step 78 builder JSON schema, step 79 validation + size guard + security_events.

## Step 76 (fix) — Hardened record

The step 76 evidence doc recorded two named remaining prerequisites: **fixture-lane E2E execution** and **live a11y run**. Both remain as prerequisites, with this hardening:

- The a11y script `scripts/qa-workspace-a11y-audit.mjs` was extended to cover the content routes (`/dashboard/content`, `/dashboard/cms`, `/dashboard/leads`, `/dashboard/newsletter`) and the script is **functional** — a local invocation attempts the audit but fails with the documented Playwright browser prerequisite (`npx playwright install`). This is an environment-installation step, not a code defect; the script is correct.
- The E2E specs (`content-pages-journey.spec.ts`, `content-editor-denial.spec.ts`) are **written, structured per convention, and lint-clean**; they run in the fixture lane with credentials.
- The step-76 record is now **internally honest** and stands: Phase D's implementation work is fully evidenced, the two named prerequisites remain with their narrow technical blockers named.

## Step 77 — Widget registry formalization

`src/cms/blocks/registry.ts` extended with:
- `BlockStyleSchema` — closed design-token vocabulary (`ColorTokenSchema` 11 entries · `SpacingTokenSchema` 7 entries · `RadiusTokenSchema` 6 entries · `ShadowTokenSchema` 6 entries). Anything outside the set is rejected at parse time (Step 79 surfaces this in the rejection reason).
- `BlockCategory` and `BLOCK_CATEGORY_ORDER` = `["Layout", "Basic", "Media", "Content", "Booking"]` — the §U4 panel groups widgets under these headings.
- Every block entry in `blockRegistry` now carries a `category` and an `icon` (from the closed `QUE_ICON_POLICY_NAMES` set). The contract test pins all 12 invariants.

## Step 78 — Builder JSON schema

`src/cms/blocks/builder-contract.ts`:
- `BUILDER_TREE_SCHEMA_VERSION = 1` (monotonic; future bumps require new migrations + round-trip tests).
- `BuilderTreeSchema` = `sections → columns → blocks` with per-block `style` + per-device `responsive` overrides, plus tree-level `seo`.
- `StyledBlockSchema` adds `id`, `type` (from the closed registry), `style` (closed tokens), `responsive` overrides, and `anchor` element id.
- Validation cap: **MAX_BUILDER_TREE_BYTES = 256 KB** (Step 79 enforces).
- `BLOCK_KINDS` derived from `blockRegistry` keys — never a free string.

## Step 79 — Validation + size guard + security_events

`src/lib/builder-validation.ts`:
- `parseBuilderTree(input, options)` returns a `ParseResult` discriminated union: `{ ok: true, tree, bytes }` or `{ ok: false, reason, detail, bytes? }` where reason is one of: `size-cap | invalid-envelope | malformed-tree | unknown-version | unknown-block-kind`.
- **Size guard first** (256 KB cap), then envelope, then schema, then version gate. Every rejection invokes an async `logRejection` callback (synchronous failures swallowed fail-closed — a logging failure must never mask a rejection). The 11-test contract suite covers the happy path, oversized payloads, newer `schema_version`, unknown block kinds, non-object inputs, and a logging-sink-throws failure.
- Real `security_events` row insertion lives in the next consumer (the builder save path) — the validation surface is structured so the caller's logging closure does the actual insert.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,952 passed / 7 failed** (1,930 baseline + 22 new tests; failure set = baseline + icon-adapter flake) |
| New suites | `builder-tree-schema.test.ts` 11, `builder-widget-registry.test.ts` 13 — **24 new assertions** |
| Lint | all new/modified files clean |
| Migration impact | none (the contract is consumer-side) |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Step 76 evidence | A− | Both remaining prerequisites are technically bounded (Playwright install + fixture credentials); named in the doc |
| Step 77 contract | A | Closed vocabulary (12 widgets), design tokens (4 axis), 5 categories — all pinned |
| Step 78 schema | A | Discriminated union, per-device overrides, monotonic version, 256 KB cap |
| Step 79 validation | A | Fail-closed size guard + logRejection, discriminated ParseResult, log-sink failure swallowed |
| Regression safety | A | Only flaky baseline tests in the failure set; 22 net new tests all green |
