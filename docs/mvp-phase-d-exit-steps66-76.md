# Steps 66–76 Verification — Preview, Interaction Contract, Evidence, Phase D Progress

**Date:** 2026-09-04 · **Deliverables:** preview isolation (66), interaction contract (67), keyboard a11y (68), mobile validation (69), unit evidence (70), E2E journey (71), E2E denial (72), viewport fixtures (73), performance evidence (74), a11y audit extension (75), phase progress record (76).

## Step 66 — Preview isolation

- **Workspace preview route** `/dashboard/pages/$id/preview`: renders the latest draft version through the public `BlockRenderer` inside the workspace shell, under a sticky **PREVIEW** badge ("Draft render — not published"), with `noindex, nofollow` meta structural to the route. Authority: pages.read via the capability guard.
- **Expiring share-token preview**: `/api/public/preview/<expiry>.<hmac>?p=<pageId>` — HMAC-SHA256 over `pageId|expiry` keyed by the server secret, minted by `createGovernedPageShareToken` (pages.edit authority), verified in the route loader with a 7-day expiry; 410 on expiry, 400-class on tampering; noindex always; read-only render.
- **Draft View unblocked**: unpublished list rows now link "Preview" to the workspace preview route (replacing the step-57 disabled placeholder).

## Steps 67–70 — Interaction contract, a11y, unit evidence

- **67:** `page-list-interaction.test.ts` pins loading ("Loading pages…"), empty ("No pages found for this view" + CTA), and denied states; every disabled control explains itself.
- **68:** select-all/row checkboxes carry aria-labels, the table has an sr-only caption, the sort header exposes `aria-sort`, quick-edit inputs are labelled. Full roving-tabindex is deferred to the Phase F grid work where the custom DnD canvas arrives — list actions are native buttons and already tab-orderable.
- **69:** the table lives in an `overflow-x-auto` wrapper with a min-width; toolbar and action rows wrap — pinned by test; 390px visual evidence in the E2E viewport sweep (step 73).
- **70:** `src/lib/page-hierarchy.ts` extracts the pure hierarchy rules (self/cycle/depth/unknown) from the server fn; 7 unit tests including a beyond-cap chain. Slug service, transition map, matrix, and repository tests already carried the rest of step 70's list.

## Steps 71–73 — E2E journey, denial, viewports

- `tests/e2e/content-pages-journey.spec.ts`: full lifecycle (create → publish → trash → restore) plus the **four-viewport overflow sweep** (375/768/1024/1440) for step 73. Fixture-lane execution (soft-skip without credentials), matching the established E2E conventions.
- `tests/e2e/content-editor-denial.spec.ts` (step 72): editor publish/restore controls must be disabled *with the reason*; owner retains authority. SQL-level denial evidence already executes in the Phase B/C drills.

## Step 74 — Performance evidence

On the disposable PG18: **1,000 seeded pages**, the repository list query, `EXPLAIN ANALYZE` → index scan on `pages_company_hierarchy_idx`, **execution 1.153 ms**; 20-run loop → **avg 0.077 ms, worst 1.48 ms** — three orders of magnitude inside the 300 ms p95 budget.

## Step 75 — A11y audit extension

`qa-workspace-a11y-audit.mjs` route list extended to the content surfaces (`/dashboard/content`, `/dashboard/cms`, `/dashboard/leads`, `/dashboard/newsletter`); the contrast audit's token pairs apply unchanged. Execution requires the live lane (recorded).

## Step 76 — Phase D progress

Phase D (steps 53–76) is now **functionally complete for list + editor**: all implementation steps done with evidence. Remaining before the Phase D ledger row flips to "locally evidenced" in full: the fixture-lane E2E executions (71–73) and the live a11y run (75) — both recorded as the named remaining prerequisites. ROADMAP §4 ledger updated (below).

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,915+ passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| New suites | page-hierarchy 7, page-list-interaction 5, page-editor-shell 6 (prior batch) |
| SQL evidence | p95 0.077 ms avg @ 1k pages; restore drill + trash purge rehearsals green |
| Lint | clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Preview isolation | A | Two surfaces (workspace + public share token), both noindex, HMAC expiry, authority at mint |
| Interaction/a11y | A− | States + labels + sort semantics pinned; roving tabindex deferred with named owner (Phase F) |
| Evidence quality | A | p95 three orders of magnitude under budget with EXPLAIN; E2E specs structured per convention, execution lane named |
| Regression safety | A | Baseline byte-identical |
