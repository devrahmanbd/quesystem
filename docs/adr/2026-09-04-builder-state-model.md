# ADR 2026-09-04 — Builder State Model and Tree Schema Versioning

**Status:** Accepted · **Decides:** TODO.md step 9 · **Implementation surface:** `src/cms/tree-version.ts`, consumed by `src/lib/builder-contract.ts`

## Context

Two persisted formats exist for page content today: the governed `page_versions.blocks jsonb` (validated by the locked `BlocksSchema` / DB-side `assert_governed_page_blocks`) and the legacy `builder_versions.tree jsonb` (`{ "sections": [] }` legacy widget tree, normalized at the public read path by `builder-normalize.ts`). The §U4 builder needs ONE state model with rules for schema evolution before any canvas code lands.

## Decision

1. **Canonical persisted format:** the typed block tree — `Block[]` validated by the locked Zod registry — wrapped in a versioned envelope `{ schema_version: number, tree: Block[] }`. The governed `pages` system is the storage of record (ADR 2026-09-04-expanded-mvp, decision 1); `builder_documents` retires at §U4 parity.
2. **Versioning rules** (enforced by `src/cms/tree-version.ts`, pinned by `tests/unit/tree-version.test.ts`):
   - `BUILDER_TREE_SCHEMA_VERSION` is monotonic, starts at **1**, and bumps only in the same commit as its migration transformer + round-trip tests.
   - Migrations are a pure, ordered, single-forward-step transformer chain (`TREE_MIGRATIONS`, empty at v1). Each step's output is re-validated through `BlocksSchema` before acceptance.
   - **Fail-safe:** an unknown (higher) version → `unknown-version` ("written by a newer build — open read-only"); a lower version with no registered path → `unregistered-version`; structural invalidity → `invalid-tree` with issue-level detail. Callers surface a read-only notice; nothing guesses.
   - Bare trees are accepted as the current version — a documented convenience that expires when v2 exists (bare input at ≥v2 has no envelope version to migrate from and must not be auto-guessed).
3. **Legacy format:** `{ sections: [...] }` documents are not this format. They normalize at the public read path (`builder-normalize.ts`) until builder parity, then migrate once to the envelope — the migration itself becomes `TREE_MIGRATIONS[0]` with round-trip tests against seeded fixtures (step 48).
4. **Interaction with the editor contract:** autosave writes the envelope; publish snapshots an immutable copy into `page_versions` (never mutated); conflict detection compares `pages.operation_version` before save. Tiptap JSON (posts) is a separate format governed by the content-editor contract and never enters the builder tree.

**Rejected:** free-form JSON with runtime patching (no validation seam); per-block version fields (combinatorial migration matrix instead of one chain); storing HTML (kills diff/rebase/rollback semantics).

## Re-evaluation triggers

A widget schema change that cannot be expressed as a pure tree transform; a public-render requirement for non-tree layouts (unlikely — closed registry); conflict-rate telemetry showing `operation_version` optimistic locking is insufficient at Phase E scale.
