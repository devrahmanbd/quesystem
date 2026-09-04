# Phase A Steps 7–9 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** content capability design list (step 7), classic-editor engine ADR + sanitization evidence (step 8), builder state-model ADR + tree-versioning module (step 9).

## Step 7 — Capability registry extension

- `CAPABILITIES` 35 → **51**: new design-only families `pages.create/delete/read`, `posts.create/delete/edit/publish/read`, `media.read/upload/edit/delete`, `taxonomy.manage`, `menus.manage`, `themes.manage`, `seo.manage` — all registered as `source-visible-unreleased` (gated/blocked) so route discovery cannot leak them before Phase B enforcement.
- New `CONTENT_CAPABILITY_DESIGN` export: **19 records** across the 7 families, each documenting summary, allow case, explicit deny case, audit requirement, and enforcement origin (TODO step refs). Publish authority is pinned owner/admin-only by test; per-object-vs-global SEO split (step 18 decision) is pinned by test.
- Registry version `2026-08-27.phase-9-governed-dr-health` → `2026-09-04.phase-a-content-families` (version-string format still regex-pinned); `tests/unit/capability-registry.test.ts` extended (9 tests).

## Step 8 — Classic-editor engine

- **Decision: Tiptap 2 core (ProseMirror)** over Lexical and hand-rolled contenteditable — full matrix and re-evaluation triggers in `docs/adr/2026-09-04-classic-editor-engine.md`. The decisive criterion is schema-by-construction sanitization on the trust path (untrusted HTML → closed-schema JSON tree = the only persisted artifact).
- **Measured evidence, not vendor claims:** deps installed at decision time; `tests/unit/content-editor-engine.test.ts` proves all **12 OWASP XSS payload classes are dropped by the schema** (script, iframe, js/data hrefs, event handlers, style exfiltration, svg, form, meta refresh, object/embed, nested payloads), legitimate formatting survives, parsing is idempotent (the autosave/revisions property), and case-smuggled `javascript:` protocols are rejected. 15/15 green.
- Honest gaps recorded in the ADR: bundle figure is the vendor's until the step 103 budget run; a11y evidence lands at the step 159 axe scan; `@tiptap/html`'s serializer has a zeed-dom quirk that is deliberately off the trust path (public rendering is QUE's own renderer).

## Step 9 — Builder state model

- **Decision:** typed `Block[]` (locked registry schema) in a `{ schema_version, tree }` envelope as the single persisted format; governed `pages` system is storage of record; legacy `{sections:[]}` trees normalize at the read path and retire at §U4 parity. Full rules in `docs/adr/2026-09-04-builder-state-model.md`.
- **Enforcement module:** `src/cms/tree-version.ts` — monotonic version (pinned at 1), pure single-forward-step migration chain, three fail-safe rejection reasons (`unknown-version` for newer builds → read-only, `unregistered-version`, `invalid-tree` with issue detail), per-step re-validation. 11/11 tests green, including single-step guard and no-op passthrough at current version. `builder-contract.ts` re-exports the version constant.

## Test evidence (full `tests/unit` suite: 1,756 tests)

| State | Result |
|---|---|
| Original main (`c2881e1`, baseline worktree) | 7 failed / 1,702 passed |
| This working tree | **7 failed / 1,749 passed — failure set byte-identical to baseline** |

New tests this batch: capability registry 9, engine evidence 15, tree versioning 11 (35 new assertions), plus the two prior suites still green.

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Design-list completeness | A | 19 records × 7 families with allow/deny/audit/enforcement-origin; gated until enforcement |
| Decision evidence quality | A | Engine choice carries runnable in-repo proof (12/12 attack classes), not prose claims; gaps named with their future evidence step |
| State-model safety | A | Fail-safe rejections are typed and tested; migration discipline (same-commit transformer + round-trip) is enforced by construction |
| Regression safety | A | Baseline diff byte-identical |
| Honesty | A− | Vendor bundle figure flagged as unverified until step 103; a11y deferred to step 159 with named owner; pre-existing 7-failure debt restated |
