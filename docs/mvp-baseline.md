# MVP Regression-Floor Baseline (TODO.md Step 12)

**Recorded:** 2026-09-04 · **Commit at record:** Phase A complete (steps 1–12) · **Runner note:** local runs invoke `node_modules/.bin/vitest` (deps installed via bun 1.3.14) because the sandbox has pnpm 11 / Node 26 against `engines` pnpm 9.15.5 / Node 22 — CI/GitHub Actions uses the pinned versions and is unaffected.

## Snapshot

| Check | Command | Result |
|---|---|---|
| Unit suite | `vitest run tests/unit` | **7 failed / 1,763 passed** (1,770 total, 107 files) |
| Release contracts | `vitest run tests/unit/phase-11-foundations.test.ts tests/unit/phase-12-release-gate.test.ts tests/unit/public-seo.test.ts tests/unit/public-track.security.test.ts` | **57/57 passed** |
| Lint (repo-wide) | `eslint .` | **5,751 problems** — 100% pre-existing prettier formatting debt across legacy files; **all Phase A new/modified files lint-clean** (verified individually) |
| Lint (Phase A files) | `eslint <14 new/modified files>` | **clean** after `--fix` |

## The seven pre-existing failures (the regression floor)

Verified identical at the pre-Phase-A baseline commit `c2881e1` via a clean worktree run — **not** caused by any Phase A work:

1–3. `domain-isolation-server.test.ts` (3) — require a live Supabase instance; sandbox lacks the data plane.
4. `dashboard-shell-containment-contract.test.ts` — workspace-shell context assertion.
5. `motion-colors.test.ts` — `--qp-shine` stylesheet declaration missing.
6. `perceived-speed.test.ts` — blur-declaration allowlist drifted in `styles.css`.
7. `workspace-editorial-contract.test.ts` — Prism Control shell style contract drifted.

**Rule for Phase B+:** the floor may only shrink (fixes) or stay level; any NEW failure blocks the commit that introduced it. The four stylesheet/shell failures are queued for the Phase L gate (step 197); the domain-isolation trio resolves wherever a disposable Supabase runs (step 46 rehearsal).

## Phase A new-test inventory (added on top of the floor)

| Suite | Assertions |
|---|---|
| `mvp-content-contracts.test.ts` (3 contracts) | 18 |
| `frozen-content-claims.test.ts` (claims freeze) | 3 + pattern sweep |
| `capability-registry.test.ts` (extended) | 9 total (+2 blocks) |
| `content-editor-engine.test.ts` (Tiptap evidence) | 15 |
| `tree-version.test.ts` (state model) | 11 |
| `breakpoint-tokens.test.ts` (step 10) | 5 |
| `content-feature-flags.test.ts` (step 11) | 9 |
